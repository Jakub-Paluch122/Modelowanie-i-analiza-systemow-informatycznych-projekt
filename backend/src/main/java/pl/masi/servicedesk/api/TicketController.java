package pl.masi.servicedesk.api;
import java.net.URI;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;
import pl.masi.servicedesk.api.ApiModels.*;
import pl.masi.servicedesk.security.ActorService;
import pl.masi.servicedesk.service.TicketService;
@RestController @RequestMapping(value = "/api/v1/tickets", produces = "application/json")
public class TicketController {
    private final TicketService tickets;
    private final ActorService actors;
    public TicketController(TicketService tickets, ActorService actors) { this.tickets = tickets; this.actors = actors; }
    @PostMapping ResponseEntity<TicketView> create(@RequestBody CreateTicketRequest request, Authentication authentication) {
        TicketView result = tickets.create(actors.current(authentication), request);
        return ResponseEntity.created(URI.create("/api/v1/tickets/" + result.id())).body(result);
    }
    @GetMapping PageView<TicketView> list(@RequestParam MultiValueMap<String, String> query, Authentication authentication) { return tickets.list(actors.current(authentication), query); }
    @GetMapping("/{id}") TicketView detail(@PathVariable Integer id, Authentication authentication) { return tickets.detail(actors.current(authentication), id); }
}
