import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found-page',
  imports: [RouterLink],
  template: `
    <div class="card box">
      <p class="code">404</p>
      <h1>Nie znaleziono strony</h1>
      <p class="muted">Ta strona nie istnieje albo nie masz do niej dostępu.</p>
      <a class="button primary" routerLink="/">Wróć do ekranu startowego</a>
    </div>
  `,
  styles: `
    .box { width: calc(100% - 28px); max-width: 440px; margin: 48px auto; padding: 28px 26px; }
    .box h1 { font-size: 18px; }
    .box p { margin: 6px 0 20px; }
    .box .code { margin: 0 0 6px; font-family: var(--mono); font-size: 12px; color: var(--muted); }
  `,
})
export class NotFoundPage {}
