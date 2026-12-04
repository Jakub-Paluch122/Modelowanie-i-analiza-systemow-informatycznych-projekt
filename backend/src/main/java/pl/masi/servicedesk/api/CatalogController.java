package pl.masi.servicedesk.api;
import org.springframework.security.core.Authentication;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;
import pl.masi.servicedesk.api.ApiModels.*;
import pl.masi.servicedesk.security.ActorService;
import pl.masi.servicedesk.service.CatalogService;
@RestController @RequestMapping(value = "/api/v1", produces = "application/json")
public class CatalogController {
    private final CatalogService catalogs;
    private final ActorService actors;
    public CatalogController(CatalogService catalogs, ActorService actors) { this.catalogs = catalogs; this.actors = actors; }
    @GetMapping("/categories") PageView<CategoryView> categories(@RequestParam MultiValueMap<String, String> query) { return catalogs.categories(query); }
    @GetMapping("/technicians") PageView<TechnicianView> technicians(@RequestParam MultiValueMap<String, String> query, Authentication authentication) { return catalogs.technicians(actors.current(authentication), query); }
}
