package pl.masi.servicedesk.api;
import java.util.Set;
import org.springframework.util.MultiValueMap;
public final class QueryParameters {
    private QueryParameters() { }
    public static void allowed(MultiValueMap<String, String> query, Set<String> names) {
        for (var entry : query.entrySet()) {
            if (!names.contains(entry.getKey()) || entry.getValue().size() != 1) { throw ApiException.validation(entry.getKey(), "Nieznany lub powtórzony parametr."); }
        }
    }
    public static int page(MultiValueMap<String, String> query) {
        String value = query.getFirst("page"); if (value == null) { return 0; }
        try { int page = Integer.parseInt(value); if (page < 0) { throw new NumberFormatException(); } return page; }
        catch (NumberFormatException error) { throw ApiException.validation("page", "Wymagana nieujemna liczba int32."); }
    }
    public static Integer id(String value, String field) {
        if (value == null) { return null; }
        try { int id = Integer.parseInt(value); if (id < 1) { throw new NumberFormatException(); } return id; }
        catch (NumberFormatException error) { throw ApiException.validation(field, "Wymagana dodatnia liczba int32."); }
    }
    public static <T extends Enum<T>> T enumeration(String value, String field, Class<T> type) {
        if (value == null) { return null; }
        try { return Enum.valueOf(type, value); }
        catch (IllegalArgumentException error) { throw ApiException.validation(field, "Nieznana wartość."); }
    }
}
