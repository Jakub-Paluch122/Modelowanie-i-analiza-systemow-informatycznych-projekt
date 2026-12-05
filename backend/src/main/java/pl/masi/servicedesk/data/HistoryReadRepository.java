package pl.masi.servicedesk.data;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.repository.Repository;
import pl.masi.servicedesk.domain.TicketHistoryEntry;
public interface HistoryReadRepository extends Repository<TicketHistoryEntry, Integer> {
    long countByTicketId(Integer ticketId);
    @EntityGraph(attributePaths = {"actor", "oldAssignee", "newAssignee"})
    List<TicketHistoryEntry> findByTicketId(Integer ticketId, Pageable pageable);
}
