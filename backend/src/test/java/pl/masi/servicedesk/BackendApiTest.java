package pl.masi.servicedesk;
import java.time.Instant;
import java.sql.Timestamp;
import java.util.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.*;
import org.springframework.http.MediaType;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import static org.assertj.core.api.Assertions.*;
import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
@SpringBootTest
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@ActiveProfiles("test")
class BackendApiTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired PasswordEncoder encoder;
    @Autowired JsonMapper mapper;
    String password;
    record Session(MockHttpSession http, String csrf) { }
    @BeforeEach void fixtures() {
        assertThat(System.getenv("MASI_TEST_DB_RESET")).as("Reset tylko jawnie wybranej bazy testowej").isEqualTo("true");
        assertThat(jdbc.queryForObject("select current_database()", String.class)).isEqualTo("masi_test");
        jdbc.execute("TRUNCATE comment,ticket_history_entry,ticket,category,app_user RESTART IDENTITY CASCADE");
        password = UUID.randomUUID().toString(); String hash = encoder.encode(password);
        for (int id = 1; id <= 6; id++) {
            String login = id < 3 ? "reporter" + id : id < 6 ? "tech" + (id - 2) : "admin1";
            String role = id < 3 ? "REPORTER" : id < 6 ? "TECHNICIAN" : "ADMIN";
            jdbc.update("INSERT INTO app_user(id,login,password_hash,display_name,role,active,created_at) VALUES (?,?,?,?,?,?,?)", id, login, hash, "Fikcyjny " + login, role, id != 5, Timestamp.from(Instant.parse("2026-10-31T09:00:00Z")));
        }
        jdbc.update("INSERT INTO category(id,name,active) VALUES (1,'Sprzęt',true),(2,'Oprogramowanie',true),(3,'Archiwalna',false)");
        ticket(101, 1, null, "NEW", "NORMAL", null, 1);
        ticket(102, 1, 3, "ACCEPTED", "HIGH", null, 1);
        ticket(103, 1, 3, "IN_PROGRESS", "NORMAL", null, 2);
        ticket(104, 1, 3, "CLOSED", "LOW", "RESOLVED", 1);
        ticket(105, 1, 4, "CLOSED", "HIGH", "REJECTED", 1);
        ticket(106, 2, null, "NEW", "HIGH", null, 2);
        ticket(107, 2, null, "CLOSED", "NORMAL", "CANCELLED", 3);
        jdbc.queryForObject("select setval('ticket_id_seq',107,true)", Long.class);
        jdbc.queryForObject("select setval('app_user_id_seq',6,true)", Long.class);
        jdbc.queryForObject("select setval('category_id_seq',3,true)", Long.class);
    }
    private void ticket(int id, int reporter, Integer assignee, String state, String priority, String reason, int category) {
        Instant now = Instant.parse("2026-10-31T10:00:00Z").plusSeconds(id);
        int priorityOffset = priority.equals("NORMAL") ? 0 : 1;
        int version = state.equals("NEW") ? 1 : state.equals("ACCEPTED") || "CANCELLED".equals(reason) ? 2 : "RESOLVED".equals(reason) ? 4 : 3;
        version += priorityOffset;
        jdbc.update("INSERT INTO ticket(id,title,description,category_id,reporter_id,assignee_id,status,priority,close_reason,version,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", id, "Fikcyjne zgłoszenie " + id, "Dane wyłącznie testowe.", category, reporter, assignee, state, priority, reason, version, Timestamp.from(now), Timestamp.from(now.plusSeconds(version - 1)));
        jdbc.update("INSERT INTO ticket_history_entry(ticket_id,actor_id,type,new_status,new_priority,created_at) VALUES (?,?,'CREATED','NEW','NORMAL',?)", id, reporter, Timestamp.from(now));
        if (!priority.equals("NORMAL")) { jdbc.update("INSERT INTO ticket_history_entry(ticket_id,actor_id,type,old_priority,new_priority,created_at) VALUES (?,6,'PRIORITY_CHANGED','NORMAL',?,?)", id, priority, Timestamp.from(now.plusSeconds(1))); }
        if (assignee != null) {
            int actor = "REJECTED".equals(reason) ? 6 : assignee;
            history(id, actor, "NEW", "ACCEPTED", null, now.plusSeconds(priorityOffset + 1));
            jdbc.update("INSERT INTO ticket_history_entry(ticket_id,actor_id,type,new_assignee_id,created_at) VALUES (?,?,'ASSIGNEE_CHANGED',?,?)", id, actor, assignee, Timestamp.from(now.plusSeconds(priorityOffset + 1)));
        }
        if (state.equals("IN_PROGRESS") || "RESOLVED".equals(reason)) { history(id, assignee, "ACCEPTED", "IN_PROGRESS", null, now.plusSeconds(priorityOffset + 2)); }
        if (state.equals("CLOSED")) {
            String old = "CANCELLED".equals(reason) ? "NEW" : "REJECTED".equals(reason) ? "ACCEPTED" : "IN_PROGRESS";
            int actor = "CANCELLED".equals(reason) ? reporter : "REJECTED".equals(reason) ? 6 : assignee;
            history(id, actor, old, "CLOSED", reason, now.plusSeconds(version - 1));
            if ("RESOLVED".equals(reason)) { jdbc.update("INSERT INTO comment(ticket_id,author_id,content,created_at) VALUES (?,?,'Fikcyjne rozwiązanie.',?)", id, assignee, Timestamp.from(now.plusSeconds(version - 1))); }
        }
    }
    private void history(int ticket, int actor, String old, String next, String reason, Instant now) {
        jdbc.update("INSERT INTO ticket_history_entry(ticket_id,actor_id,type,old_status,new_status,close_reason,created_at) VALUES (?,?,'STATUS_CHANGED',?,?,?,?)", ticket, actor, old, next, reason, Timestamp.from(now));
    }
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
    private ResultActions create(Session session, Map<String, Object> body) throws Exception {
        return mvc.perform(post("/api/v1/tickets").session(session.http()).header("X-CSRF-TOKEN", session.csrf()).contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(body)));
    }
    private ResultMatcher ids(Integer... expected) {
        return result -> {
            List<Integer> actual = new ArrayList<>();
            for (JsonNode item : json(result).get("items")) {
                assertThat(item.has("id")).as("Element listy musi zawierać id: %s", result.getResponse().getContentAsString()).isTrue();
                actual.add(item.get("id").asInt());
            }
            assertThat(actual).containsExactly(expected);
        };
    }
    private Map<String, Object> valid() { return new HashMap<>(Map.of("title", "Awaria drukarki", "description", "Papier nie jest pobierany.", "categoryId", 1)); }
    @ParameterizedTest @ValueSource(strings = {"/api/v1/auth/me", "/api/v1/categories", "/api/v1/technicians", "/api/v1/tickets", "/api/v1/tickets/101"})
    void protectedReadsNeedSession(String path) throws Exception {
        mvc.perform(get(path)).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("UNAUTHENTICATED")).andExpect(jsonPath("$.path").value(path)).andExpect(header().string("Cache-Control", "no-store"));
    }
    @Test void authenticationPrecedesCsrfForProtectedWrites() throws Exception {
        for (String path : List.of("/api/v1/tickets", "/api/v1/auth/logout")) { mvc.perform(post(path).contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("UNAUTHENTICATED")); }
    }
    @Test void csrfBootstrapIsPublicAndDoesNotExposeAccount() throws Exception {
        mvc.perform(get("/api/v1/auth/csrf")).andExpect(status().isOk()).andExpect(jsonPath("$.token").isString()).andExpect(jsonPath("$.headerName").value("X-CSRF-TOKEN")).andExpect(jsonPath("$.login").doesNotExist()).andExpect(header().string("Cache-Control", "no-store"));
    }
    @Test void loginRotatesSessionAndCsrfAndReturnsSafeAccount() throws Exception {
        Session initial = anonymous(); String oldId = initial.http().getId();
        mvc.perform(post("/api/v1/auth/login").session(initial.http()).with(request -> { request.setRequestedSessionId(initial.http().getId()); request.setRequestedSessionIdValid(true); return request; }).header("X-CSRF-TOKEN", initial.csrf()).contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(Map.of("login", " REPORTER1 ", "password", password)))).andExpect(status().isOk()).andExpect(jsonPath("$.role").value("REPORTER")).andExpect(content().string(not(containsString("password"))));
        assertThat(initial.http().getId()).isNotEqualTo(oldId);
        mvc.perform(get("/api/v1/auth/me").session(initial.http())).andExpect(status().isOk()).andExpect(jsonPath("$.login").value("reporter1"));
        String next = json(mvc.perform(get("/api/v1/auth/csrf").session(initial.http())).andReturn()).get("token").asString();
        assertThat(next).isNotEqualTo(initial.csrf());
        mvc.perform(post("/api/v1/tickets").session(initial.http()).with(request -> { request.setRequestedSessionId(initial.http().getId()); request.setRequestedSessionIdValid(true); return request; }).header("X-CSRF-TOKEN", initial.csrf()).contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(valid()))).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("CSRF_ERROR"));
    }
    @ParameterizedTest @ValueSource(strings = {"reporter1", "tech3", "unknown"})
    void wrongBlockedAndUnknownCredentialsHaveSameError(String name) throws Exception {
        Session initial = anonymous();
        String supplied = name.equals("reporter1") ? UUID.randomUUID().toString() : password;
        mvc.perform(post("/api/v1/auth/login").session(initial.http()).with(request -> { request.setRequestedSessionId(initial.http().getId()); request.setRequestedSessionIdValid(true); return request; }).header("X-CSRF-TOKEN", initial.csrf()).contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(Map.of("login", name, "password", supplied)))).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("UNAUTHENTICATED")).andExpect(jsonPath("$.message").value("Wymagane poprawne logowanie."));
    }
    @Test void missingCsrfIsRejectedOnLoginAndAuthenticatedCreation() throws Exception {
        mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("CSRF_ERROR"));
        Session session = login("reporter1");
        mvc.perform(post("/api/v1/tickets").session(session.http()).contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(valid()))).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("CSRF_ERROR"));
    }
    @Test void logoutInvalidatesSessionAndCookie() throws Exception {
        Session session = login("reporter1");
        mvc.perform(post("/api/v1/auth/logout").session(session.http()).header("X-CSRF-TOKEN", session.csrf())).andExpect(status().isNoContent()).andExpect(header().string("Set-Cookie", containsString("Max-Age=0")));
        assertThat(session.http().isInvalid()).isTrue();
        mvc.perform(get("/api/v1/auth/me").session(session.http())).andExpect(status().isUnauthorized());
    }
    @ParameterizedTest @ValueSource(strings = {"tech1", "admin1"})
    void onlyReporterCreates(String name) throws Exception { create(login(name), valid()).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN")); }
    @Test void creationUsesServerDefaultsAndPersistsHistory() throws Exception {
        Session session = login("reporter1"); Map<String, Object> input = valid(); input.put("title", "  Awaria drukarki  ");
        MvcResult result = create(session, input).andExpect(status().isCreated()).andExpect(jsonPath("$.title").value("Awaria drukarki")).andExpect(jsonPath("$.reporterId").value(1)).andExpect(jsonPath("$.status").value("NEW")).andExpect(jsonPath("$.priority").value("NORMAL")).andExpect(jsonPath("$.version").value(1)).andExpect(jsonPath("$.assigneeId").isEmpty()).andExpect(jsonPath("$.closeReason").isEmpty()).andReturn();
        int id = json(result).get("id").asInt(); assertThat(result.getResponse().getHeader("Location")).isEqualTo("/api/v1/tickets/" + id);
        assertThat(jdbc.queryForObject("select count(*) from ticket_history_entry where ticket_id=? and type='CREATED' and actor_id=1", Integer.class, id)).isEqualTo(1);
        mvc.perform(get("/api/v1/tickets/" + id).session(session.http())).andExpect(status().isOk()).andExpect(jsonPath("$.createdAt").value(json(result).get("createdAt").asString()));
    }
    @ParameterizedTest @ValueSource(strings = {"reporterId", "status", "priority", "version", "unknown"})
    void rejectsForgedAndUnknownFields(String field) throws Exception {
        Map<String, Object> input = valid(); input.put(field, 1);
        create(login("reporter1"), input).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }
    @Test void rejectsMalformedJsonAndScalarCoercion() throws Exception {
        Session session = login("reporter1");
        mvc.perform(post("/api/v1/tickets").session(session.http()).header("X-CSRF-TOKEN", session.csrf()).contentType(MediaType.APPLICATION_JSON).content("{")).andExpect(status().isBadRequest());
        Map<String, Object> input = valid(); input.put("categoryId", "1"); create(session, input).andExpect(status().isBadRequest());
        input = valid(); input.put("title", 123456); create(session, input).andExpect(status().isBadRequest());
        input = valid(); input.put("title", true); create(session, input).andExpect(status().isBadRequest());
        input = valid(); input.put("categoryId", 1.5); create(session, input).andExpect(status().isBadRequest());
    }
    @Test void rejectsUnsupportedFormatsWithoutWrites() throws Exception {
        Session session = login("reporter1"); int before = jdbc.queryForObject("select count(*) from ticket", Integer.class);
        mvc.perform(post("/api/v1/tickets").session(session.http()).header("X-CSRF-TOKEN", session.csrf()).contentType(MediaType.TEXT_PLAIN).content("title=x")).andExpect(status().isUnsupportedMediaType()).andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON)).andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        mvc.perform(post("/api/v1/tickets").session(session.http()).header("X-CSRF-TOKEN", session.csrf()).contentType(MediaType.APPLICATION_JSON).accept(MediaType.TEXT_PLAIN).content(mapper.writeValueAsString(valid()))).andExpect(status().isNotAcceptable()).andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/v1/categories").session(session.http()).accept(MediaType.TEXT_PLAIN)).andExpect(status().isNotAcceptable()).andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON));
        assertThat(jdbc.queryForObject("select count(*) from ticket", Integer.class)).isEqualTo(before);
    }
    @Test void validatesTextLengthsAndCategoryWithoutWrites() throws Exception {
        Session session = login("reporter1"); int before = jdbc.queryForObject("select count(*) from ticket", Integer.class);
        for (String title : List.of("abcd", " ", "x".repeat(151))) { var input = valid(); input.put("title", title); create(session, input).andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors[0].field").value("title")); }
        for (String description : List.of("", "x".repeat(5001))) { var input = valid(); input.put("description", description); create(session, input).andExpect(status().isBadRequest()); }
        for (Integer category : List.of(0, -1, 3, 999)) { var input = valid(); input.put("categoryId", category); create(session, input).andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors[0].field").value("categoryId")); }
        var missing = valid(); missing.remove("categoryId"); create(session, missing).andExpect(status().isBadRequest());
        assertThat(jdbc.queryForObject("select count(*) from ticket", Integer.class)).isEqualTo(before);
    }
    @Test void countsUnicodeCodePointsAndPreservesDescriptionInterior() throws Exception {
        Session session = login("reporter1"); var input = valid(); input.put("title", "😀".repeat(3)); create(session, input).andExpect(status().isBadRequest());
        input.put("title", "😀".repeat(5)); input.put("description", "  Pierwsza\n  druga.  ");
        create(session, input).andExpect(status().isCreated()).andExpect(jsonPath("$.description").value("Pierwsza\n  druga."));
    }
    @Test void categoryCatalogHidesInactiveButOldTicketKeepsItsName() throws Exception {
        Session session = login("reporter2");
        mvc.perform(get("/api/v1/categories").session(session.http())).andExpect(status().isOk()).andExpect(jsonPath("$.totalItems").value(2)).andExpect(ids(2,1));
        mvc.perform(get("/api/v1/tickets/107").session(session.http())).andExpect(status().isOk()).andExpect(jsonPath("$.categoryName").value("Archiwalna"));
    }
    @Test void technicianCatalogIsAdminOnlyAndExcludesBlockedAccounts() throws Exception {
        Session reporter = login("reporter1"); mvc.perform(get("/api/v1/technicians").session(reporter.http())).andExpect(status().isForbidden());
        Session admin = login("admin1"); mvc.perform(get("/api/v1/technicians").session(admin.http())).andExpect(status().isOk()).andExpect(ids(3,4));
    }
    @Test void reporterSeesOnlyOwnTicketsInNewestOrder() throws Exception {
        Session session = login("reporter1"); mvc.perform(get("/api/v1/tickets").session(session.http())).andExpect(status().isOk()).andExpect(jsonPath("$.totalItems").value(5)).andExpect(ids(105,104,103,102,101));
    }
    @Test void technicianQueueHasPriorityOrderAndKeepsAssignedClosedTickets() throws Exception {
        Session session = login("tech1"); mvc.perform(get("/api/v1/tickets").session(session.http())).andExpect(status().isOk()).andExpect(ids(102,106,101,103,104));
        Session other = login("tech2"); mvc.perform(get("/api/v1/tickets/105").session(other.http())).andExpect(status().isOk());
        mvc.perform(get("/api/v1/tickets/105").session(session.http())).andExpect(status().isNotFound());
    }
    @Test void adminFiltersAllTickets() throws Exception {
        Session session = login("admin1");
        mvc.perform(get("/api/v1/tickets").session(session.http())).andExpect(status().isOk()).andExpect(jsonPath("$.totalItems").value(7));
        mvc.perform(get("/api/v1/tickets?status=NEW&categoryId=2&priority=HIGH").session(session.http())).andExpect(status().isOk()).andExpect(ids(106));
        mvc.perform(get("/api/v1/tickets?assigneeId=3").session(session.http())).andExpect(status().isOk()).andExpect(jsonPath("$.totalItems").value(3));
    }
    @Test void rejectsPrivilegeFiltersAndInvalidQueryParameters() throws Exception {
        Session session = login("reporter1");
        for (String query : List.of("priority=HIGH", "assigneeId=3")) { mvc.perform(get("/api/v1/tickets?" + query).session(session.http())).andExpect(status().isForbidden()); }
        for (String query : List.of("reporterId=2", "size=100", "page=-1", "page=x", "status=INVALID", "status=NEW&status=CLOSED", "categoryId=0")) { mvc.perform(get("/api/v1/tickets?" + query).session(session.http())).andExpect(status().isBadRequest()); }
        mvc.perform(get("/api/v1/tickets?categoryId=999").session(session.http())).andExpect(status().isOk()).andExpect(jsonPath("$.totalPages").value(0));
    }
    @Test void paginationHasTwentyItemsAndHandlesVeryLargePage() throws Exception {
        for (int id = 200; id < 225; id++) { ticket(id, 1, null, "NEW", "NORMAL", null, 1); }
        Session session = login("reporter1");
        mvc.perform(get("/api/v1/tickets").session(session.http())).andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(20)).andExpect(jsonPath("$.totalItems").value(30)).andExpect(jsonPath("$.totalPages").value(2));
        mvc.perform(get("/api/v1/tickets?page=1").session(session.http())).andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(10));
        mvc.perform(get("/api/v1/tickets?page=2147483647").session(session.http())).andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(0)).andExpect(jsonPath("$.totalItems").value(30));
    }
    @Test void invisibleAndMissingTicketHaveSameError() throws Exception {
        Session session = login("reporter2");
        for (int id : List.of(101,999999)) { mvc.perform(get("/api/v1/tickets/" + id).session(session.http())).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("NOT_FOUND")).andExpect(jsonPath("$.message").value("Nie znaleziono zasobu.")).andExpect(jsonPath("$.fieldErrors").isEmpty()); }
    }
    @Test void blockingOrRoleChangeInvalidatesExistingAuthentication() throws Exception {
        Session session = login("tech1"); jdbc.update("update app_user set active=false where id=3");
        mvc.perform(get("/api/v1/tickets").session(session.http())).andExpect(status().isUnauthorized());
        Session other = login("tech2"); jdbc.update("update app_user set role='REPORTER' where id=4");
        mvc.perform(get("/api/v1/tickets").session(other.http())).andExpect(status().isUnauthorized());
    }
    @Test void creationRollsBackWhenHistoryInsertFails() throws Exception {
        Session session = login("reporter1"); int count = jdbc.queryForObject("select count(*) from ticket", Integer.class);
        int historyCount = jdbc.queryForObject("select count(*) from ticket_history_entry", Integer.class);
        jdbc.execute("alter table ticket_history_entry add constraint test_reject_created check(type <> 'CREATED') not valid");
        try { create(session, valid()).andExpect(status().isInternalServerError()).andExpect(jsonPath("$.code").value("INTERNAL_ERROR")).andExpect(jsonPath("$.fieldErrors").isEmpty()); }
        finally { jdbc.execute("alter table ticket_history_entry drop constraint test_reject_created"); }
        assertThat(jdbc.queryForObject("select count(*) from ticket", Integer.class)).isEqualTo(count);
        assertThat(jdbc.queryForObject("select count(*) from ticket_history_entry", Integer.class)).isEqualTo(historyCount);
    }
    @Test void databaseRejectsInvalidStateAndReferencedAccountDeletion() {
        assertThatThrownBy(() -> jdbc.update("update ticket set status='CLOSED' where id=101")).isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("delete from app_user where id=1")).isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    }
    @Test void unsupportedWorkflowIsNotReportedAsImplemented() throws Exception {
        Session session = login("tech1"); mvc.perform(post("/api/v1/tickets/101/accept").session(session.http()).header("X-CSRF-TOKEN", session.csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"version\":1}")).andExpect(status().isNotFound());
    }
}
