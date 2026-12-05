package pl.masi.servicedesk;
import java.sql.Connection;
import java.sql.Statement;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
import javax.sql.DataSource;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.*;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
@SpringBootTest
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@ActiveProfiles("test")
class ProcessApiTest {
    static final int Z1 = 1, Z2 = 2, S1 = 3, S2 = 4, S3 = 5, A = 6;
    static final int NW = 101, PR = 102, WR = 103, ZR = 104, ZA = 105;
    static final Instant BASE = Instant.parse("2026-10-31T10:00:00Z");
    static String password;
    static String hash;
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired PasswordEncoder encoder;
    @Autowired JsonMapper mapper;
    @Autowired DataSource dataSource;
    record Session(MockHttpSession http, String csrf) { }

    @BeforeEach void fixtures() {
        assertThat(System.getenv("MASI_TEST_DB_RESET")).as("Reset tylko jawnie wybranej bazy testowej").isEqualTo("true");
        assertThat(jdbc.queryForObject("select current_database()", String.class)).isEqualTo("masi_test");
        jdbc.execute("TRUNCATE comment,ticket_history_entry,ticket,category,app_user RESTART IDENTITY CASCADE");
        if (hash == null) { password = UUID.randomUUID().toString(); hash = encoder.encode(password); }
        String[] logins = {"reporter1", "reporter2", "tech1", "tech2", "tech3", "admin1"};
        String[] roles = {"REPORTER", "REPORTER", "TECHNICIAN", "TECHNICIAN", "TECHNICIAN", "ADMIN"};
        for (int i = 0; i < logins.length; i++) {
            jdbc.update("INSERT INTO app_user(id,login,password_hash,display_name,role,active,created_at) VALUES (?,?,?,?,?,?,?)", i + 1, logins[i], hash, "Fikcyjny " + logins[i], roles[i], i + 1 != S3, ts(BASE.minusSeconds(3600)));
        }
        jdbc.update("INSERT INTO category(id,name,active) VALUES (1,'Sprzęt',true),(2,'Oprogramowanie',true),(3,'Archiwalna',false)");
        ticket(NW, "NEW", null, null, 1, 1);
        ticket(PR, "ACCEPTED", S1, null, 2, 1);
        ticket(WR, "IN_PROGRESS", S1, null, 3, 1);
        ticket(ZR, "CLOSED", S1, "RESOLVED", 4, 1);
        ticket(ZA, "CLOSED", null, "CANCELLED", 2, 3);
        jdbc.queryForObject("select setval('ticket_id_seq',105,true)", Long.class);
        jdbc.queryForObject("select setval('app_user_id_seq',6,true)", Long.class);
        jdbc.queryForObject("select setval('category_id_seq',3,true)", Long.class);
    }
    private void ticket(int id, String state, Integer assignee, String reason, int version, int category) {
        Instant created = BASE.plusSeconds(id * 60L);
        jdbc.update("INSERT INTO ticket(id,title,description,category_id,reporter_id,assignee_id,status,priority,close_reason,version,created_at,updated_at) VALUES (?,?,?,?,?,?,?,'NORMAL',?,?,?,?)", id, "Fikcyjne zgłoszenie " + id, "Dane wyłącznie testowe.", category, Z1, assignee, state, reason, version, ts(created), ts(created.plusSeconds(version - 1)));
        jdbc.update("INSERT INTO ticket_history_entry(ticket_id,actor_id,type,new_status,new_priority,created_at) VALUES (?,?,'CREATED','NEW','NORMAL',?)", id, Z1, ts(created));
        if (assignee != null) {
            statusEntry(id, assignee, "NEW", "ACCEPTED", null, created.plusSeconds(1));
            jdbc.update("INSERT INTO ticket_history_entry(ticket_id,actor_id,type,new_assignee_id,created_at) VALUES (?,?,'ASSIGNEE_CHANGED',?,?)", id, assignee, assignee, ts(created.plusSeconds(1)));
            if (version >= 3) { statusEntry(id, assignee, "ACCEPTED", "IN_PROGRESS", null, created.plusSeconds(2)); }
        }
        if ("RESOLVED".equals(reason)) {
            statusEntry(id, assignee, "IN_PROGRESS", "CLOSED", "RESOLVED", created.plusSeconds(3));
            jdbc.update("INSERT INTO comment(ticket_id,author_id,content,created_at) VALUES (?,?,'Fikcyjne rozwiązanie.',?)", id, assignee, ts(created.plusSeconds(3)));
        }
        if ("CANCELLED".equals(reason)) { statusEntry(id, Z1, "NEW", "CLOSED", "CANCELLED", created.plusSeconds(1)); }
    }
    private void statusEntry(int ticket, int actor, String old, String next, String reason, Instant at) {
        jdbc.update("INSERT INTO ticket_history_entry(ticket_id,actor_id,type,old_status,new_status,close_reason,created_at) VALUES (?,?,'STATUS_CHANGED',?,?,?,?)", ticket, actor, old, next, reason, ts(at));
    }
    private static Timestamp ts(Instant value) { return Timestamp.from(value); }
    private JsonNode json(MvcResult result) throws Exception { return mapper.readTree(result.getResponse().getContentAsString()); }
    private Session anonymous() throws Exception {
        MvcResult result = mvc.perform(get("/api/v1/auth/csrf")).andExpect(status().isOk()).andReturn();
        return new Session((MockHttpSession) result.getRequest().getSession(false), json(result).get("token").asString());
    }
    private Session login(String name) throws Exception {
        Session initial = anonymous();
        mvc.perform(post("/api/v1/auth/login").session(initial.http()).with(request -> { request.setRequestedSessionId(initial.http().getId()); request.setRequestedSessionIdValid(true); return request; }).header("X-CSRF-TOKEN", initial.csrf()).contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(Map.of("login", name, "password", password)))).andExpect(status().isOk());
        MvcResult csrf = mvc.perform(get("/api/v1/auth/csrf").session(initial.http())).andExpect(status().isOk()).andReturn();
        return new Session(initial.http(), json(csrf).get("token").asString());
    }
    private ResultActions op(Session session, int ticket, String action, String body) throws Exception {
        String path = "/api/v1/tickets/" + ticket + "/" + action;
        MockHttpServletRequestBuilder request = action.equals("priority") ? patch(path) : post(path);
        return mvc.perform(request.session(session.http()).header("X-CSRF-TOKEN", session.csrf()).contentType(MediaType.APPLICATION_JSON).content(body));
    }
    private ResultActions read(Session session, String path) throws Exception { return mvc.perform(get(path).session(session.http())); }
    private String body(Object... pairs) {
        Map<String, Object> map = new LinkedHashMap<>();
        for (int i = 0; i < pairs.length; i += 2) { map.put((String) pairs[i], pairs[i + 1]); }
        return mapper.writeValueAsString(map);
    }
    private List<String> history(int ticket) {
        return jdbc.query("select * from ticket_history_entry where ticket_id=? order by created_at, id", (rs, row) -> {
            String text = switch (rs.getString("type")) {
                case "STATUS_CHANGED" -> "STATUS " + rs.getString("old_status") + ">" + rs.getString("new_status") + (rs.getString("close_reason") == null ? "" : " " + rs.getString("close_reason")) + (rs.getString("reason") == null ? "" : " '" + rs.getString("reason") + "'");
                case "ASSIGNEE_CHANGED" -> "ASSIGNEE " + rs.getObject("old_assignee_id") + ">" + rs.getObject("new_assignee_id");
                case "PRIORITY_CHANGED" -> "PRIORITY " + rs.getString("old_priority") + ">" + rs.getString("new_priority");
                default -> rs.getString("type");
            };
            return text + " by " + rs.getInt("actor_id");
        }, ticket);
    }
    private String last(List<String> values) { return values.get(values.size() - 1); }
    private String snapshot(int ticket) {
        return jdbc.queryForMap("select status, assignee_id, priority, close_reason, version, updated_at from ticket where id=?", ticket) + " " + history(ticket) + " " + jdbc.queryForList("select id, author_id, content from comment where ticket_id=? order by id", ticket);
    }
    private int version(int ticket) { return jdbc.queryForObject("select version from ticket where id=?", Integer.class, ticket); }
    private Connection holdLock(String... statements) throws Exception {
        Connection connection = dataSource.getConnection(); connection.setAutoCommit(false);
        try (Statement statement = connection.createStatement()) { for (String sql : statements) { statement.execute(sql); } }
        return connection;
    }
    private void awaitLockWaiters(int expected) throws Exception {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(15);
        while (jdbc.queryForObject("select count(*) from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'", Integer.class) < expected) {
            if (System.nanoTime() > deadline) { fail("Żądania nie czekają na blokadę wiersza."); }
            Thread.sleep(20);
        }
    }

    @ParameterizedTest(name = "{0}: {1} {3} #{2} -> {5} {6}")
    @CsvSource(delimiter = '|', textBlock = """
        T-02 | reporter1 | 101 | accept   | {"version":1}                            | 403 | FORBIDDEN
        T-03 | admin1    | 101 | accept   | {"version":1}                            | 403 | FORBIDDEN
        T-04 | tech1     | 102 | accept   | {"version":2}                            | 409 | INVALID_TRANSITION
        T-05 | tech2     | 102 | accept   | {"version":2}                            | 404 | NOT_FOUND
        T-06 | tech1     | 104 | accept   | {"version":4}                            | 409 | INVALID_TRANSITION
        T-10 | admin1    | 104 | assign   | {"assigneeId":4,"version":4}             | 409 | INVALID_TRANSITION
        T-15 | tech1     | 102 | assign   | {"assigneeId":4,"version":2}             | 403 | FORBIDDEN
        T-17 | tech1     | 103 | start    | {"version":3}                            | 409 | INVALID_TRANSITION
        T-18 | tech2     | 101 | start    | {"version":1}                            | 403 | FORBIDDEN
        T-19 | admin1    | 102 | start    | {"version":2}                            | 403 | FORBIDDEN
        T-21 | tech1     | 102 | resolve  | {"resolution":"Naprawiono.","version":2} | 409 | INVALID_TRANSITION
        T-24 | tech2     | 101 | resolve  | {"resolution":"Naprawiono.","version":1} | 403 | FORBIDDEN
        T-25 | admin1    | 103 | resolve  | {"resolution":"Naprawiono.","version":3} | 403 | FORBIDDEN
        T-28 | reporter1 | 102 | cancel   | {"version":2}                            | 409 | INVALID_TRANSITION
        T-29 | reporter2 | 101 | cancel   | {"version":1}                            | 404 | NOT_FOUND
        T-30 | admin1    | 101 | cancel   | {"version":1}                            | 403 | FORBIDDEN
        T-33 | admin1    | 103 | reject   | {"reason":"Duplikat.","version":3}       | 409 | INVALID_TRANSITION
        T-35 | tech1     | 102 | reject   | {"reason":"Duplikat.","version":2}       | 403 | FORBIDDEN
        T-38 | tech2     | 101 | priority | {"priority":"HIGH","version":1}          | 403 | FORBIDDEN
        T-39 | reporter1 | 101 | priority | {"priority":"HIGH","version":1}          | 403 | FORBIDDEN
        T-40 | admin1    | 104 | priority | {"priority":"HIGH","version":4}          | 409 | INVALID_TRANSITION
        T-46 | tech2     | 101 | comments | {"content":"Komentarz."}                 | 403 | FORBIDDEN
        T-47 | reporter2 | 101 | comments | {"content":"Komentarz."}                 | 404 | NOT_FOUND
        T-48 | reporter1 | 104 | comments | {"content":"Komentarz."}                 | 409 | TICKET_CLOSED
        """)
    void deniedOperationsChangeNothing(String testId, String login, int ticket, String action, String request, int httpStatus, String code) throws Exception {
        Session session = login(login); String before = snapshot(ticket);
        op(session, ticket, action, request).andExpect(status().is(httpStatus)).andExpect(jsonPath("$.code").value(code)).andExpect(jsonPath("$.status").doesNotExist());
        assertThat(snapshot(ticket)).isEqualTo(before);
    }
    @Test void t68MissingTicketIsNotFound() throws Exception {
        op(login("tech1"), 999, "start", "{\"version\":1}").andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("NOT_FOUND"));
        op(login("admin1"), 999, "assign", "{\"assigneeId\":3,\"version\":1}").andExpect(status().isNotFound());
    }
    @Test void t01AcceptAssignsTechnicianAndRecordsStatusThenAssignee() throws Exception {
        MvcResult result = op(login("tech2"), NW, "accept", "{\"version\":1}").andExpect(status().isOk()).andExpect(jsonPath("$.status").value("ACCEPTED")).andExpect(jsonPath("$.assigneeId").value(S2)).andExpect(jsonPath("$.assigneeName").value("Fikcyjny tech2")).andExpect(jsonPath("$.version").value(2)).andReturn();
        assertThat(history(NW)).containsExactly("CREATED by 1", "STATUS NEW>ACCEPTED by 4", "ASSIGNEE null>4 by 4");
        assertThat(jdbc.queryForObject("select count(distinct created_at) from ticket_history_entry where ticket_id=? and type<>'CREATED'", Integer.class, NW)).isEqualTo(1);
        assertThat(json(result).get("updatedAt").asString()).isNotEqualTo(json(result).get("createdAt").asString());
    }
    @Test void t07AdminAssignsNewTicket() throws Exception {
        op(login("admin1"), NW, "assign", "{\"assigneeId\":3,\"version\":1}").andExpect(status().isOk()).andExpect(jsonPath("$.status").value("ACCEPTED")).andExpect(jsonPath("$.assigneeId").value(S1)).andExpect(jsonPath("$.version").value(2));
        assertThat(history(NW)).containsExactly("CREATED by 1", "STATUS NEW>ACCEPTED by 6", "ASSIGNEE null>3 by 6");
    }
    @Test void t08t09AdminChangesAssigneeWithoutChangingStatus() throws Exception {
        Session admin = login("admin1");
        op(admin, PR, "assign", "{\"assigneeId\":4,\"version\":2}").andExpect(status().isOk()).andExpect(jsonPath("$.status").value("ACCEPTED")).andExpect(jsonPath("$.assigneeId").value(S2)).andExpect(jsonPath("$.version").value(3));
        op(admin, WR, "assign", "{\"assigneeId\":4,\"version\":3}").andExpect(status().isOk()).andExpect(jsonPath("$.status").value("IN_PROGRESS")).andExpect(jsonPath("$.assigneeId").value(S2)).andExpect(jsonPath("$.version").value(4));
        assertThat(last(history(PR))).isEqualTo("ASSIGNEE 3>4 by 6");
        assertThat(last(history(WR))).isEqualTo("ASSIGNEE 3>4 by 6");
        read(login("tech1"), "/api/v1/tickets/102").andExpect(status().isNotFound());
        read(login("tech2"), "/api/v1/tickets/102").andExpect(status().isOk());
    }
    @ParameterizedTest @ValueSource(ints = {Z2, S3, A, 999})
    void t11t13AssignRequiresActiveTechnician(int assignee) throws Exception {
        String before = snapshot(NW);
        op(login("admin1"), NW, "assign", body("assigneeId", assignee, "version", 1)).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_ERROR")).andExpect(jsonPath("$.fieldErrors[0].field").value("assigneeId"));
        assertThat(snapshot(NW)).isEqualTo(before);
    }
    @Test void t14SameAssigneeIsRejectedOnlyAfterVersionCheck() throws Exception {
        Session admin = login("admin1"); String before = snapshot(PR);
        op(admin, PR, "assign", "{\"assigneeId\":3,\"version\":2}").andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors[0].field").value("assigneeId"));
        op(admin, PR, "assign", "{\"assigneeId\":3,\"version\":1}").andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("CONFLICT"));
        assertThat(snapshot(PR)).isEqualTo(before);
    }
    @Test void t16AssignedTechnicianStartsWork() throws Exception {
        op(login("tech1"), PR, "start", "{\"version\":2}").andExpect(status().isOk()).andExpect(jsonPath("$.status").value("IN_PROGRESS")).andExpect(jsonPath("$.version").value(3));
        assertThat(last(history(PR))).isEqualTo("STATUS ACCEPTED>IN_PROGRESS by 3");
    }
    @Test void t20ResolveClosesTicketWithCommentInOneOperation() throws Exception {
        op(login("tech1"), WR, "resolve", body("resolution", "  Wymieniono rolkę podajnika.  ", "version", 3)).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CLOSED")).andExpect(jsonPath("$.closeReason").value("RESOLVED")).andExpect(jsonPath("$.assigneeId").value(S1)).andExpect(jsonPath("$.version").value(4));
        assertThat(last(history(WR))).isEqualTo("STATUS IN_PROGRESS>CLOSED RESOLVED by 3");
        assertThat(jdbc.queryForList("select content from comment where ticket_id=? and author_id=?", String.class, WR, S1)).containsExactly("Wymieniono rolkę podajnika.");
        assertThat(jdbc.queryForObject("select count(*) from comment c join ticket_history_entry h on h.ticket_id=c.ticket_id and h.created_at=c.created_at where c.ticket_id=? and h.new_status='CLOSED'", Integer.class, WR)).isEqualTo(1);
    }
    @ParameterizedTest @ValueSource(strings = {"", "   ", "TOO_LONG", "MISSING"})
    void t22t23ResolutionIsRequired(String text) throws Exception {
        String request = text.equals("MISSING") ? "{\"version\":3}" : body("resolution", text.equals("TOO_LONG") ? "x".repeat(2001) : text, "version", 3);
        String before = snapshot(WR);
        op(login("tech1"), WR, "resolve", request).andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors[0].field").value("resolution"));
        assertThat(snapshot(WR)).isEqualTo(before);
    }
    @Test void t26t27ReporterCancelsNewTicketWithOptionalReason() throws Exception {
        Session reporter = login("reporter1");
        op(reporter, NW, "cancel", "{\"version\":1,\"reason\":\"   \"}").andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors[0].field").value("reason"));
        op(reporter, NW, "cancel", body("version", 1, "reason", "  Już działa.  ")).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CLOSED")).andExpect(jsonPath("$.closeReason").value("CANCELLED")).andExpect(jsonPath("$.version").value(2));
        assertThat(last(history(NW))).isEqualTo("STATUS NEW>CLOSED CANCELLED 'Już działa.' by 1");
        jdbc.update("update ticket set status='NEW', close_reason=null, version=1 where id=?", NW);
        op(reporter, NW, "cancel", "{\"version\":1}").andExpect(status().isOk()).andExpect(jsonPath("$.closeReason").value("CANCELLED"));
        assertThat(last(history(NW))).isEqualTo("STATUS NEW>CLOSED CANCELLED by 1");
    }
    @Test void t31t32AdminRejectsAndAssigneeKeepsAccess() throws Exception {
        Session admin = login("admin1");
        op(admin, NW, "reject", body("reason", "Duplikat zgłoszenia.", "version", 1)).andExpect(status().isOk()).andExpect(jsonPath("$.closeReason").value("REJECTED")).andExpect(jsonPath("$.assigneeId").isEmpty());
        assertThat(last(history(NW))).isEqualTo("STATUS NEW>CLOSED REJECTED 'Duplikat zgłoszenia.' by 6");
        op(admin, PR, "reject", body("reason", "Poza zakresem.", "version", 2)).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CLOSED")).andExpect(jsonPath("$.assigneeId").value(S1)).andExpect(jsonPath("$.version").value(3));
        assertThat(last(history(PR))).isEqualTo("STATUS ACCEPTED>CLOSED REJECTED 'Poza zakresem.' by 6");
        read(login("tech1"), "/api/v1/tickets/102").andExpect(status().isOk()).andExpect(jsonPath("$.closeReason").value("REJECTED"));
    }
    @ParameterizedTest @ValueSource(strings = {"{\"version\":1}", "{\"reason\":\"  \",\"version\":1}"})
    void t34RejectRequiresReason(String request) throws Exception {
        String before = snapshot(NW);
        op(login("admin1"), NW, "reject", request).andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors[0].field").value("reason"));
        assertThat(snapshot(NW)).isEqualTo(before);
    }
    @Test void t36t37PriorityChangeByAssigneeAndAdmin() throws Exception {
        op(login("tech1"), PR, "priority", "{\"priority\":\"HIGH\",\"version\":2}").andExpect(status().isOk()).andExpect(jsonPath("$.priority").value("HIGH")).andExpect(jsonPath("$.status").value("ACCEPTED")).andExpect(jsonPath("$.version").value(3));
        assertThat(last(history(PR))).isEqualTo("PRIORITY NORMAL>HIGH by 3");
        op(login("admin1"), NW, "priority", "{\"priority\":\"LOW\",\"version\":1}").andExpect(status().isOk()).andExpect(jsonPath("$.priority").value("LOW")).andExpect(jsonPath("$.version").value(2));
        assertThat(last(history(NW))).isEqualTo("PRIORITY NORMAL>LOW by 6");
    }
    @ParameterizedTest @ValueSource(strings = {"{\"priority\":\"URGENT\",\"version\":1}", "{\"priority\":\"high\",\"version\":1}", "{\"version\":1}", "{\"priority\":\"NORMAL\",\"version\":1}"})
    void t41t42PriorityMustBeKnownAndDifferent(String request) throws Exception {
        String before = snapshot(NW);
        op(login("admin1"), NW, "priority", request).andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors[0].field").value("priority"));
        assertThat(snapshot(NW)).isEqualTo(before);
    }
    @Test void t42SamePriorityWithStaleVersionIsConflict() throws Exception {
        op(login("admin1"), NW, "priority", "{\"priority\":\"NORMAL\",\"version\":7}").andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("CONFLICT"));
    }
    @ParameterizedTest @ValueSource(strings = {"{}", "{\"version\":0}", "{\"version\":\"2\"}", "{\"version\":2.5}", "{\"version\":2,\"assigneeId\":3}", "{"})
    void versionMustBeValidPositiveInteger(String request) throws Exception {
        String before = snapshot(PR);
        op(login("tech1"), PR, "start", request).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        assertThat(snapshot(PR)).isEqualTo(before);
    }
    @Test void t62StaleVersionIsConflictWithoutTicketData() throws Exception {
        op(login("admin1"), PR, "priority", "{\"priority\":\"HIGH\",\"version\":2}").andExpect(status().isOk()).andExpect(jsonPath("$.version").value(3));
        op(login("tech1"), PR, "start", "{\"version\":2}").andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("CONFLICT")).andExpect(jsonPath("$.status").doesNotExist()).andExpect(jsonPath("$.assigneeId").doesNotExist());
        assertThat(jdbc.queryForObject("select status from ticket where id=?", String.class, PR)).isEqualTo("ACCEPTED");
    }
    @Test void t43t45CommentsDoNotChangeTicketVersion() throws Exception {
        String ticketBefore = jdbc.queryForMap("select status, version, updated_at from ticket where id=?", NW).toString();
        op(login("reporter1"), NW, "comments", "{\"content\":\"Nadal nie działa.\"}").andExpect(status().isCreated()).andExpect(header().string("Location", "/api/v1/tickets/101/comments")).andExpect(jsonPath("$.id").isNumber()).andExpect(jsonPath("$.ticketId").value(NW)).andExpect(jsonPath("$.authorId").value(Z1)).andExpect(jsonPath("$.authorName").value("Fikcyjny reporter1")).andExpect(jsonPath("$.content").value("Nadal nie działa.")).andExpect(jsonPath("$.createdAt").isString());
        assertThat(jdbc.queryForMap("select status, version, updated_at from ticket where id=?", NW).toString()).isEqualTo(ticketBefore);
        assertThat(history(NW)).containsExactly("CREATED by 1");
        op(login("tech1"), WR, "comments", "{\"content\":\"Sprawdzam drukarkę.\"}").andExpect(status().isCreated()).andExpect(jsonPath("$.authorId").value(S1));
        op(login("admin1"), PR, "comments", "{\"content\":\"Proszę o pilną obsługę.\"}").andExpect(status().isCreated()).andExpect(jsonPath("$.authorId").value(A));
        assertThat(version(WR)).isEqualTo(3); assertThat(version(PR)).isEqualTo(2);
    }
    @Test void t49t52CommentTextIsValidatedAndTrimmed() throws Exception {
        Session reporter = login("reporter1");
        for (String request : List.of(body("content", ""), body("content", "   "), body("content", "x".repeat(2001)), "{}")) {
            op(reporter, NW, "comments", request).andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors[0].field").value("content"));
        }
        op(reporter, NW, "comments", "{\"content\":\"x\",\"author\":2}").andExpect(status().isBadRequest());
        assertThat(jdbc.queryForObject("select count(*) from comment where ticket_id=?", Integer.class, NW)).isZero();
        op(reporter, NW, "comments", body("content", "x".repeat(2000))).andExpect(status().isCreated());
        op(reporter, NW, "comments", body("content", "  Treść ze spacjami.  ")).andExpect(status().isCreated()).andExpect(jsonPath("$.content").value("Treść ze spacjami."));
    }
    @Test void t53CommentIgnoresStaleVersion() throws Exception {
        op(login("reporter1"), PR, "comments", "{\"content\":\"Stara wersja.\",\"version\":1}").andExpect(status().isCreated());
        assertThat(version(PR)).isEqualTo(2);
    }
    @Test void t54t60NoEditOrDeleteOfCommentsAndHistory() throws Exception {
        Session admin = login("admin1"); String before = snapshot(ZR);
        for (MockHttpServletRequestBuilder request : List.of(put("/api/v1/tickets/104/comments"), patch("/api/v1/tickets/104/comments"), delete("/api/v1/tickets/104/comments"), delete("/api/v1/tickets/104/comments/1"), put("/api/v1/tickets/104/history"), patch("/api/v1/tickets/104/history"), delete("/api/v1/tickets/104/history"))) {
            int code = mvc.perform(request.session(admin.http()).header("X-CSRF-TOKEN", admin.csrf()).contentType(MediaType.APPLICATION_JSON).content("{}")).andReturn().getResponse().getStatus();
            assertThat(code).isIn(404, 405);
        }
        assertThat(snapshot(ZR)).isEqualTo(before);
    }
    @Test void t55t56FullFlowIsReadInSameOrderByEveryone() throws Exception {
        Session tech = login("tech1"), reporter = login("reporter1"), admin = login("admin1");
        op(tech, NW, "accept", "{\"version\":1}").andExpect(status().isOk());
        op(tech, NW, "start", "{\"version\":2}").andExpect(status().isOk());
        op(reporter, NW, "comments", "{\"content\":\"Pierwszy komentarz.\"}").andExpect(status().isCreated());
        op(tech, NW, "comments", "{\"content\":\"Drugi komentarz.\"}").andExpect(status().isCreated());
        op(tech, NW, "resolve", "{\"resolution\":\"Wymieniono rolkę.\",\"version\":3}").andExpect(status().isOk()).andExpect(jsonPath("$.version").value(4));
        String comments = read(reporter, "/api/v1/tickets/101/comments").andExpect(status().isOk()).andExpect(jsonPath("$.totalItems").value(3)).andReturn().getResponse().getContentAsString();
        assertThat(mapper.readTree(comments).get("items").valueStream().map(item -> item.get("content").asString()).toList()).containsExactly("Pierwszy komentarz.", "Drugi komentarz.", "Wymieniono rolkę.");
        String history = read(reporter, "/api/v1/tickets/101/history").andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        JsonNode items = mapper.readTree(history).get("items");
        assertThat(items.valueStream().map(item -> item.get("type").asString()).toList()).containsExactly("CREATED", "STATUS_CHANGED", "ASSIGNEE_CHANGED", "STATUS_CHANGED", "STATUS_CHANGED");
        assertThat(items.get(2).get("newAssigneeId").asInt()).isEqualTo(S1);
        assertThat(items.get(2).get("newAssigneeName").asString()).isEqualTo("Fikcyjny tech1");
        assertThat(items.get(2).get("oldAssigneeName").isNull()).isTrue();
        assertThat(items.get(0).has("reason") && items.get(0).get("reason").isNull()).isTrue();
        assertThat(items.get(4).get("closeReason").asString()).isEqualTo("RESOLVED");
        assertThat(items.get(4).get("actorName").asString()).isEqualTo("Fikcyjny tech1");
        for (Session other : List.of(tech, admin)) {
            assertThat(read(other, "/api/v1/tickets/101/comments").andReturn().getResponse().getContentAsString()).isEqualTo(comments);
            assertThat(read(other, "/api/v1/tickets/101/history").andReturn().getResponse().getContentAsString()).isEqualTo(history);
        }
    }
    @Test void t57t59ReadAccessFollowsTicketVisibility() throws Exception {
        Session other = login("tech2");
        read(other, "/api/v1/tickets/101/history").andExpect(status().isOk()).andExpect(jsonPath("$.totalItems").value(1));
        read(other, "/api/v1/tickets/101/comments").andExpect(status().isOk()).andExpect(jsonPath("$.totalItems").value(0)).andExpect(jsonPath("$.totalPages").value(0));
        for (String path : List.of("/api/v1/tickets/102/history", "/api/v1/tickets/102/comments")) { read(other, path).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("NOT_FOUND")); }
        Session stranger = login("reporter2");
        for (String path : List.of("/api/v1/tickets/101/history", "/api/v1/tickets/101/comments")) { read(stranger, path).andExpect(status().isNotFound()); }
    }
    @Test void commentPagesHaveTwentyItemsFromOldest() throws Exception {
        for (int i = 0; i < 25; i++) { jdbc.update("INSERT INTO comment(ticket_id,author_id,content,created_at) VALUES (?,?,?,?)", NW, Z1, "Komentarz " + i, ts(BASE.plusSeconds(10_000 + i))); }
        Session reporter = login("reporter1");
        read(reporter, "/api/v1/tickets/101/comments").andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(20)).andExpect(jsonPath("$.items[0].content").value("Komentarz 0")).andExpect(jsonPath("$.pageSize").value(20)).andExpect(jsonPath("$.totalItems").value(25)).andExpect(jsonPath("$.totalPages").value(2));
        read(reporter, "/api/v1/tickets/101/comments?page=1").andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(5)).andExpect(jsonPath("$.items[0].content").value("Komentarz 20"));
        read(reporter, "/api/v1/tickets/101/comments?page=2147483647").andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(0));
        for (String query : List.of("size=50", "page=-1", "page=1&page=2")) { read(reporter, "/api/v1/tickets/101/comments?" + query).andExpect(status().isBadRequest()); read(reporter, "/api/v1/tickets/101/history?" + query).andExpect(status().isBadRequest()); }
    }
    @Test void t63HistoryFailureRollsBackStatusChange() throws Exception {
        Session tech = login("tech1"); String before = snapshot(PR);
        jdbc.execute("alter table ticket_history_entry add constraint test_reject_status check(type <> 'STATUS_CHANGED') not valid");
        try { op(tech, PR, "start", "{\"version\":2}").andExpect(status().isInternalServerError()).andExpect(jsonPath("$.code").value("INTERNAL_ERROR")); }
        finally { jdbc.execute("alter table ticket_history_entry drop constraint test_reject_status"); }
        assertThat(snapshot(PR)).isEqualTo(before);
    }
    @Test void t64CommentFailureRollsBackResolution() throws Exception {
        Session tech = login("tech1"); String before = snapshot(WR);
        jdbc.execute("alter table comment add constraint test_reject_comment check(char_length(content) < 0) not valid");
        try { op(tech, WR, "resolve", "{\"resolution\":\"Naprawiono.\",\"version\":3}").andExpect(status().isInternalServerError()); }
        finally { jdbc.execute("alter table comment drop constraint test_reject_comment"); }
        assertThat(snapshot(WR)).isEqualTo(before);
    }
    @Test void t61ConcurrentAcceptStoresExactlyOneAssignment() throws Exception {
        Session one = login("tech1"), two = login("tech2");
        ExecutorService pool = Executors.newFixedThreadPool(2); List<MvcResult> results = new ArrayList<>();
        try (Connection holder = holdLock("select id from ticket where id = 101 for update")) {
            Future<MvcResult> first = pool.submit(() -> op(one, NW, "accept", "{\"version\":1}").andReturn());
            Future<MvcResult> second = pool.submit(() -> op(two, NW, "accept", "{\"version\":1}").andReturn());
            awaitLockWaiters(2); holder.commit();
            results.add(first.get(30, TimeUnit.SECONDS)); results.add(second.get(30, TimeUnit.SECONDS));
        } finally { pool.shutdownNow(); }
        assertThat(results.stream().map(r -> r.getResponse().getStatus()).sorted().toList()).containsExactly(200, 409);
        MvcResult won = results.stream().filter(r -> r.getResponse().getStatus() == 200).findFirst().orElseThrow();
        MvcResult lost = results.stream().filter(r -> r.getResponse().getStatus() == 409).findFirst().orElseThrow();
        assertThat(json(lost).get("code").asString()).isEqualTo("CONFLICT");
        assertThat(json(lost).has("assigneeId")).isFalse();
        int winner = json(won).get("assigneeId").asInt();
        assertThat(jdbc.queryForObject("select assignee_id from ticket where id=?", Integer.class, NW)).isEqualTo(winner);
        assertThat(jdbc.queryForObject("select count(*) from ticket_history_entry where ticket_id=? and type='ASSIGNEE_CHANGED'", Integer.class, NW)).isEqualTo(1);
        op(winner == S1 ? two : one, NW, "accept", "{\"version\":2}").andExpect(status().isNotFound());
    }
    @Test void t71CommentAndResolveRaceNeverLeavesCommentAfterClosing() throws Exception {
        Session tech = login("tech1"), reporter = login("reporter1");
        ExecutorService pool = Executors.newFixedThreadPool(2); MvcResult closed; MvcResult commented;
        try (Connection holder = holdLock("select id from ticket where id = 103 for update")) {
            Future<MvcResult> close = pool.submit(() -> op(tech, WR, "resolve", "{\"resolution\":\"Naprawiono.\",\"version\":3}").andReturn());
            Future<MvcResult> comment = pool.submit(() -> op(reporter, WR, "comments", "{\"content\":\"Równoczesny komentarz.\"}").andReturn());
            awaitLockWaiters(2); holder.commit();
            closed = close.get(30, TimeUnit.SECONDS); commented = comment.get(30, TimeUnit.SECONDS);
        } finally { pool.shutdownNow(); }
        assertThat(closed.getResponse().getStatus()).isEqualTo(200);
        List<String> contents = jdbc.queryForList("select content from comment where ticket_id=? order by id", String.class, WR);
        if (commented.getResponse().getStatus() == 201) { assertThat(contents).containsExactly("Równoczesny komentarz.", "Naprawiono."); }
        else {
            assertThat(commented.getResponse().getStatus()).isEqualTo(409);
            assertThat(json(commented).get("code").asString()).isEqualTo("TICKET_CLOSED");
            assertThat(contents).containsExactly("Naprawiono.");
        }
        assertThat(version(WR)).isEqualTo(4);
    }
    @Test void assignmentRechecksTechnicianAfterConcurrentRoleChange() throws Exception {
        Session admin = login("admin1"); String before = snapshot(NW);
        ExecutorService pool = Executors.newSingleThreadExecutor(); MvcResult result;
        try (Connection holder = holdLock("select id from app_user where id = 4 for update", "update app_user set role = 'REPORTER', version = version + 1 where id = 4")) {
            Future<MvcResult> assign = pool.submit(() -> op(admin, NW, "assign", "{\"assigneeId\":4,\"version\":1}").andReturn());
            awaitLockWaiters(1); holder.commit();
            result = assign.get(30, TimeUnit.SECONDS);
        } finally { pool.shutdownNow(); }
        assertThat(result.getResponse().getStatus()).isEqualTo(400);
        assertThat(json(result).get("fieldErrors").get(0).get("field").asString()).isEqualTo("assigneeId");
        assertThat(snapshot(NW)).isEqualTo(before);
    }
    @Test void t69StatisticsCountAllTicketsWithZeros() throws Exception {
        Session admin = login("admin1");
        read(admin, "/api/v1/statistics").andExpect(status().isOk())
            .andExpect(jsonPath("$.byStatus.NEW").value(1)).andExpect(jsonPath("$.byStatus.ACCEPTED").value(1)).andExpect(jsonPath("$.byStatus.IN_PROGRESS").value(1)).andExpect(jsonPath("$.byStatus.CLOSED").value(2))
            .andExpect(jsonPath("$.closedByReason.RESOLVED").value(1)).andExpect(jsonPath("$.closedByReason.CANCELLED").value(1)).andExpect(jsonPath("$.closedByReason.REJECTED").value(0))
            .andExpect(jsonPath("$.byCategory.length()").value(3))
            .andExpect(jsonPath("$.byCategory[0].categoryId").value(3)).andExpect(jsonPath("$.byCategory[0].categoryName").value("Archiwalna")).andExpect(jsonPath("$.byCategory[0].count").value(1))
            .andExpect(jsonPath("$.byCategory[1].categoryName").value("Oprogramowanie")).andExpect(jsonPath("$.byCategory[1].count").value(0))
            .andExpect(jsonPath("$.byCategory[2].categoryName").value("Sprzęt")).andExpect(jsonPath("$.byCategory[2].count").value(4))
            .andExpect(jsonPath("$.generatedAt").isString());
        op(admin, NW, "reject", "{\"reason\":\"Duplikat.\",\"version\":1}").andExpect(status().isOk());
        read(admin, "/api/v1/statistics").andExpect(jsonPath("$.byStatus.NEW").value(0)).andExpect(jsonPath("$.byStatus.CLOSED").value(3)).andExpect(jsonPath("$.closedByReason.REJECTED").value(1));
        read(admin, "/api/v1/statistics?status=NEW").andExpect(status().isBadRequest());
    }
    @ParameterizedTest @ValueSource(strings = {"reporter1", "tech1"})
    void t70StatisticsAreAdminOnly(String login) throws Exception {
        read(login(login), "/api/v1/statistics").andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }
    @Test void t66EveryOperationNeedsSession() throws Exception {
        String before = snapshot(NW);
        for (String action : List.of("accept", "assign", "start", "resolve", "cancel", "reject", "comments")) {
            mvc.perform(post("/api/v1/tickets/101/" + action).contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
        }
        mvc.perform(patch("/api/v1/tickets/101/priority").contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isUnauthorized());
        for (String path : List.of("/api/v1/tickets/101/comments", "/api/v1/tickets/101/history", "/api/v1/statistics")) { mvc.perform(get(path)).andExpect(status().isUnauthorized()); }
        assertThat(snapshot(NW)).isEqualTo(before);
    }
    @Test void t67OtherReporterGetsNotFoundForEveryOperation() throws Exception {
        Session stranger = login("reporter2"); String before = snapshot(NW);
        Map<String, String> requests = new LinkedHashMap<>();
        requests.put("accept", "{\"version\":1}"); requests.put("assign", "{\"assigneeId\":3,\"version\":1}"); requests.put("start", "{\"version\":1}");
        requests.put("resolve", "{\"resolution\":\"x\",\"version\":1}"); requests.put("cancel", "{\"version\":1}"); requests.put("reject", "{\"reason\":\"x\",\"version\":1}");
        requests.put("priority", "{\"priority\":\"HIGH\",\"version\":1}"); requests.put("comments", "{\"content\":\"x\"}");
        for (var entry : requests.entrySet()) { op(stranger, NW, entry.getKey(), entry.getValue()).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("NOT_FOUND")); }
        assertThat(snapshot(NW)).isEqualTo(before);
    }
    @Test void processWritesNeedCsrfToken() throws Exception {
        Session session = login("tech2"); String before = snapshot(NW);
        mvc.perform(post("/api/v1/tickets/101/accept").session(session.http()).contentType(MediaType.APPLICATION_JSON).content("{\"version\":1}")).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("CSRF_ERROR"));
        assertThat(snapshot(NW)).isEqualTo(before);
    }
}
