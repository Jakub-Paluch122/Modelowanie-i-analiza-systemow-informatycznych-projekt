package pl.masi.servicedesk.security;
import java.io.IOException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;
import pl.masi.servicedesk.api.ApiErrors;
import pl.masi.servicedesk.data.UserAccountRepository;
public class CurrentAccountFilter extends OncePerRequestFilter {
    private final UserAccountRepository users;
    private final ApiErrors errors;
    public CurrentAccountFilter(UserAccountRepository users, ApiErrors errors) { this.users = users; this.errors = errors; }
    @Override protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain) throws ServletException, IOException {
        String path = request.getRequestURI();
        if (!path.startsWith("/api/")) { chain.doFilter(request, response); return; }
        response.setHeader("Cache-Control", "no-store");
        if ((path.equals("/api/v1/auth/csrf") && request.getMethod().equals("GET")) || (path.equals("/api/v1/auth/login") && request.getMethod().equals("POST"))) { chain.doFilter(request, response); return; }
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        boolean valid;
        try {
            valid = auth != null && auth.isAuthenticated() && users.findByLogin(auth.getName())
                .filter(user -> user.getActive() && auth.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_" + user.getRole().name()))).isPresent();
        } catch (org.springframework.dao.DataAccessException error) {
            errors.write(request, response, 500, "INTERNAL_ERROR", "Wystąpił błąd serwera."); return;
        }
        if (!valid) {
            HttpSession session = request.getSession(false); if (session != null) { session.invalidate(); }
            SecurityContextHolder.clearContext();
            errors.write(request, response, 401, "UNAUTHENTICATED", "Wymagane poprawne logowanie."); return;
        }
        chain.doFilter(request, response);
    }
}
