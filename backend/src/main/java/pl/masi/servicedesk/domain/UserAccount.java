package pl.masi.servicedesk.domain;
import jakarta.persistence.*;
import java.time.Instant;
import org.springframework.data.domain.Persistable;
@Entity
@Table(name = "app_user")
public class UserAccount implements Persistable<Integer> {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;
    @Column(nullable = false, length = 50)
    private String login;
    @Column(name = "password_hash", nullable = false, length = 100)
    private String passwordHash;
    @Column(name = "display_name", nullable = false, length = 100)
    private String displayName;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 20)
    private Role role;
    @Column(nullable = false)
    private boolean active;
    @Version @Column(nullable = false)
    private Integer version = 1;
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;
    protected UserAccount() { }

public UserAccount(String login, String passwordHash, String displayName, Role role, boolean active, Instant createdAt) {
    this.login = login; this.passwordHash = passwordHash; this.displayName = displayName;
    this.role = role; this.active = active; this.createdAt = createdAt;
}

    public Integer getId() { return id; }
    @Override public boolean isNew() { return id == null; }
    public String getLogin() { return login; }
    @com.fasterxml.jackson.annotation.JsonIgnore
    public String getPasswordHash() { return passwordHash; }
    public String getDisplayName() { return displayName; }
    public Role getRole() { return role; }
    public boolean getActive() { return active; }
    public Integer getVersion() { return version; }
    public Instant getCreatedAt() { return createdAt; }
}
