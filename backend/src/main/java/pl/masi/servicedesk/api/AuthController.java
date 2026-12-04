package pl.masi.servicedesk.api;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.List;
import jakarta.servlet.http.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.security.authentication.*;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.session.SessionAuthenticationStrategy;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.csrf.*;
import org.springframework.web.bind.annotation.*;
import pl.masi.servicedesk.api.ApiModels.*;
import pl.masi.servicedesk.security.ActorService;
@RestController @RequestMapping(value = "/api/v1/auth", produces = "application/json")
public class AuthController {
    private final AuthenticationManager manager;
    private final SessionAuthenticationStrategy sessions;
    private final HttpSessionSecurityContextRepository contexts;
    private final HttpSessionCsrfTokenRepository csrf;
    private final ActorService actors;
    private final boolean secure;
    public AuthController(AuthenticationManager manager, SessionAuthenticationStrategy sessions, HttpSessionSecurityContextRepository contexts, HttpSessionCsrfTokenRepository csrf, ActorService actors, @Value("${server.servlet.session.cookie.secure}") boolean secure) {
        this.manager = manager; this.sessions = sessions; this.contexts = contexts; this.csrf = csrf; this.actors = actors; this.secure = secure;
    }
    @GetMapping("/csrf") CsrfView csrf(CsrfToken token) { return new CsrfView(token.getToken(), token.getHeaderName()); }
    @PostMapping("/login") SessionUser login(@RequestBody LoginRequest input, HttpServletRequest request, HttpServletResponse response) {
        String login = InputText.required(input.login(), "login", 3, 50).toLowerCase(Locale.ROOT);
        String password = input.password();
        if (password == null || password.isEmpty() || password.codePointCount(0, password.length()) > 64) { throw ApiException.validation("password", "Hasło musi mieć 1-64 znaki."); }
        if (password.getBytes(StandardCharsets.UTF_8).length > 72) { throw ApiException.unauthenticated(); }
        Authentication auth;
        try { auth = manager.authenticate(UsernamePasswordAuthenticationToken.unauthenticated(login, password)); }
        catch (AuthenticationServiceException error) { throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR", "Wystąpił błąd serwera.", List.of()); }
        sessions.onAuthentication(auth, request, response);
        var context = SecurityContextHolder.createEmptyContext(); context.setAuthentication(auth); SecurityContextHolder.setContext(context);
        contexts.saveContext(context, request, response);
        return SessionUser.from(actors.current(auth));
    }
    @GetMapping("/me") SessionUser me(Authentication authentication) { return SessionUser.from(actors.current(authentication)); }
    @PostMapping("/logout") ResponseEntity<Void> logout(HttpServletRequest request, HttpServletResponse response) {
        HttpSession session = request.getSession(false); if (session != null) { session.invalidate(); }
        SecurityContextHolder.clearContext(); contexts.saveContext(SecurityContextHolder.createEmptyContext(), request, response); csrf.saveToken(null, request, response);
        ResponseCookie cookie = ResponseCookie.from("JSESSIONID", "").httpOnly(true).secure(secure).sameSite("Lax").path("/").maxAge(0).build();
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, cookie.toString()).build();
    }
}
