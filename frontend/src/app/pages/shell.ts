import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { describeError } from '../core/api-error';
import { AuthService } from '../core/auth.service';
import { ROLE_LABELS, Role } from '../core/models';
import { initials } from '../shared/initials';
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

// Wspólny układ po zalogowaniu: górny pasek, menu roli, użytkownik i wylogowanie.
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ThemeToggle],
  template: `
    <header class="topbar">
      <div class="topbar-inner">
        <a class="brand" routerLink="/"><span class="logo" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/></svg></span><span>System zgłoszeń serwisowych</span></a>
        <nav aria-label="Menu główne">
          @for (item of nav(); track item.path) {
            <a [routerLink]="item.path" routerLinkActive="active" ariaCurrentWhenActive="page">{{ item.label }}</a>
          }
        </nav>
        @if (auth.user(); as user) {
          <div class="account">
            <app-theme-toggle />
            <span class="avatar" aria-hidden="true">{{ initials() }}</span>
            <span class="who"><span class="name">{{ user.displayName }}</span><span class="role">{{ roleLabel() }}</span></span>
            <button type="button" class="ghost small" (click)="logout()" [disabled]="busy()">Wyloguj</button>
          </div>
        }
      </div>
    </header>
    @if (error()) {
      <div class="page-banner"><p class="banner error" role="alert">{{ error() }}</p></div>
    }
    <main class="page"><router-outlet /></main>
  `,
  styles: `
    .topbar { position: sticky; top: 0; z-index: 10; background: var(--topbar-bg); backdrop-filter: blur(8px); border-bottom: 1px solid var(--border); }
    .topbar-inner { max-width: 1280px; margin: 0 auto; padding: 10px 24px; display: flex; align-items: center; gap: 24px; flex-wrap: wrap; }
    .brand { display: flex; align-items: center; gap: 10px; color: var(--text); font-weight: 700; font-size: 15px; text-decoration: none; }
    .brand:hover { text-decoration: none; }
    .logo { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 10px; color: #fff; background: linear-gradient(135deg, #6366f1, #4338ca); box-shadow: 0 4px 12px rgba(79, 70, 229, 0.35); }
    nav { display: flex; gap: 4px; flex-wrap: wrap; }
    nav a { color: var(--muted); font-weight: 600; padding: 8px 12px; border-radius: 8px; text-decoration: none; }
    nav a:hover { background: var(--surface-2); color: var(--text); text-decoration: none; }
    nav a.active { background: var(--primary-soft); color: var(--primary); }
    .account { margin-left: auto; display: flex; align-items: center; gap: 10px; }
    .who { display: flex; flex-direction: column; line-height: 1.25; }
    .name { font-weight: 600; font-size: 13.5px; }
    .role { color: var(--muted); font-size: 12px; }
    .page-banner { max-width: 1280px; margin: 16px auto 0; padding: 0 24px; }
    @media (max-width: 640px) {
      .topbar-inner { padding: 10px 14px; gap: 10px; }
      .account { margin-left: 0; width: 100%; }
      .account button { margin-left: auto; }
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
  protected readonly roleLabel = computed(() => {
    const user = this.auth.user();
    return user ? ROLE_LABELS[user.role] : '';
  });

  protected readonly initials = computed(() => initials(this.auth.user()?.displayName));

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
