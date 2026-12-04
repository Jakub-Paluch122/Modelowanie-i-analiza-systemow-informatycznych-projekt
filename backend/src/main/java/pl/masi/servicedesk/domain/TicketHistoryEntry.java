package pl.masi.servicedesk.domain;
import jakarta.persistence.*;
import java.time.Instant;
@Entity
@Table(name = "ticket_history_entry")
public class TicketHistoryEntry {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "ticket_id", nullable = false)
    private Ticket ticket;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "actor_id", nullable = false)
    private UserAccount actor;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 30)
    private HistoryType type;
    @Enumerated(EnumType.STRING) @Column(name = "old_status", length = 20)
    private TicketStatus oldStatus;
    @Enumerated(EnumType.STRING) @Column(name = "new_status", length = 20)
    private TicketStatus newStatus;
    @Enumerated(EnumType.STRING) @Column(name = "old_priority", length = 20)
    private Priority oldPriority;
    @Enumerated(EnumType.STRING) @Column(name = "new_priority", length = 20)
    private Priority newPriority;
    @Enumerated(EnumType.STRING) @Column(name = "close_reason", length = 20)
    private CloseReason closeReason;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "old_assignee_id", nullable = true)
    private UserAccount oldAssignee;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "new_assignee_id", nullable = true)
    private UserAccount newAssignee;
    @Column(length = 2000)
    private String reason;
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;
    protected TicketHistoryEntry() { }

public static TicketHistoryEntry created(Ticket ticket, UserAccount actor, Instant now) {
    TicketHistoryEntry entry = new TicketHistoryEntry();
    entry.ticket = ticket; entry.actor = actor; entry.type = HistoryType.CREATED;
    entry.newStatus = TicketStatus.NEW; entry.newPriority = Priority.NORMAL; entry.createdAt = now;
    return entry;
}

    public Integer getId() { return id; }
    public Ticket getTicket() { return ticket; }
    public UserAccount getActor() { return actor; }
    public HistoryType getType() { return type; }
    public TicketStatus getOldStatus() { return oldStatus; }
    public TicketStatus getNewStatus() { return newStatus; }
    public Priority getOldPriority() { return oldPriority; }
    public Priority getNewPriority() { return newPriority; }
    public CloseReason getCloseReason() { return closeReason; }
    public UserAccount getOldAssignee() { return oldAssignee; }
    public UserAccount getNewAssignee() { return newAssignee; }
    public String getReason() { return reason; }
    public Instant getCreatedAt() { return createdAt; }
}
