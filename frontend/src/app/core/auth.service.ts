import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { API, CsrfView, SessionUser } from './models';

// Sesja użytkownika: zalogowane konto i token CSRF trzymany tylko w pamięci aplikacji.
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private csrf: CsrfView | null = null;

  readonly user = signal<SessionUser | null>(null);
  readonly loggedIn = computed(() => this.user() !== null);
  readonly sessionExpired = signal(false);

  csrfToken(): CsrfView | null {
    return this.csrf;
  }

  async refreshCsrf(): Promise<void> {
    this.csrf = await firstValueFrom(this.http.get<CsrfView>(`${API}/auth/csrf`));
  }

  // Start aplikacji: token CSRF i odtworzenie zalogowanego konta po przeładowaniu strony.
  async restore(): Promise<void> {
    try {
      await this.refreshCsrf();
      this.user.set(await firstValueFrom(this.http.get<SessionUser>(`${API}/auth/me`)));
    } catch {
      this.user.set(null);
    }
  }

  async login(login: string, password: string): Promise<SessionUser> {
    if (!this.csrf) {
      await this.refreshCsrf();
    }
    const user = await firstValueFrom(this.http.post<SessionUser>(`${API}/auth/login`, { login, password }));
    await this.refreshCsrf(); // Po logowaniu serwer zmienia sesję i token.
    this.sessionExpired.set(false);
    this.user.set(user);
    return user;
  }

  async logout(): Promise<void> {
    try {
      await firstValueFrom(this.http.post<void>(`${API}/auth/logout`, null));
    } finally {
      this.clearSession();
      await this.router.navigateByUrl('/logowanie');
    }
  }

  // Wywoływane przez interceptor, gdy chronione żądanie zwróci 401.
  expire(returnUrl: string): void {
    this.clearSession();
    this.sessionExpired.set(true);
    void this.router.navigate(['/logowanie'], { queryParams: { powrot: returnUrl } });
  }

  private clearSession(): void {
    this.user.set(null);
    this.csrf = null;
    this.refreshCsrf().catch(() => undefined);
  }
}
