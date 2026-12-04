package pl.masi.servicedesk.data;
import pl.masi.servicedesk.domain.Category;
import java.util.Optional;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
public interface CategoryRepository extends JpaRepository<Category, Integer> {
    long countByActiveTrue();
    Page<Category> findByActiveTrue(Pageable pageable);
    @Lock(LockModeType.PESSIMISTIC_READ)
    @Query("select c from Category c where c.id = :id and c.active = true")
    Optional<Category> findActiveForCreation(@Param("id") Integer id);
}
