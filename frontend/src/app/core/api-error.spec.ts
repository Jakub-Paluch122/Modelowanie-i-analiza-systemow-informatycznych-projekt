import { HttpErrorResponse } from '@angular/common/http';
import { describeError } from './api-error';

const response = (status: number, error: unknown) => new HttpErrorResponse({ status, error });

describe('describeError', () => {
  it('przenosi błędy pól z walidacji do formularza', () => {
    const ui = describeError(response(400, {
      code: 'VALIDATION_ERROR', message: 'Popraw dane formularza.',
      fieldErrors: [{ field: 'title', message: 'Tytuł musi mieć od 5 do 150 znaków.' }],
    }));
    expect(ui.message).toBe('Popraw dane formularza.');
    expect(ui.fields['title']).toBe('Tytuł musi mieć od 5 do 150 znaków.');
  });

  it('dla 404 nie ujawnia, czy zgłoszenie istnieje', () => {
    expect(describeError(response(404, { code: 'NOT_FOUND' })).message)
      .toBe('Zgłoszenie nie istnieje albo nie masz do niego dostępu.');
  });

  it('rozróżnia konflikt wersji i niedozwolone przejście', () => {
    expect(describeError(response(409, { code: 'CONFLICT' })).message).toContain('zmieniło się w międzyczasie');
    expect(describeError(response(409, { code: 'INVALID_TRANSITION' })).message).toContain('obecnym statusie');
  });

  it('brak odpowiedzi serwera i błąd 500 nie pokazują szczegółów technicznych', () => {
    expect(describeError(response(0, null)).message).toBe('Brak połączenia z serwerem.');
    expect(describeError(response(502, '<html>Bad gateway</html>')).message).toBe('Wystąpił błąd serwera. Spróbuj ponownie później.');
  });
});
