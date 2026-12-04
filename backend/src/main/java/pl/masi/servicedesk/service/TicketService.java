package pl.masi.servicedesk.service;
import java.time.Clock;
import java.time.temporal.ChronoUnit;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.util.MultiValueMap;
import pl.masi.servicedesk.api.*;
import pl.masi.servicedesk.api.ApiModels.*;
import pl.masi.servicedesk.data.*;
import pl.masi.servicedesk.domain.*;
import pl.masi.servicedesk.security.Actor;
@Service
public class TicketService {
    private final TicketRepository tickets;
    private final CategoryRepository categories;
    private final UserAccountRepository users;
    private final CreatedHistoryWriter history;
    private final Clock clock;
    public TicketService(TicketRepository tickets, CategoryRepository categories, UserAccountRepository users, CreatedHistoryWriter history, Clock clock) {
        this.tickets = tickets; this.categories = categories; this.users = users; this.history = history; this.clock = clock;
    }
    @Transactional
    public TicketView create(Actor actor, CreateTicketRequest input) {
        if (actor.role() != Role.REPORTER) { throw ApiException.forbidden(); }
        String title = InputText.required(input.title(), "title", 5, 150);
        String description = InputText.required(input.description(), "description", 1, 5000);
        if (input.categoryId() == null || input.categoryId() < 1) { throw ApiException.validation("categoryId", "Wymagana aktywna kategoria."); }
        Category category = categories.findActiveForCreation(input.categoryId()).orElseThrow(() -> ApiException.validation("categoryId", "Wymagana aktywna kategoria."));
        UserAccount reporter = users.findById(actor.id()).filter(UserAccount::getActive).orElseThrow(ApiException::unauthenticated);
        var now = clock.instant().truncatedTo(ChronoUnit.MICROS);
        Ticket ticket = tickets.save(new Ticket(title, description, category, reporter, now));
        history.recordCreated(ticket, reporter, now);
        return TicketView.from(ticket);
    }
    @Transactional(readOnly = true)
    public TicketView detail(Actor actor, Integer id) {
        if (id == null || id < 1) { throw ApiException.validation("id", "Wymagany dodatni identyfikator."); }
        Ticket ticket = tickets.findById(id).filter(t -> visible(actor, t)).orElseThrow(ApiException::notFound);
        return TicketView.from(ticket);
    }
    public boolean visible(Actor actor, Ticket ticket) {
        return switch (actor.role()) {
            case ADMIN -> true;
            case REPORTER -> actor.id().equals(ticket.getReporter().getId());
            case TECHNICIAN -> ticket.getStatus() == TicketStatus.NEW || (ticket.getAssignee() != null && actor.id().equals(ticket.getAssignee().getId()));
        };
    }
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public PageView<TicketView> list(Actor actor, MultiValueMap<String, String> query) {
        if (actor.role() != Role.ADMIN && (query.containsKey("priority") || query.containsKey("assigneeId"))) { throw ApiException.forbidden(); }
        QueryParameters.allowed(query, Set.of("page", "status", "categoryId", "priority", "assigneeId"));
        int page = QueryParameters.page(query);
        TicketStatus status = QueryParameters.enumeration(query.getFirst("status"), "status", TicketStatus.class);
        Priority priority = QueryParameters.enumeration(query.getFirst("priority"), "priority", Priority.class);
        Integer category = QueryParameters.id(query.getFirst("categoryId"), "categoryId");
        Integer assignee = QueryParameters.id(query.getFirst("assigneeId"), "assigneeId");
        Specification<Ticket> spec = (root, criteria, cb) -> {
            List<jakarta.persistence.criteria.Predicate> conditions = new ArrayList<>();
            if (actor.role() == Role.REPORTER) { conditions.add(cb.equal(root.get("reporter").get("id"), actor.id())); }
            if (actor.role() == Role.TECHNICIAN) { conditions.add(cb.or(cb.equal(root.get("status"), TicketStatus.NEW), cb.equal(root.get("assignee").get("id"), actor.id()))); }
            if (status != null) { conditions.add(cb.equal(root.get("status"), status)); }
            if (priority != null) { conditions.add(cb.equal(root.get("priority"), priority)); }
            if (category != null) { conditions.add(cb.equal(root.get("category").get("id"), category)); }
            if (assignee != null) { conditions.add(cb.equal(root.get("assignee").get("id"), assignee)); }
            if (actor.role() == Role.TECHNICIAN && criteria.getResultType() != Long.class) {
                var rank = cb.<Integer>selectCase().when(cb.equal(root.get("priority"), Priority.HIGH), 0).when(cb.equal(root.get("priority"), Priority.NORMAL), 1).otherwise(2);
                criteria.orderBy(cb.asc(rank), cb.asc(root.get("createdAt")), cb.asc(root.get("id")));
            }
            return cb.and(conditions.toArray(jakarta.persistence.criteria.Predicate[]::new));
        };
        long count = tickets.count(spec);
        if ((long) page * 20 >= count) { return PageView.of(List.of(), page, count); }
        Sort sort = actor.role() == Role.TECHNICIAN ? Sort.unsorted() : Sort.by(Sort.Direction.DESC, "createdAt", "id");
        List<TicketView> items = tickets.findAll(spec, PageRequest.of(page, 20, sort)).getContent().stream().map(TicketView::from).toList();
        return PageView.of(items, page, count);
    }
}
