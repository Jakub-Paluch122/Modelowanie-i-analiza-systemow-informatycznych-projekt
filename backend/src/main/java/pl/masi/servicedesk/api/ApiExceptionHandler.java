package pl.masi.servicedesk.api;
import java.util.List;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.http.MediaType;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpMediaTypeNotAcceptableException;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.resource.NoResourceFoundException;
@RestControllerAdvice
public class ApiExceptionHandler {
    private static final Logger LOG = LoggerFactory.getLogger(ApiExceptionHandler.class);
    private final ApiErrors errors;
    public ApiExceptionHandler(ApiErrors errors) { this.errors = errors; }
    @ExceptionHandler(ApiException.class)
    ResponseEntity<ApiError> domain(ApiException error, HttpServletRequest request) { return response(error.status().value(), error.code(), error.getMessage(), error.fields(), request); }
    @ExceptionHandler(AuthenticationException.class)
    ResponseEntity<ApiError> login(AuthenticationException error, HttpServletRequest request) { return domain(ApiException.unauthenticated(), request); }
    @ExceptionHandler(AccessDeniedException.class)
    ResponseEntity<ApiError> denied(AccessDeniedException error, HttpServletRequest request) { return domain(ApiException.forbidden(), request); }
    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<ApiError> unreadable(HttpMessageNotReadableException error, HttpServletRequest request) { return domain(ApiException.validation("request", "Niepoprawny JSON, typ lub nieznane pole."), request); }
    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    ResponseEntity<ApiError> type(MethodArgumentTypeMismatchException error, HttpServletRequest request) { return domain(ApiException.validation(error.getName(), "Niepoprawny typ parametru."), request); }
    @ExceptionHandler(NoResourceFoundException.class)
    ResponseEntity<ApiError> missing(NoResourceFoundException error, HttpServletRequest request) { return domain(ApiException.notFound(), request); }
    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    ResponseEntity<ApiError> method(HttpRequestMethodNotSupportedException error, HttpServletRequest request) { return response(405, "VALIDATION_ERROR", "Metoda nie jest obsługiwana.", List.of(), request); }
    @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
    ResponseEntity<ApiError> mediaType(HttpMediaTypeNotSupportedException error, HttpServletRequest request) { return response(415, "VALIDATION_ERROR", "Wymagany format application/json.", List.of(), request); }
    @ExceptionHandler(HttpMediaTypeNotAcceptableException.class)
    ResponseEntity<ApiError> accept(HttpMediaTypeNotAcceptableException error, HttpServletRequest request) { return response(406, "VALIDATION_ERROR", "API zwraca dane w formacie application/json.", List.of(), request); }
    @ExceptionHandler(Exception.class)
    ResponseEntity<ApiError> unexpected(Exception error, HttpServletRequest request) {
        LOG.error("Błąd obsługi żądania: {}", error.getClass().getSimpleName());
        return response(500, "INTERNAL_ERROR", "Wystąpił błąd serwera.", List.of(), request);
    }
    private ResponseEntity<ApiError> response(int status, String code, String message, List<ApiError.FieldError> fields, HttpServletRequest request) {
        return ResponseEntity.status(status).contentType(MediaType.APPLICATION_JSON).header("Cache-Control", "no-store").body(errors.body(code, message, fields, request.getRequestURI()));
    }
}
