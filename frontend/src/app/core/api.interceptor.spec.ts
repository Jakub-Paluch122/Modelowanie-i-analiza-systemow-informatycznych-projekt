import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { apiInterceptor } from './api.interceptor';
import { AuthService } from './auth.service';

const flushMicrotasks = () => new Promise((resolve) => setTimeout(resolve));

describe('apiInterceptor', () => {
  let client: HttpClient;
  let http: HttpTestingController;
  let auth: AuthService;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(withInterceptors([apiInterceptor])), provideHttpClientTesting()],
    });
    client = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    const ready = auth.refreshCsrf();
    http.expectOne('/api/v1/auth/csrf').flush({ token: 'abc', headerName: 'X-CSRF-TOKEN' });
    await ready;
  });

  afterEach(() => http.verify());

  it('dodaje token CSRF do POST, ale nie do GET', () => {
    client.get('/api/v1/tickets').subscribe();
    client.post('/api/v1/tickets', {}).subscribe();
    expect(http.expectOne((r) => r.method === 'GET').request.headers.has('X-CSRF-TOKEN')).toBe(false);
    expect(http.expectOne((r) => r.method === 'POST').request.headers.get('X-CSRF-TOKEN')).toBe('abc');
    http.match(() => true).forEach((r) => r.flush({}));
  });

  it('po błędzie CSRF pobiera nowy token i ponawia żądanie tylko raz', async () => {
    const result = firstValueFrom(client.post('/api/v1/tickets', { title: 'x' }));
    http.expectOne((r) => r.method === 'POST').flush({ code: 'CSRF_ERROR' }, { status: 403, statusText: 'Forbidden' });
    await flushMicrotasks();
    http.expectOne('/api/v1/auth/csrf').flush({ token: 'nowy', headerName: 'X-CSRF-TOKEN' });
    await flushMicrotasks();
    const retry = http.expectOne((r) => r.method === 'POST');
    expect(retry.request.headers.get('X-CSRF-TOKEN')).toBe('nowy');
    retry.flush({ id: 7 });
    await expect(result).resolves.toEqual({ id: 7 });
  });

  it('przy 401 zalogowanego użytkownika kończy sesję i wraca do logowania', async () => {
    auth.user.set({ id: 1, login: 'reporter1', displayName: 'R', role: 'REPORTER' });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const result = firstValueFrom(client.get('/api/v1/tickets'));
    http.expectOne('/api/v1/tickets').flush({ code: 'UNAUTHENTICATED' }, { status: 401, statusText: 'Unauthorized' });
    await expect(result).rejects.toBeTruthy();
    expect(auth.loggedIn()).toBe(false);
    expect(auth.sessionExpired()).toBe(true);
    expect(navigate).toHaveBeenCalledWith(['/logowanie'], expect.anything());
    http.expectOne('/api/v1/auth/csrf').flush({ token: 'x', headerName: 'X-CSRF-TOKEN' });
  });
});
