package pl.masi.servicedesk.data;
import pl.masi.servicedesk.domain.TicketHistoryEntry;
import org.springframework.data.jpa.repository.JpaRepository;
public interface HistoryRepository extends JpaRepository<TicketHistoryEntry, Integer> { }
