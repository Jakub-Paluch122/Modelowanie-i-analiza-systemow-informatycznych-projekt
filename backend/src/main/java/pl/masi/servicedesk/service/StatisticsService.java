package pl.masi.servicedesk.service;
import java.time.Clock;
import java.time.temporal.ChronoUnit;
import java.util.EnumMap;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.util.MultiValueMap;
import pl.masi.servicedesk.api.*;
import pl.masi.servicedesk.api.ProcessModels.*;
import pl.masi.servicedesk.data.StatisticsRepository;
import pl.masi.servicedesk.domain.*;
import pl.masi.servicedesk.security.Actor;
@Service
public class StatisticsService {
    private final StatisticsRepository statistics;
    private final Clock clock;
    public StatisticsService(StatisticsRepository statistics, Clock clock) { this.statistics = statistics; this.clock = clock; }
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public StatisticsView summary(Actor actor, MultiValueMap<String, String> query) {
        if (actor.role() != Role.ADMIN) { throw ApiException.forbidden(); }
        QueryParameters.allowed(query, Set.of());
        Map<TicketStatus, Long> byStatus = new EnumMap<>(TicketStatus.class);
        for (TicketStatus status : TicketStatus.values()) { byStatus.put(status, 0L); }
        for (Object[] row : statistics.countByStatus()) { byStatus.put((TicketStatus) row[0], (Long) row[1]); }
        Map<CloseReason, Long> byReason = new EnumMap<>(CloseReason.class);
        for (CloseReason reason : CloseReason.values()) { byReason.put(reason, 0L); }
        for (Object[] row : statistics.countClosedByReason()) { byReason.put((CloseReason) row[0], (Long) row[1]); }
        var byCategory = statistics.countByCategory().stream().map(row -> new CategoryCount((Integer) row[0], (String) row[1], (Long) row[2])).toList();
        return new StatisticsView(byStatus, byCategory, byReason, clock.instant().truncatedTo(ChronoUnit.MICROS));
    }
}
