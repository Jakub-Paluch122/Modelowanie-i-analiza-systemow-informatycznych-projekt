package pl.masi.servicedesk.api;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import pl.masi.servicedesk.domain.*;
public final class ProcessModels {
    private ProcessModels() { }
    public record VersionRequest(Integer version) { }
    public record AssignRequest(Integer assigneeId, Integer version) { }
    public record ResolveRequest(String resolution, Integer version) { }
    public record CancelRequest(Integer version, String reason) { }
    public record RejectRequest(String reason, Integer version) { }
    public record PriorityRequest(String priority, Integer version) { }
    public record CommentRequest(String content, Integer version) { }
    public record CommentView(Integer id, Integer ticketId, Integer authorId, String authorName, String content, Instant createdAt) {
        public static CommentView from(TicketComment comment) {
            return new CommentView(comment.getId(), comment.getTicket().getId(), comment.getAuthor().getId(), comment.getAuthor().getDisplayName(), comment.getContent(), comment.getCreatedAt());
        }
    }
    public record HistoryView(Integer id, Integer ticketId, Integer actorId, String actorName, HistoryType type, TicketStatus oldStatus, TicketStatus newStatus, Priority oldPriority, Priority newPriority, Integer oldAssigneeId, Integer newAssigneeId, String oldAssigneeName, String newAssigneeName, CloseReason closeReason, String reason, Instant createdAt) {
        public static HistoryView from(TicketHistoryEntry entry) {
            UserAccount before = entry.getOldAssignee(); UserAccount after = entry.getNewAssignee();
            return new HistoryView(entry.getId(), entry.getTicket().getId(), entry.getActor().getId(), entry.getActor().getDisplayName(), entry.getType(), entry.getOldStatus(), entry.getNewStatus(), entry.getOldPriority(), entry.getNewPriority(),
                before == null ? null : before.getId(), after == null ? null : after.getId(), before == null ? null : before.getDisplayName(), after == null ? null : after.getDisplayName(), entry.getCloseReason(), entry.getReason(), entry.getCreatedAt());
        }
    }
    public record CategoryCount(Integer categoryId, String categoryName, long count) { }
    public record StatisticsView(Map<TicketStatus, Long> byStatus, List<CategoryCount> byCategory, Map<CloseReason, Long> closedByReason, Instant generatedAt) { }
}
