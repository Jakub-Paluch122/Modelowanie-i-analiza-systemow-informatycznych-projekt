package pl.masi.servicedesk.api;
import org.springframework.security.core.Authentication;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;
import pl.masi.servicedesk.api.ProcessModels.StatisticsView;
import pl.masi.servicedesk.security.ActorService;
import pl.masi.servicedesk.service.StatisticsService;
@RestController @RequestMapping(value = "/api/v1", produces = "application/json")
public class StatisticsController {
    private final StatisticsService statistics;
    private final ActorService actors;
    public StatisticsController(StatisticsService statistics, ActorService actors) { this.statistics = statistics; this.actors = actors; }
    @GetMapping("/statistics") StatisticsView statistics(@RequestParam MultiValueMap<String, String> query, Authentication authentication) { return statistics.summary(actors.current(authentication), query); }
}
