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
        <div class="brand"><span class="mark" aria-hidden="true">ZS</span><span><b>Zgłoszenia serwisowe</b><small>dział serwisu</small></span></div>
        <form class="card" [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <h1>Logowanie</h1>
          <p class="lead">System zgłoszeń serwisowych</p>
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
    .login { min-height: 100vh; display: grid; place-items: center; padding: 24px 16px; position: relative; }
    .corner { position: absolute; top: 14px; right: 14px; }
    .panel { width: 100%; max-width: 380px; }
    .brand { display: flex; align-items: center; gap: 10px; margin: 0 0 16px 2px; }
    .brand b { display: block; font-weight: 600; font-size: 14px; line-height: 1.25; }
    .brand small { display: block; color: var(--muted); font-size: 11.5px; }
    .mark { display: grid; place-items: center; width: 26px; height: 26px; border-radius: 6px; background: var(--accent); color: var(--on-accent); font-weight: 800; font-size: 12px; }
    .card { padding: 24px 24px 20px; }
    h1 { font-size: 18px; }
    .lead { margin: 2px 0 20px; color: var(--muted); font-size: 12.5px; }
    label { display: block; margin: 14px 0 6px; }
    label:first-of-type { margin-top: 0; }
    .wide { width: 100%; margin-top: 20px; min-height: 36px; }
    .hint { margin: 16px 0 0; padding-top: 14px; border-top: 1px solid var(--border); }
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
