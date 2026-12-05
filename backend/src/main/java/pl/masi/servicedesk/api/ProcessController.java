package pl.masi.servicedesk.api;
import java.net.URI;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;
import pl.masi.servicedesk.api.ApiModels.*;
import pl.masi.servicedesk.api.ProcessModels.*;
import pl.masi.servicedesk.security.ActorService;
import pl.masi.servicedesk.service.*;
@RestController @RequestMapping(value = "/api/v1/tickets/{id}", produces = "application/json")
public class ProcessController {
    private final ProcessService process;
    private final CommentService comments;
    private final HistoryService history;
    private final ActorService actors;
    public ProcessController(ProcessService process, CommentService comments, HistoryService history, ActorService actors) {
        this.process = process; this.comments = comments; this.history = history; this.actors = actors;
    }
    @PostMapping("/accept") TicketView accept(@PathVariable Integer id, @RequestBody VersionRequest request, Authentication authentication) { return process.accept(actors.current(authentication), id, request); }
    @PostMapping("/assign") TicketView assign(@PathVariable Integer id, @RequestBody AssignRequest request, Authentication authentication) { return process.assign(actors.current(authentication), id, request); }
    @PostMapping("/start") TicketView start(@PathVariable Integer id, @RequestBody VersionRequest request, Authentication authentication) { return process.start(actors.current(authentication), id, request); }
    @PostMapping("/resolve") TicketView resolve(@PathVariable Integer id, @RequestBody ResolveRequest request, Authentication authentication) { return process.resolve(actors.current(authentication), id, request); }
    @PostMapping("/cancel") TicketView cancel(@PathVariable Integer id, @RequestBody CancelRequest request, Authentication authentication) { return process.cancel(actors.current(authentication), id, request); }
    @PostMapping("/reject") TicketView reject(@PathVariable Integer id, @RequestBody RejectRequest request, Authentication authentication) { return process.reject(actors.current(authentication), id, request); }
    @PatchMapping("/priority") TicketView priority(@PathVariable Integer id, @RequestBody PriorityRequest request, Authentication authentication) { return process.priority(actors.current(authentication), id, request); }
    @GetMapping("/comments") PageView<CommentView> comments(@PathVariable Integer id, @RequestParam MultiValueMap<String, String> query, Authentication authentication) { return comments.list(actors.current(authentication), id, query); }
    @PostMapping("/comments") ResponseEntity<CommentView> addComment(@PathVariable Integer id, @RequestBody CommentRequest request, Authentication authentication) {
        CommentView result = comments.add(actors.current(authentication), id, request);
        return ResponseEntity.created(URI.create("/api/v1/tickets/" + result.ticketId() + "/comments")).body(result);
    }
    @GetMapping("/history") PageView<HistoryView> history(@PathVariable Integer id, @RequestParam MultiValueMap<String, String> query, Authentication authentication) { return history.list(actors.current(authentication), id, query); }
}
