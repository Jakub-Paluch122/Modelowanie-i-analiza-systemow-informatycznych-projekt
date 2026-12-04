package pl.masi.servicedesk.service;
import java.util.List;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.data.domain.*;
import org.springframework.util.MultiValueMap;
import pl.masi.servicedesk.api.*;
import pl.masi.servicedesk.api.ApiModels.*;
import pl.masi.servicedesk.data.*;
import pl.masi.servicedesk.domain.Role;
import pl.masi.servicedesk.security.Actor;
@Service
public class CatalogService {
    private final CategoryRepository categories;
    private final UserAccountRepository users;
    public CatalogService(CategoryRepository categories, UserAccountRepository users) { this.categories = categories; this.users = users; }
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public PageView<CategoryView> categories(MultiValueMap<String, String> query) {
        QueryParameters.allowed(query, Set.of("page")); int page = QueryParameters.page(query); long count = categories.countByActiveTrue();
        if ((long) page * 20 >= count) { return PageView.of(List.of(), page, count); }
        return PageView.of(categories.findByActiveTrue(PageRequest.of(page, 20, Sort.by("name", "id"))).stream().map(CategoryView::from).toList(), page, count);
    }
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public PageView<TechnicianView> technicians(Actor actor, MultiValueMap<String, String> query) {
        if (actor.role() != Role.ADMIN) { throw ApiException.forbidden(); }
        QueryParameters.allowed(query, Set.of("page")); int page = QueryParameters.page(query); long count = users.countByRoleAndActiveTrue(Role.TECHNICIAN);
        if ((long) page * 20 >= count) { return PageView.of(List.of(), page, count); }
        return PageView.of(users.findByRoleAndActiveTrue(Role.TECHNICIAN, PageRequest.of(page, 20, Sort.by("displayName", "id"))).stream().map(TechnicianView::from).toList(), page, count);
    }
}
