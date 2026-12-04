import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { apiInterceptor } from './api.interceptor';
import { AuthService } from './auth.service';

const flushMicrotasks = () => new Promise((resolve) => setTimeout(resolve));

describe('AuthService', () => {
  let auth: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(withInterceptors([apiInterceptor])), provideHttpClientTesting()],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('odtwarza zalogowane konto po przeładowaniu strony', async () => {
    const done = auth.restore();
    http.expectOne('/api/v1/auth/csrf').flush({ token: 't1', headerName: 'X-CSRF-TOKEN' });
    await flushMicrotasks();
    http.expectOne('/api/v1/auth/me').flush({ id: 1, login: 'reporter1', displayName: 'Konto demonstracyjne reporter1', role: 'REPORTER' });
    await done;
    expect(auth.user()?.role).toBe('REPORTER');
  });

  it('bez sesji zostawia użytkownika niezalogowanego', async () => {
    const done = auth.restore();
    http.expectOne('/api/v1/auth/csrf').flush({ token: 't1', headerName: 'X-CSRF-TOKEN' });
    await flushMicrotasks();
    http.expectOne('/api/v1/auth/me').flush({ code: 'UNAUTHENTICATED' }, { status: 401, statusText: 'Unauthorized' });
    await done;
    expect(auth.loggedIn()).toBe(false);
  });

  it('loguje z tokenem CSRF i pobiera nowy token po zmianie sesji', async () => {
    const done = auth.login('tech1', ' hasło ze spacjami ');
    http.expectOne('/api/v1/auth/csrf').flush({ token: 'przed', headerName: 'X-CSRF-TOKEN' });
    await flushMicrotasks();
    const login = http.expectOne('/api/v1/auth/login');
    expect(login.request.headers.get('X-CSRF-TOKEN')).toBe('przed');
    expect(login.request.body).toEqual({ login: 'tech1', password: ' hasło ze spacjami ' });
    login.flush({ id: 3, login: 'tech1', displayName: 'Konto demonstracyjne tech1', role: 'TECHNICIAN' });
    await flushMicrotasks();
    http.expectOne('/api/v1/auth/csrf').flush({ token: 'po', headerName: 'X-CSRF-TOKEN' });
    await done;
    expect(auth.user()?.login).toBe('tech1');
    expect(auth.csrfToken()?.token).toBe('po');
  });
});
