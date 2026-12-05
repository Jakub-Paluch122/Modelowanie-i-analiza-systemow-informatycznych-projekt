package pl.masi.servicedesk.service;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.masi.servicedesk.api.*;
import pl.masi.servicedesk.api.ApiModels.TicketView;
import pl.masi.servicedesk.api.ProcessModels.*;
import pl.masi.servicedesk.data.*;
import pl.masi.servicedesk.domain.*;
import pl.masi.servicedesk.security.Actor;
@Service
public class ProcessService {
    private final TicketAccess access;
    private final TicketRepository tickets;
    private final UserAccountRepository users;
    private final HistoryRepository history;
    private final CommentRepository comments;
    private final Clock clock;
    public ProcessService(TicketAccess access, TicketRepository tickets, UserAccountRepository users, HistoryRepository history, CommentRepository comments, Clock clock) {
        this.access = access; this.tickets = tickets; this.users = users; this.history = history; this.comments = comments; this.clock = clock;
    }
    @Transactional
    public TicketView accept(Actor actor, Integer id, VersionRequest input) {
        Ticket ticket = access.checked(actor, id, ProcessRules::accept);
        access.lockAtVersion(actor, ticket, input.version(), ProcessRules::accept);
        UserAccount me = access.account(actor); Instant now = now();
        ticket.assignTo(me, now);
        history.save(TicketHistoryEntry.statusChanged(ticket, me, TicketStatus.NEW, TicketStatus.ACCEPTED, null, null, now));
        history.save(TicketHistoryEntry.assigneeChanged(ticket, me, null, me, now));
        return saved(ticket);
    }
    @Transactional
    public TicketView assign(Actor actor, Integer id, AssignRequest input) {
        Ticket ticket = access.checked(actor, id, ProcessRules::assign);
        if (input.assigneeId() == null || input.assigneeId() < 1) { throw invalidAssignee(); }
        UserAccount target = users.findById(input.assigneeId()).filter(ProcessService::activeTechnician).orElseThrow(ProcessService::invalidAssignee);
        access.lockAtVersion(actor, ticket, input.version(), ProcessRules::assign);
        access.lockShared(target);
        if (!activeTechnician(target)) { throw invalidAssignee(); }
        UserAccount previous = ticket.getAssignee();
        if (previous != null && previous.getId().equals(target.getId())) { throw ApiException.validation("assigneeId", "Ten serwisant jest już przydzielony."); }
        UserAccount me = access.account(actor); Instant now = now(); TicketStatus before = ticket.getStatus();
        ticket.assignTo(target, now);
        if (before == TicketStatus.NEW) { history.save(TicketHistoryEntry.statusChanged(ticket, me, TicketStatus.NEW, TicketStatus.ACCEPTED, null, null, now)); }
        history.save(TicketHistoryEntry.assigneeChanged(ticket, me, previous, target, now));
        return saved(ticket);
    }
    @Transactional
    public TicketView start(Actor actor, Integer id, VersionRequest input) {
        Ticket ticket = access.checked(actor, id, ProcessRules::start);
        access.lockAtVersion(actor, ticket, input.version(), ProcessRules::start);
        UserAccount me = access.account(actor); Instant now = now();
        ticket.start(now);
        history.save(TicketHistoryEntry.statusChanged(ticket, me, TicketStatus.ACCEPTED, TicketStatus.IN_PROGRESS, null, null, now));
        return saved(ticket);
    }
    @Transactional
    public TicketView resolve(Actor actor, Integer id, ResolveRequest input) {
        Ticket ticket = access.checked(actor, id, ProcessRules::resolve);
        String resolution = InputText.required(input.resolution(), "resolution", 1, 2000);
        access.lockAtVersion(actor, ticket, input.version(), ProcessRules::resolve);
        UserAccount me = access.account(actor); Instant now = now();
        comments.save(new TicketComment(ticket, me, resolution, now));
        ticket.close(CloseReason.RESOLVED, now);
        history.save(TicketHistoryEntry.statusChanged(ticket, me, TicketStatus.IN_PROGRESS, TicketStatus.CLOSED, CloseReason.RESOLVED, null, now));
        return saved(ticket);
    }
    @Transactional
    public TicketView cancel(Actor actor, Integer id, CancelRequest input) {
        Ticket ticket = access.checked(actor, id, ProcessRules::cancel);
        String reason = input.reason() == null ? null : InputText.required(input.reason(), "reason", 1, 2000);
        access.lockAtVersion(actor, ticket, input.version(), ProcessRules::cancel);
        return close(actor, ticket, TicketStatus.NEW, CloseReason.CANCELLED, reason);
    }
    @Transactional
    public TicketView reject(Actor actor, Integer id, RejectRequest input) {
        Ticket ticket = access.checked(actor, id, ProcessRules::reject);
        String reason = InputText.required(input.reason(), "reason", 1, 2000);
        access.lockAtVersion(actor, ticket, input.version(), ProcessRules::reject);
        return close(actor, ticket, ticket.getStatus(), CloseReason.REJECTED, reason);
    }
    @Transactional
    public TicketView priority(Actor actor, Integer id, PriorityRequest input) {
        Ticket ticket = access.checked(actor, id, ProcessRules::priority);
        Priority value = QueryParameters.enumeration(input.priority(), "priority", Priority.class);
        if (value == null) { throw ApiException.validation("priority", "Wymagany priorytet LOW, NORMAL albo HIGH."); }
        access.lockAtVersion(actor, ticket, input.version(), ProcessRules::priority);
        Priority old = ticket.getPriority();
        if (old == value) { throw ApiException.validation("priority", "Zgłoszenie ma już ten priorytet."); }
        UserAccount me = access.account(actor); Instant now = now();
        ticket.changePriority(value, now);
        history.save(TicketHistoryEntry.priorityChanged(ticket, me, old, value, now));
        return saved(ticket);
    }
    private TicketView close(Actor actor, Ticket ticket, TicketStatus from, CloseReason reason, String justification) {
        UserAccount me = access.account(actor); Instant now = now();
        ticket.close(reason, now);
        history.save(TicketHistoryEntry.statusChanged(ticket, me, from, TicketStatus.CLOSED, reason, justification, now));
        return saved(ticket);
    }
    private TicketView saved(Ticket ticket) { return TicketView.from(tickets.saveAndFlush(ticket)); }
    private Instant now() { return clock.instant().truncatedTo(ChronoUnit.MICROS); }
    private static boolean activeTechnician(UserAccount account) { return account.getActive() && account.getRole() == Role.TECHNICIAN; }
    private static ApiException invalidAssignee() { return ApiException.validation("assigneeId", "Wskaż aktywnego serwisanta."); }
}
