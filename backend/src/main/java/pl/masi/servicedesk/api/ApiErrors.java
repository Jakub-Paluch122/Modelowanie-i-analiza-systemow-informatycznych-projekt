package pl.masi.servicedesk.api;
import java.io.IOException;
import java.time.Clock;
import java.util.List;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;
@Component
public class ApiErrors {
    private final JsonMapper mapper;
    private final Clock clock;
    public ApiErrors(JsonMapper mapper, Clock clock) { this.mapper = mapper; this.clock = clock; }
    public ApiError body(String code, String message, List<ApiError.FieldError> fields, String path) { return new ApiError(code, message, fields, clock.instant(), path); }
    public void write(HttpServletRequest request, HttpServletResponse response, int status, String code, String message) throws IOException {
        response.setStatus(status); response.setContentType("application/json"); response.setCharacterEncoding("UTF-8");
        response.setHeader("Cache-Control", "no-store");
        mapper.writeValue(response.getWriter(), body(code, message, List.of(), request.getRequestURI()));
    }
}
