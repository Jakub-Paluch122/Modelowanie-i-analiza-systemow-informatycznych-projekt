package pl.masi.servicedesk.api;
public final class InputText {
    private InputText() { }
    public static String required(String value, String field, int min, int max) {
        String normalized = value == null ? "" : value.strip();
        int length = normalized.codePointCount(0, normalized.length());
        if (normalized.isBlank() || length < min || length > max) { throw ApiException.validation(field, "Wymagana długość: " + min + "-" + max + " znaków."); }
        return normalized;
    }
}
