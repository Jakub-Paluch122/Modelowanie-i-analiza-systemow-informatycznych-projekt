package pl.masi.servicedesk.service;
import java.time.Instant;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import pl.masi.servicedesk.data.HistoryRepository;
import pl.masi.servicedesk.domain.*;
@Service
public class CreatedHistoryWriter {
    private final HistoryRepository history;
    public CreatedHistoryWriter(HistoryRepository history) { this.history = history; }
    @Transactional(propagation = Propagation.MANDATORY)
    public void recordCreated(Ticket ticket, UserAccount actor, Instant now) { history.save(TicketHistoryEntry.created(ticket, actor, now)); }
}
