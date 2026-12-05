package pl.masi.servicedesk.service;
import java.time.Clock;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Set;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.util.MultiValueMap;
import pl.masi.servicedesk.api.*;
import pl.masi.servicedesk.api.ApiModels.PageView;
import pl.masi.servicedesk.api.ProcessModels.*;
import pl.masi.servicedesk.data.CommentRepository;
import pl.masi.servicedesk.domain.*;
import pl.masi.servicedesk.security.Actor;
@Service
public class CommentService {
    private final TicketAccess access;
    private final CommentRepository comments;
    private final Clock clock;
    public CommentService(TicketAccess access, CommentRepository comments, Clock clock) { this.access = access; this.comments = comments; this.clock = clock; }
    @Transactional
    public CommentView add(Actor actor, Integer id, CommentRequest input) {
        Ticket ticket = access.checked(actor, id, ProcessRules::comment);
        String content = InputText.required(input.content(), "content", 1, 2000);
        access.lockAndRecheck(actor, ticket, ProcessRules::comment);
        UserAccount author = access.account(actor);
        return CommentView.from(comments.save(new TicketComment(ticket, author, content, clock.instant().truncatedTo(ChronoUnit.MICROS))));
    }
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public PageView<CommentView> list(Actor actor, Integer id, MultiValueMap<String, String> query) {
        access.visible(actor, id);
        QueryParameters.allowed(query, Set.of("page")); int page = QueryParameters.page(query);
        long count = comments.countByTicketId(id);
        if ((long) page * 20 >= count) { return PageView.of(List.of(), page, count); }
        return PageView.of(comments.findByTicketId(id, PageRequest.of(page, 20, Sort.by("createdAt", "id"))).stream().map(CommentView::from).toList(), page, count);
    }
}
