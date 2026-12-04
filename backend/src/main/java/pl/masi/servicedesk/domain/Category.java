package pl.masi.servicedesk.domain;
import jakarta.persistence.*;
import java.time.Instant;
import org.springframework.data.domain.Persistable;
@Entity
@Table(name = "category")
public class Category implements Persistable<Integer> {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;
    @Column(nullable = false, length = 80)
    private String name;
    @Column(nullable = false)
    private boolean active;
    @Version @Column(nullable = false)
    private Integer version = 1;
    protected Category() { }

public Category(String name, boolean active) { this.name = name; this.active = active; }

    public Integer getId() { return id; }
    @Override public boolean isNew() { return id == null; }
    public String getName() { return name; }
    public boolean getActive() { return active; }
    public Integer getVersion() { return version; }
}
