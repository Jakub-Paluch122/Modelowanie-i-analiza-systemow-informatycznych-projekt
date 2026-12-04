package pl.masi.servicedesk.data;
import pl.masi.servicedesk.domain.Ticket;
import java.util.Optional;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
public interface TicketRepository extends JpaRepository<Ticket, Integer>, JpaSpecificationExecutor<Ticket> {
    @Override @EntityGraph(attributePaths = {"category", "reporter", "assignee"})
    Page<Ticket> findAll(Specification<Ticket> spec, Pageable pageable);
    @Override @EntityGraph(attributePaths = {"category", "reporter", "assignee"})
    Optional<Ticket> findById(Integer id);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from Ticket t where t.id = :id")
    Optional<Ticket> findLockedById(@Param("id") Integer id);
}
