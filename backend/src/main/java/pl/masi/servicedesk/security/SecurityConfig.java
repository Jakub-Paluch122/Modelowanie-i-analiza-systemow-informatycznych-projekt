package pl.masi.servicedesk.security;
import java.util.List;
import org.springframework.context.annotation.*;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.*;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.core.userdetails.*;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.session.*;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.csrf.*;
import pl.masi.servicedesk.api.ApiErrors;
import pl.masi.servicedesk.data.UserAccountRepository;
@Configuration
public class SecurityConfig {
    @Bean PasswordEncoder passwordEncoder() { return new BCryptPasswordEncoder(12); }
    @Bean HttpSessionSecurityContextRepository contextRepository() { return new HttpSessionSecurityContextRepository(); }
    @Bean HttpSessionCsrfTokenRepository csrfRepository() { return new HttpSessionCsrfTokenRepository(); }
    @Bean UserDetailsService userDetailsService(UserAccountRepository users) {
        return login -> users.findByLogin(login).map(u -> User.withUsername(u.getLogin()).password(u.getPasswordHash()).roles(u.getRole().name()).disabled(!u.getActive()).build())
            .orElseThrow(() -> new UsernameNotFoundException("Niepoprawne dane logowania."));
    }
    @Bean AuthenticationManager authenticationManager(UserDetailsService users, PasswordEncoder encoder) {
        DaoAuthenticationProvider provider = new DaoAuthenticationProvider(users); provider.setPasswordEncoder(encoder);
        return new ProviderManager(provider);
    }
    @Bean SessionAuthenticationStrategy sessionStrategy(HttpSessionCsrfTokenRepository csrf) {
        return new CompositeSessionAuthenticationStrategy(List.of(new ChangeSessionIdAuthenticationStrategy(), new CsrfAuthenticationStrategy(csrf)));
    }
    @Bean SecurityFilterChain securityFilterChain(HttpSecurity http, HttpSessionSecurityContextRepository contexts, HttpSessionCsrfTokenRepository csrf, UserAccountRepository users, ApiErrors errors) throws Exception {
        http.securityContext(c -> c.securityContextRepository(contexts).requireExplicitSave(true));
        http.csrf(c -> c.csrfTokenRepository(csrf).csrfTokenRequestHandler(new CsrfTokenRequestAttributeHandler()));
        http.requestCache(AbstractHttpConfigurer::disable).formLogin(AbstractHttpConfigurer::disable).httpBasic(AbstractHttpConfigurer::disable).logout(AbstractHttpConfigurer::disable);
        http.authorizeHttpRequests(a -> a.requestMatchers(HttpMethod.GET, "/api/v1/auth/csrf", "/actuator/health/**").permitAll()
            .requestMatchers(HttpMethod.POST, "/api/v1/auth/login").permitAll().requestMatchers(HttpMethod.POST, "/api/v1/tickets").hasRole("REPORTER").requestMatchers(HttpMethod.GET, "/api/v1/technicians").hasRole("ADMIN").dispatcherTypeMatchers(jakarta.servlet.DispatcherType.ERROR).permitAll().anyRequest().authenticated());
        http.exceptionHandling(e -> e.authenticationEntryPoint((req, res, ex) -> errors.write(req, res, 401, "UNAUTHENTICATED", "Wymagane poprawne logowanie."))
            .accessDeniedHandler((req, res, ex) -> errors.write(req, res, 403, ex instanceof CsrfException ? "CSRF_ERROR" : "FORBIDDEN", "Brak uprawnień lub niepoprawny token CSRF.")));
        http.addFilterBefore(new CurrentAccountFilter(users, errors), CsrfFilter.class);
        return http.build();
    }
}
