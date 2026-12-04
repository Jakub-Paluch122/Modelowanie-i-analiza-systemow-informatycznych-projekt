package pl.masi.servicedesk.security;
import pl.masi.servicedesk.api.ApiException;
import pl.masi.servicedesk.data.UserAccountRepository;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
@Service
public class ActorService {
    private final UserAccountRepository users;
    public ActorService(UserAccountRepository users) { this.users = users; }
    public Actor current(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) { throw ApiException.unauthenticated(); }
        return users.findByLogin(authentication.getName()).filter(u -> u.getActive()).map(Actor::from).orElseThrow(ApiException::unauthenticated);
    }
}
