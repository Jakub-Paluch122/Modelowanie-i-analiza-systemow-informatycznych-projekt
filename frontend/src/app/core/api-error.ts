import { HttpErrorResponse } from '@angular/common/http';
import { ApiErrorBody } from './models';

export interface UiError {
  status: number;
  code: string;
  message: string;
  fields: Record<string, string>;
}

const MESSAGES: Record<string, string> = {
  UNAUTHENTICATED: 'Sesja wygasła - zaloguj się ponownie.',
  FORBIDDEN: 'Nie masz uprawnień do tej operacji.',
  CSRF_ERROR: 'Nie udało się potwierdzić operacji. Spróbuj ponownie.',
  NOT_FOUND: 'Zgłoszenie nie istnieje albo nie masz do niego dostępu.',
  CONFLICT: 'Zgłoszenie zmieniło się w międzyczasie. Wyświetlono aktualne dane - sprawdź je i powtórz operację.',
  INVALID_TRANSITION: 'Tej operacji nie można wykonać w obecnym statusie.',
  TICKET_CLOSED: 'Zgłoszenie jest już zamknięte.',
  INTERNAL_ERROR: 'Wystąpił błąd serwera. Spróbuj ponownie później.',
};

export function describeError(error: unknown): UiError {
  if (!(error instanceof HttpErrorResponse)) {
    return { status: -1, code: 'CLIENT_ERROR', message: 'Wystąpił nieoczekiwany błąd aplikacji.', fields: {} };
  }
  if (error.status === 0) {
    return { status: 0, code: 'NETWORK_ERROR', message: 'Brak połączenia z serwerem.', fields: {} };
  }
  const body = (typeof error.error === 'object' ? error.error : null) as Partial<ApiErrorBody> | null;
  const code = body?.code ?? (error.status >= 500 ? 'INTERNAL_ERROR' : 'HTTP_' + error.status);
  const fields: Record<string, string> = {};
  for (const fieldError of body?.fieldErrors ?? []) {
    fields[fieldError.field] = fieldError.message;
  }
  const message = code === 'VALIDATION_ERROR'
    ? body?.message || 'Popraw dane formularza.'
    : MESSAGES[code] ?? MESSAGES['INTERNAL_ERROR'];
  return { status: error.status, code, message, fields };
}
