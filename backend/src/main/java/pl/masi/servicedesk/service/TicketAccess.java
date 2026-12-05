package pl.masi.servicedesk.service;
import java.util.function.BiConsumer;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import org.springframework.stereotype.Component;
import pl.masi.servicedesk.api.ApiException;
import pl.masi.servicedesk.api.ProcessErrors;
import pl.masi.servicedesk.data.*;
import pl.masi.servicedesk.domain.*;
import pl.masi.servicedesk.security.Actor;
@Component
public class TicketAccess {
    private final TicketRepository tickets;
    private final TicketService ticketService;
    private final UserAccountRepository users;
    private final EntityManager entityManager;
    public TicketAccess(TicketRepository tickets, TicketService ticketService, UserAccountRepository users, EntityManager entityManager) {
        this.tickets = tickets; this.ticketService = ticketService; this.users = users; this.entityManager = entityManager;
    }
    public Ticket visible(Actor actor, Integer id) {
        if (id == null || id < 1) { throw ApiException.validation("id", "Wymagany dodatni identyfikator."); }
        return tickets.findById(id).filter(ticket -> ticketService.visible(actor, ticket)).orElseThrow(ApiException::notFound);
    }
    public Ticket checked(Actor actor, Integer id, BiConsumer<Actor, Ticket> rules) {
        Ticket ticket = visible(actor, id);
        rules.accept(actor, ticket);
        return ticket;
    }
    public void lockAtVersion(Actor actor, Ticket ticket, Integer version, BiConsumer<Actor, Ticket> rules) {
        if (version == null || version < 1) { throw ApiException.validation("version", "Wymagana wersja zgłoszenia z ostatniego odczytu."); }
        lockChecked(actor, ticket, rules, version);
    }
    public void lockAndRecheck(Actor actor, Ticket ticket, BiConsumer<Actor, Ticket> rules) { lockChecked(actor, ticket, rules, null); }
    private void lockChecked(Actor actor, Ticket ticket, BiConsumer<Actor, Ticket> rules, Integer version) {
        entityManager.refresh(ticket, LockModeType.PESSIMISTIC_WRITE);
        if (version != null && !version.equals(ticket.getVersion())) { throw ProcessErrors.conflict(); }
        if (!ticketService.visible(actor, ticket)) { throw ApiException.notFound(); }
        rules.accept(actor, ticket);
    }
    public void lockShared(UserAccount account) { entityManager.refresh(account, LockModeType.PESSIMISTIC_READ); }
    public UserAccount account(Actor actor) { return users.findById(actor.id()).filter(UserAccount::getActive).orElseThrow(ApiException::unauthenticated); }
}
