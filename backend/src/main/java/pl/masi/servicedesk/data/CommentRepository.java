package pl.masi.servicedesk.data;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import pl.masi.servicedesk.domain.TicketComment;
public interface CommentRepository extends JpaRepository<TicketComment, Integer> {
    long countByTicketId(Integer ticketId);
    @EntityGraph(attributePaths = {"author"})
    List<TicketComment> findByTicketId(Integer ticketId, Pageable pageable);
}
