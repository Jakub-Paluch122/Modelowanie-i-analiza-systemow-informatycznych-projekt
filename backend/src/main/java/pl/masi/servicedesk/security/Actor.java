package pl.masi.servicedesk.security;
import pl.masi.servicedesk.domain.Role;
import pl.masi.servicedesk.domain.UserAccount;
public record Actor(Integer id, String login, String displayName, Role role) {
    public static Actor from(UserAccount user) { return new Actor(user.getId(), user.getLogin(), user.getDisplayName(), user.getRole()); }
}
