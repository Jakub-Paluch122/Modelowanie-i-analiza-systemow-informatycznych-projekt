import { Component, input, output } from '@angular/core';

// Stronicowanie list po 20 pozycji; numer strony w API zaczyna się od 0.
@Component({
  selector: 'app-pager',
  template: `
    <div class="pager">
      <span>{{ countText() }}@if (totalPages() > 0) { · strona {{ page() + 1 }} z {{ totalPages() }} }</span>
      @if (totalPages() > 1) {
        <span class="buttons">
          <button type="button" class="small" (click)="pageChange.emit(page() - 1)" [disabled]="page() === 0">‹ Poprzednia</button>
          <button type="button" class="small" (click)="pageChange.emit(page() + 1)" [disabled]="page() + 1 >= totalPages()">Następna ›</button>
        </span>
      }
    </div>
  `,
  styles: `
    .pager { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 14px; color: var(--muted); font-size: 13.5px; }
    .buttons { display: flex; gap: 8px; }
  `,
})
export class Pager {
  readonly page = input(0);
  readonly totalPages = input(0);
  readonly totalItems = input(0);
  readonly pageChange = output<number>();

  protected countText(): string {
    const n = this.totalItems();
    if (n === 1) {
      return '1 zgłoszenie';
    }
    const lastTwo = n % 100;
    const last = n % 10;
    const few = last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14);
    return `${n} ${few ? 'zgłoszenia' : 'zgłoszeń'}`;
  }
}
