import java.net.URI;
import java.net.http.*;
import java.time.Duration;
public final class Healthcheck {
    public static void main(String[] args) throws Exception {
        HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build();
        HttpRequest request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:8082/actuator/health/readiness")).timeout(Duration.ofSeconds(3)).build();
        int status = client.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
        if (status != 200) { System.exit(1); }
    }
}
