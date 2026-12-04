import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { performAction } from './action-runner';
import { TicketView } from './ticket.models';
import { TicketsService } from './tickets.service';

const flushMicrotasks = () => new Promise((resolve) => setTimeout(resolve));
const ticket = { id: 101, version: 3, status: 'IN_PROGRESS' } as TicketView;

describe('TicketsService', () => {
  let service: TicketsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(TicketsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lista wysyła tylko ustawione filtry i numer strony', () => {
    void service.list({ status: 'NEW', categoryId: null, priority: null, assigneeId: 4 }, 2);
    const req = http.expectOne((r) => r.url === '/api/v1/tickets');
    expect(req.request.params.toString()).toBe('page=2&status=NEW&assigneeId=4');
    req.flush({ items: [], page: 2, pageSize: 20, totalItems: 0, totalPages: 0 });
  });

  it('formularz tworzenia wysyła tylko tytuł, opis i kategorię', () => {
    void service.create({ title: 'Drukarka nie drukuje', description: 'Opis', categoryId: 1 });
    const req = http.expectOne('/api/v1/tickets');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ title: 'Drukarka nie drukuje', description: 'Opis', categoryId: 1 });
    req.flush({});
  });

  it('operacje procesu wysyłają wersję zgłoszenia zgodnie z kontraktem', () => {
    void service.resolve(ticket, 'Wymieniono rolkę podajnika.');
    void service.cancel(ticket, '');
    void service.assign(ticket, 4);
    void service.changePriority(ticket, 'HIGH');
    expect(http.expectOne('/api/v1/tickets/101/resolve').request.body).toEqual({ resolution: 'Wymieniono rolkę podajnika.', version: 3 });
    expect(http.expectOne('/api/v1/tickets/101/cancel').request.body).toEqual({ version: 3 });
    expect(http.expectOne('/api/v1/tickets/101/assign').request.body).toEqual({ assigneeId: 4, version: 3 });
    const priority = http.expectOne('/api/v1/tickets/101/priority');
    expect(priority.request.method).toBe('PATCH');
    expect(priority.request.body).toEqual({ priority: 'HIGH', version: 3 });
    http.match(() => true).forEach((r) => r.flush({}));
  });

  it('zwykły komentarz wysyła tylko treść', () => {
    void service.addComment(101, 'Przyjdę po 13:00.');
    expect(http.expectOne('/api/v1/tickets/101/comments').request.body).toEqual({ content: 'Przyjdę po 13:00.' });
    http.match(() => true).forEach((r) => r.flush({}));
  });

  it('doczytuje wszystkie strony listy serwisantów', async () => {
    const all = service.technicians();
    http.expectOne((r) => r.url === '/api/v1/technicians' && r.params.get('page') === '0')
      .flush({ items: [{ id: 3, displayName: 'T1' }], page: 0, pageSize: 20, totalItems: 2, totalPages: 2 });
    await flushMicrotasks();
    http.expectOne((r) => r.url === '/api/v1/technicians' && r.params.get('page') === '1')
      .flush({ items: [{ id: 4, displayName: 'T2' }], page: 1, pageSize: 20, totalItems: 2, totalPages: 2 });
    expect((await all).map((t) => t.id)).toEqual([3, 4]);
  });

  describe('performAction', () => {
    const failWith = (status: number, code: string) => () => {
      const req = service.accept(ticket);
      http.expectOne('/api/v1/tickets/101/accept').flush({ code, fieldErrors: [] }, { status, statusText: 'x' });
      return req;
    };

    it('po konflikcie 409 odczytuje aktualny stan zgłoszenia', async () => {
      const result = performAction(service, ticket, failWith(409, 'CONFLICT'));
      await flushMicrotasks();
      http.expectOne('/api/v1/tickets/101').flush({ ...ticket, version: 4 });
      const outcome = await result;
      expect(outcome.ok).toBe(false);
      expect(outcome.ticket?.version).toBe(4);
      expect(outcome.message).toContain('zmieniło się w międzyczasie');
    });

    it('404 operacji przy widocznym zgłoszeniu daje komunikat z tabeli błędów i aktualny stan', async () => {
      const result = performAction(service, ticket, failWith(404, 'NOT_FOUND'));
      await flushMicrotasks();
      http.expectOne('/api/v1/tickets/101').flush({ ...ticket, version: 4 });
      const outcome = await result;
      expect(outcome.ticket?.version).toBe(4);
      expect(outcome.message).toBe('Zgłoszenie nie istnieje albo nie masz do niego dostępu.');
    });

    it('gdy zgłoszenie przestało być widoczne, zwraca brak zgłoszenia', async () => {
      const result = performAction(service, ticket, failWith(404, 'NOT_FOUND'));
      await flushMicrotasks();
      http.expectOne('/api/v1/tickets/101').flush({ code: 'NOT_FOUND' }, { status: 404, statusText: 'x' });
      const outcome = await result;
      expect(outcome.ticket).toBeNull();
      expect(outcome.message).toBe('Zgłoszenie nie istnieje albo nie masz do niego dostępu.');
    });

    it('błąd walidacji zostaje przy polu bez ponownego odczytu', async () => {
      const result = performAction(service, ticket, () => {
        const req = service.resolve(ticket, '');
        http.expectOne('/api/v1/tickets/101/resolve').flush(
          { code: 'VALIDATION_ERROR', message: 'Popraw dane formularza.', fieldErrors: [{ field: 'resolution', message: 'Wymagany opis.' }] },
          { status: 400, statusText: 'x' });
        return req;
      });
      expect((await result).fields['resolution']).toBe('Wymagany opis.');
    });
  });
});
