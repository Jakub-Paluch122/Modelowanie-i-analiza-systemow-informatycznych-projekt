package pl.masi.servicedesk.domain;
import jakarta.persistence.*;
import java.time.Instant;
import org.springframework.data.domain.Persistable;
@Entity
@Table(name = "ticket")
public class Ticket implements Persistable<Integer> {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;
    @Column(nullable = false, length = 150)
    private String title;
    @Column(nullable = false, length = 5000)
    private String description;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "category_id", nullable = false)
    private Category category;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "reporter_id", nullable = false)
    private UserAccount reporter;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "assignee_id", nullable = true)
    private UserAccount assignee;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 20)
    private TicketStatus status;
    @Enumerated(EnumType.STRING) @Column(name = "close_reason", length = 20)
    private CloseReason closeReason;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 10)
    private Priority priority;
    @Version @Column(nullable = false)
    private Integer version = 1;
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
    protected Ticket() { }

public Ticket(String title, String description, Category category, UserAccount reporter, Instant now) {
    this.title = title; this.description = description; this.category = category; this.reporter = reporter;
    this.status = TicketStatus.NEW; this.priority = Priority.NORMAL; this.createdAt = now; this.updatedAt = now;
}

    public Integer getId() { return id; }
    @Override public boolean isNew() { return id == null; }
    public String getTitle() { return title; }
    public String getDescription() { return description; }
    public Category getCategory() { return category; }
    public UserAccount getReporter() { return reporter; }
    public UserAccount getAssignee() { return assignee; }
    public TicketStatus getStatus() { return status; }
    public CloseReason getCloseReason() { return closeReason; }
    public Priority getPriority() { return priority; }
    public Integer getVersion() { return version; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }

    public void assignTo(UserAccount technician, Instant now) {
        if (status == TicketStatus.NEW) { status = TicketStatus.ACCEPTED; }
        assignee = technician; updatedAt = now;
    }
    public void start(Instant now) { status = TicketStatus.IN_PROGRESS; updatedAt = now; }
    public void close(CloseReason reason, Instant now) { status = TicketStatus.CLOSED; closeReason = reason; updatedAt = now; }
    public void changePriority(Priority value, Instant now) { priority = value; updatedAt = now; }
}
