package pl.masi.servicedesk.api;
import java.util.List;
import org.springframework.http.HttpStatus;
public class ApiException extends RuntimeException {
    private final HttpStatus status;
    private final String code;
    private final List<ApiError.FieldError> fields;
    public ApiException(HttpStatus status, String code, String message, List<ApiError.FieldError> fields) {
        super(message); this.status = status; this.code = code; this.fields = List.copyOf(fields);
    }
    public HttpStatus status() { return status; }
    public String code() { return code; }
    public List<ApiError.FieldError> fields() { return fields; }
    public static ApiException unauthenticated() { return new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "Wymagane poprawne logowanie.", List.of()); }
    public static ApiException forbidden() { return new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "Brak uprawnień do operacji.", List.of()); }
    public static ApiException notFound() { return new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "Nie znaleziono zasobu.", List.of()); }
    public static ApiException validation(String field, String message) { return new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", "Popraw dane formularza.", List.of(new ApiError.FieldError(field, message))); }
}
