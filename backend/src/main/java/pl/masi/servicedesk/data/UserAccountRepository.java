package pl.masi.servicedesk.data;
import pl.masi.servicedesk.domain.UserAccount;
import pl.masi.servicedesk.domain.Role;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
public interface UserAccountRepository extends JpaRepository<UserAccount, Integer> {
    Optional<UserAccount> findByLogin(String login);
    long countByRoleAndActiveTrue(Role role);
    Page<UserAccount> findByRoleAndActiveTrue(Role role, Pageable pageable);
}
