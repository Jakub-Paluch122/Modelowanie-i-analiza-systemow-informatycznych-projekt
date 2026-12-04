import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { describeError } from '../core/api-error';
import { AuthService } from '../core/auth.service';
import { homeFor, safeReturnUrl } from '../core/guards';
import { ThemeToggle } from '../shared/theme-toggle';

@Component({
  selector: 'app-login-page',
  imports: [ReactiveFormsModule, ThemeToggle],
  template: `
    <main class="login">
      <div class="corner"><app-theme-toggle /></div>
      <div class="panel">
        <div class="head">
          <span class="logo" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/></svg></span>
          <h1>Logowanie</h1>
          <p>System zgłoszeń serwisowych</p>
        </div>
        <form class="card" [formGroup]="form" (ngSubmit)="submit()" novalidate>
          @if (auth.sessionExpired()) {
            <p class="banner warn" role="status">Sesja wygasła - zaloguj się ponownie.</p>
          }
          @if (error()) {
            <p class="banner error" role="alert">{{ error() }}</p>
          }
          <label class="field-label" for="login">Login</label>
          <input id="login" formControlName="login" autocomplete="username" placeholder="np. reporter1" [class.invalid]="showError('login')" />
          @if (showError('login')) {
            <p class="field-error">{{ fieldErrors()['login'] || 'Podaj login.' }}</p>
          }
          <label class="field-label" for="password">Hasło</label>
          <input id="password" type="password" formControlName="password" autocomplete="current-password" [class.invalid]="showError('password')" />
          @if (showError('password')) {
            <p class="field-error">{{ fieldErrors()['password'] || 'Podaj hasło.' }}</p>
          }
          <button type="submit" class="primary wide" [disabled]="busy()">{{ busy() ? 'Logowanie…' : 'Zaloguj się' }}</button>
          <p class="hint">Konta zakłada administrator. Nie ma samodzielnej rejestracji.</p>
        </form>
      </div>
    </main>
  `,
  styles: `
    .login { min-height: 100vh; display: grid; place-items: center; padding: 24px 16px;
      background: radial-gradient(1200px 600px at 10% -10%, var(--login-glow-1) 0%, transparent 60%), radial-gradient(900px 500px at 110% 110%, var(--login-glow-2) 0%, transparent 55%), var(--bg); position: relative; }
    .corner { position: absolute; top: 16px; right: 16px; }
    .panel { width: 100%; max-width: 400px; }
    .head { text-align: center; margin-bottom: 18px; }
    .head p { margin: 4px 0 0; color: var(--muted); }
    .head h1 { margin-top: 14px; }
    .logo { display: inline-grid; place-items: center; width: 48px; height: 48px; border-radius: 14px; color: #fff; background: linear-gradient(135deg, #6366f1, #4338ca); box-shadow: 0 8px 20px rgba(79, 70, 229, 0.35); }
    .logo svg { width: 24px; height: 24px; }
    .card { padding: 26px; box-shadow: var(--shadow-lg); }
    label { display: block; margin: 14px 0 6px; }
    label:first-of-type { margin-top: 0; }
    .wide { width: 100%; margin-top: 22px; min-height: 42px; }
    .hint { margin: 16px 0 0; text-align: center; }
  `,
})
export class LoginPage {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly fieldErrors = signal<Record<string, string>>({});
  protected readonly form = inject(NonNullableFormBuilder).group({
    login: ['', Validators.required],
    password: ['', Validators.required],
  });

  protected showError(field: 'login' | 'password'): boolean {
    const control = this.form.controls[field];
    return !!this.fieldErrors()[field] || (control.invalid && control.touched);
  }

  protected async submit(): Promise<void> {
    this.form.markAllAsTouched();
    this.error.set(null);
    this.fieldErrors.set({});
    if (this.form.invalid || this.busy()) {
      return;
    }
    this.busy.set(true);
    const { login, password } = this.form.getRawValue(); // Hasła nie obcinamy ze spacji.
    try {
      const user = await this.auth.login(login.trim(), password);
      const back = safeReturnUrl(this.route.snapshot.queryParamMap.get('powrot'));
      await this.router.navigateByUrl(back ?? homeFor(user.role));
    } catch (e) {
      if (e instanceof HttpErrorResponse && e.status === 401) {
        this.error.set('Niepoprawny login lub hasło.'); // Ten sam komunikat dla złego hasła i zablokowanego konta.
      } else {
        const ui = describeError(e);
        this.error.set(ui.message);
        this.fieldErrors.set(ui.fields);
      }
    } finally {
      this.busy.set(false);
    }
  }
}
