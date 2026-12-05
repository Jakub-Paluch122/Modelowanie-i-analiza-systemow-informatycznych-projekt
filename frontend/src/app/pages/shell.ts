import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { describeError } from '../core/api-error';
import { AuthService } from '../core/auth.service';
import { ROLE_LABELS, Role } from '../core/models';
import { ThemeToggle } from '../shared/theme-toggle';

interface NavItem {
  path: string;
  label: string;
}

// Menu według roli; widoki statystyk i administracji nie są jeszcze dostępne.
const NAV: Record<Role, NavItem[]> = {
  REPORTER: [
    { path: '/moje-zgloszenia', label: 'Moje zgłoszenia' },
    { path: '/nowe-zgloszenie', label: 'Nowe zgłoszenie' },
  ],
  TECHNICIAN: [{ path: '/kolejka', label: 'Kolejka' }],
  ADMIN: [{ path: '/zgloszenia', label: 'Wszystkie zgłoszenia' }],
};
const SECTION: Record<Role, string> = { REPORTER: 'Zgłoszenia', TECHNICIAN: 'Praca', ADMIN: 'Zgłoszenia' };

// Wspólny układ po zalogowaniu: boczny panel z menu roli, użytkownikiem, motywem i wylogowaniem.
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ThemeToggle],
  template: `
    <div class="app">
      <aside class="side">
        <a class="brand" routerLink="/"><span class="mark" aria-hidden="true">ZS</span><span><b>Zgłoszenia serwisowe</b><small>dział serwisu</small></span></a>
        <div class="sec">{{ section() }}</div>
        <nav aria-label="Menu główne">
          @for (item of nav(); track item.path) {
            <a [routerLink]="item.path" routerLinkActive="active" ariaCurrentWhenActive="page">{{ item.label }}</a>
          }
        </nav>
        @if (auth.user(); as user) {
          <div class="me">
            <span class="who"><span class="name">{{ user.displayName }}</span><span class="role">{{ roleLabel() }}</span></span>
            <span class="me-actions">
              <app-theme-toggle />
              <button type="button" class="ghost small" (click)="logout()" [disabled]="busy()">Wyloguj</button>
            </span>
          </div>
        }
      </aside>
      <main class="main">
        @if (error()) {
          <div class="main-banner"><p class="banner error" role="alert">{{ error() }}</p></div>
        }
        <router-outlet />
      </main>
    </div>
  `,
  styles: `
    .app { display: grid; grid-template-columns: 232px minmax(0, 1fr); min-height: 100vh; }
    .side { position: sticky; top: 0; height: 100vh; display: flex; flex-direction: column; padding: 14px 10px; background: var(--side); border-right: 1px solid var(--border); }
    .brand { display: flex; align-items: center; gap: 10px; padding: 4px 8px 14px; color: var(--text); text-decoration: none; }
    .brand b { display: block; font-weight: 600; font-size: 14px; line-height: 1.25; }
    .brand small { display: block; color: var(--muted); font-size: 11.5px; }
    .mark { display: grid; place-items: center; width: 26px; height: 26px; flex: none; border-radius: 6px; background: var(--accent); color: var(--on-accent); font-weight: 800; font-size: 12px; letter-spacing: 0.02em; }
    .sec { padding: 12px 8px 6px; color: var(--muted); font-size: 11px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; }
    nav { display: flex; flex-direction: column; gap: 2px; }
    nav a { display: block; padding: 6px 8px; border-radius: 6px; color: var(--text); opacity: 0.8; text-decoration: none; }
    nav a:hover { background: var(--surface-2); opacity: 1; }
    nav a.active { background: var(--surface-2); opacity: 1; font-weight: 600; box-shadow: inset 2px 0 var(--accent); }
    .me { margin-top: auto; padding: 12px 8px 2px; border-top: 1px solid var(--border); display: flex; flex-direction: column; gap: 8px; }
    .who { display: flex; flex-direction: column; line-height: 1.3; min-width: 0; }
    .name { font-weight: 600; font-size: 12.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .role { color: var(--muted); font-size: 12px; }
    .me-actions { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
    .main { min-width: 0; }
    .main-banner { padding: 14px 24px 0; }
    @media (max-width: 1360px) {
      .app { grid-template-columns: minmax(0, 1fr); }
      .side { position: static; height: auto; flex-direction: row; flex-wrap: wrap; align-items: center; gap: 4px 12px; padding: 8px 12px; border-right: none; border-bottom: 1px solid var(--border); }
      .brand { padding: 4px; }
      .brand small, .sec { display: none; }
      nav { flex-direction: row; flex-wrap: wrap; }
      .me { margin: 0 0 0 auto; padding: 0; border-top: none; flex-direction: row; align-items: center; gap: 10px; }
    }
    @media (max-width: 640px) {
      .me { margin-left: 0; width: 100%; justify-content: space-between; }
      .main-banner { padding: 14px 14px 0; }
    }
  `,
})
export class Shell {
  protected readonly auth = inject(AuthService);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly nav = computed(() => {
    const user = this.auth.user();
    return user ? NAV[user.role] : [];
  });
  protected readonly section = computed(() => {
    const user = this.auth.user();
    return user ? SECTION[user.role] : '';
  });
  protected readonly roleLabel = computed(() => {
    const user = this.auth.user();
    return user ? ROLE_LABELS[user.role] : '';
  });

  protected async logout(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.auth.logout();
    } catch (e) {
      this.error.set(describeError(e).message); // Sesja i tak jest czyszczona lokalnie.
    } finally {
      this.busy.set(false);
    }
  }
}
