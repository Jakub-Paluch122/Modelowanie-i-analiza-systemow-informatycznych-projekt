package pl.masi.servicedesk;
import java.time.Clock;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
@SpringBootApplication
public class ServiceDeskApplication {
    public static void main(String[] args) { SpringApplication.run(ServiceDeskApplication.class, args); }
    @Bean Clock clock() { return Clock.systemUTC(); }
}
