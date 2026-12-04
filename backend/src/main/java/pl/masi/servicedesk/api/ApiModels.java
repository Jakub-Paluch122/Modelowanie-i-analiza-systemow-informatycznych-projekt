package pl.masi.servicedesk.api;
import java.time.Instant;
import java.util.List;
import pl.masi.servicedesk.domain.*;
import pl.masi.servicedesk.security.Actor;
public final class ApiModels {
    private ApiModels() { }
    public record LoginRequest(String login, String password) {
        @Override public String toString() { return "LoginRequest[password=<redacted>]"; }
    }
    public record CreateTicketRequest(String title, String description, Integer categoryId) { }
    public record CsrfView(String token, String headerName) { }
    public record SessionUser(Integer id, String login, String displayName, Role role) {
        public static SessionUser from(Actor actor) { return new SessionUser(actor.id(), actor.login(), actor.displayName(), actor.role()); }
    }
    public record CategoryView(Integer id, String name, boolean active, Integer version) {
        public static CategoryView from(Category category) { return new CategoryView(category.getId(), category.getName(), category.getActive(), category.getVersion()); }
    }
    public record TechnicianView(Integer id, String displayName) {
        public static TechnicianView from(UserAccount user) { return new TechnicianView(user.getId(), user.getDisplayName()); }
    }
    public record PageView<T>(List<T> items, int page, int pageSize, long totalItems, long totalPages) {
        public static <T> PageView<T> of(List<T> items, int page, long total) { return new PageView<>(List.copyOf(items), page, 20, total, (total + 19) / 20); }
    }
    public record TicketView(Integer id, String title, String description, Integer categoryId, String categoryName, Integer reporterId, String reporterName, Integer assigneeId, String assigneeName, TicketStatus status, Priority priority, CloseReason closeReason, Integer version, Instant createdAt, Instant updatedAt) {
        public static TicketView from(Ticket ticket) {
            UserAccount assignee = ticket.getAssignee();
            return new TicketView(ticket.getId(), ticket.getTitle(), ticket.getDescription(), ticket.getCategory().getId(), ticket.getCategory().getName(), ticket.getReporter().getId(), ticket.getReporter().getDisplayName(), assignee == null ? null : assignee.getId(), assignee == null ? null : assignee.getDisplayName(), ticket.getStatus(), ticket.getPriority(), ticket.getCloseReason(), ticket.getVersion(), ticket.getCreatedAt(), ticket.getUpdatedAt());
        }
    }
}
