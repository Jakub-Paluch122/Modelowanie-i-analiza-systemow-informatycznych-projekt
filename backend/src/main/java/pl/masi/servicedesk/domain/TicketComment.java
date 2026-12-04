package pl.masi.servicedesk.domain;
import jakarta.persistence.*;
import java.time.Instant;
@Entity
@Table(name = "comment")
public class TicketComment {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "ticket_id", nullable = false)
    private Ticket ticket;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "author_id", nullable = false)
    private UserAccount author;
    @Column(nullable = false, length = 2000)
    private String content;
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;
    protected TicketComment() { }

public TicketComment(Ticket ticket, UserAccount author, String content, Instant now) {
    this.ticket = ticket; this.author = author; this.content = content; this.createdAt = now;
}

    public Integer getId() { return id; }
    public Ticket getTicket() { return ticket; }
    public UserAccount getAuthor() { return author; }
    public String getContent() { return content; }
    public Instant getCreatedAt() { return createdAt; }
}
