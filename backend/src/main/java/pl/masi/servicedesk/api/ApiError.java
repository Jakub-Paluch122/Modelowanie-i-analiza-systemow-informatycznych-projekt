package pl.masi.servicedesk.api;
import java.time.Instant;
import java.util.List;
public record ApiError(String code, String message, List<FieldError> fieldErrors, Instant timestamp, String path) {
    public record FieldError(String field, String message) { }
}
