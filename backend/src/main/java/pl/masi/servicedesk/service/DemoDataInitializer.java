package pl.masi.servicedesk.service;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.temporal.ChronoUnit;
import java.util.*;
import org.springframework.boot.*;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import pl.masi.servicedesk.api.ApiModels.CreateTicketRequest;
import pl.masi.servicedesk.data.*;
import pl.masi.servicedesk.domain.*;
import pl.masi.servicedesk.security.Actor;
@Component @Profile("demo")
public class DemoDataInitializer implements ApplicationRunner {
    private final UserAccountRepository users;
    private final CategoryRepository categories;
    private final TicketService tickets;
    private final PasswordEncoder encoder;
    private final Environment environment;
    private final Clock clock;
    public DemoDataInitializer(UserAccountRepository users, CategoryRepository categories, TicketService tickets, PasswordEncoder encoder, Environment environment, Clock clock) {
        this.users = users; this.categories = categories; this.tickets = tickets; this.encoder = encoder; this.environment = environment; this.clock = clock;
    }
    @Override @Transactional public void run(ApplicationArguments arguments) {
        if (users.count() > 0) { return; }
        String password = environment.getProperty("MASI_DEMO_PASSWORD", "");
        int length = password.codePointCount(0, password.length());
        if (password.isBlank() || length < 12 || length > 64 || password.getBytes(StandardCharsets.UTF_8).length > 72) { throw new IllegalStateException("Ustaw lokalne MASI_DEMO_PASSWORD: 12-64 znaki, do 72 bajtów UTF-8."); }
        var now = clock.instant().truncatedTo(ChronoUnit.MICROS);
        Map<String, UserAccount> accounts = new HashMap<>();
        for (String login : List.of("reporter1", "reporter2", "tech1", "tech2", "tech3", "admin1")) {
            Role role = login.startsWith("reporter") ? Role.REPORTER : login.startsWith("tech") ? Role.TECHNICIAN : Role.ADMIN;
            UserAccount user = users.save(new UserAccount(login, encoder.encode(password), "Konto demonstracyjne " + login, role, !login.equals("tech3"), now));
            accounts.put(login, user);
        }
        Category hardware = categories.save(new Category("Sprzęt", true));
        Category software = categories.save(new Category("Oprogramowanie", true));
        tickets.create(Actor.from(accounts.get("reporter1")), new CreateTicketRequest("Fikcyjna awaria drukarki", "Przykładowe zgłoszenie do demonstracji.", hardware.getId()));
        tickets.create(Actor.from(accounts.get("reporter2")), new CreateTicketRequest("Fikcyjny błąd programu", "Drugie przykładowe zgłoszenie do demonstracji.", software.getId()));
    }
}
