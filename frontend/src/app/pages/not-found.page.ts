import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found-page',
  imports: [RouterLink],
  template: `
    <div class="card box">
      <h1>Nie znaleziono strony</h1>
      <p class="muted">Ta strona nie istnieje albo nie masz do niej dostępu.</p>
      <a class="button primary" routerLink="/">Wróć do ekranu startowego</a>
    </div>
  `,
  styles: `
    .box { max-width: 480px; margin: 40px auto; text-align: center; padding: 36px 24px; }
    .box p { margin: 8px 0 20px; }
  `,
})
export class NotFoundPage {}
