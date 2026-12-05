package pl.masi.servicedesk.data;
import java.util.List;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import pl.masi.servicedesk.domain.Ticket;
public interface StatisticsRepository extends Repository<Ticket, Integer> {
    @Query("select t.status, count(t) from Ticket t group by t.status")
    List<Object[]> countByStatus();
    @Query("select t.closeReason, count(t) from Ticket t where t.closeReason is not null group by t.closeReason")
    List<Object[]> countClosedByReason();
    @Query("select c.id, c.name, count(t.id) from Category c left join Ticket t on t.category = c group by c.id, c.name order by c.name, c.id")
    List<Object[]> countByCategory();
}
