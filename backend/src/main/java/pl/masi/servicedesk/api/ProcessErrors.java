package pl.masi.servicedesk.api;
import java.util.List;
import org.springframework.http.HttpStatus;
public final class ProcessErrors {
    private ProcessErrors() { }
    public static ApiException invalidTransition() { return new ApiException(HttpStatus.CONFLICT, "INVALID_TRANSITION", "Operacja jest niedozwolona w obecnym stanie zgłoszenia.", List.of()); }
    public static ApiException ticketClosed() { return new ApiException(HttpStatus.CONFLICT, "TICKET_CLOSED", "Nie można komentować zamkniętego zgłoszenia.", List.of()); }
    public static ApiException conflict() { return new ApiException(HttpStatus.CONFLICT, "CONFLICT", "Zgłoszenie zmieniło się w międzyczasie. Odśwież dane.", List.of()); }
}
