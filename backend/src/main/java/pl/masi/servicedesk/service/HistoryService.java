package pl.masi.servicedesk.service;
import java.util.List;
import java.util.Set;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.util.MultiValueMap;
import pl.masi.servicedesk.api.QueryParameters;
import pl.masi.servicedesk.api.ApiModels.PageView;
import pl.masi.servicedesk.api.ProcessModels.HistoryView;
import pl.masi.servicedesk.data.HistoryReadRepository;
import pl.masi.servicedesk.security.Actor;
@Service
public class HistoryService {
    private final TicketAccess access;
    private final HistoryReadRepository history;
    public HistoryService(TicketAccess access, HistoryReadRepository history) { this.access = access; this.history = history; }
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public PageView<HistoryView> list(Actor actor, Integer id, MultiValueMap<String, String> query) {
        access.visible(actor, id);
        QueryParameters.allowed(query, Set.of("page")); int page = QueryParameters.page(query);
        long count = history.countByTicketId(id);
        if ((long) page * 20 >= count) { return PageView.of(List.of(), page, count); }
        return PageView.of(history.findByTicketId(id, PageRequest.of(page, 20, Sort.by("createdAt", "id"))).stream().map(HistoryView::from).toList(), page, count);
    }
}
