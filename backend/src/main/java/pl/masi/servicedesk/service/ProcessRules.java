package pl.masi.servicedesk.service;
import java.util.Set;
import pl.masi.servicedesk.api.ApiException;
import pl.masi.servicedesk.api.ProcessErrors;
import pl.masi.servicedesk.domain.*;
import pl.masi.servicedesk.security.Actor;
final class ProcessRules {
    private ProcessRules() { }
    static void accept(Actor actor, Ticket ticket) { role(actor, Role.TECHNICIAN); state(ticket, Set.of(TicketStatus.NEW)); }
    static void assign(Actor actor, Ticket ticket) { role(actor, Role.ADMIN); state(ticket, Set.of(TicketStatus.NEW, TicketStatus.ACCEPTED, TicketStatus.IN_PROGRESS)); }
    static void start(Actor actor, Ticket ticket) { assignedTechnician(actor, ticket); state(ticket, Set.of(TicketStatus.ACCEPTED)); }
    static void resolve(Actor actor, Ticket ticket) { assignedTechnician(actor, ticket); state(ticket, Set.of(TicketStatus.IN_PROGRESS)); }
    static void cancel(Actor actor, Ticket ticket) {
        role(actor, Role.REPORTER);
        if (!actor.id().equals(ticket.getReporter().getId())) { throw ApiException.forbidden(); }
        state(ticket, Set.of(TicketStatus.NEW));
    }
    static void reject(Actor actor, Ticket ticket) { role(actor, Role.ADMIN); state(ticket, Set.of(TicketStatus.NEW, TicketStatus.ACCEPTED)); }
    static void priority(Actor actor, Ticket ticket) {
        if (actor.role() != Role.ADMIN) { assignedTechnician(actor, ticket); }
        state(ticket, Set.of(TicketStatus.NEW, TicketStatus.ACCEPTED, TicketStatus.IN_PROGRESS));
    }
    static void comment(Actor actor, Ticket ticket) {
        boolean allowed = switch (actor.role()) {
            case ADMIN -> true;
            case REPORTER -> actor.id().equals(ticket.getReporter().getId());
            case TECHNICIAN -> assignedTo(actor, ticket);
        };
        if (!allowed) { throw ApiException.forbidden(); }
        if (ticket.getStatus() == TicketStatus.CLOSED) { throw ProcessErrors.ticketClosed(); }
    }
    private static void role(Actor actor, Role required) { if (actor.role() != required) { throw ApiException.forbidden(); } }
    private static void assignedTechnician(Actor actor, Ticket ticket) {
        if (actor.role() != Role.TECHNICIAN || !assignedTo(actor, ticket)) { throw ApiException.forbidden(); }
    }
    private static boolean assignedTo(Actor actor, Ticket ticket) { return ticket.getAssignee() != null && actor.id().equals(ticket.getAssignee().getId()); }
    private static void state(Ticket ticket, Set<TicketStatus> allowed) { if (!allowed.contains(ticket.getStatus())) { throw ProcessErrors.invalidTransition(); } }
}
