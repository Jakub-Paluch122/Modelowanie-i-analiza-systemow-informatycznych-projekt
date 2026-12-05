import { Component, computed, input } from '@angular/core';
import { CloseReason, PRIORITY_LABELS, Priority, TicketStatus, statusText } from './ticket.models';

// Status z ikoną postępu: pusty okrąg (nowe), ćwiartka (przyjęte), połowa (w realizacji), pełny znak (zamknięte).
@Component({
  selector: 'app-status-badge',
  template: `
    <span class="badge" [attr.data-status]="status()" [attr.data-reason]="closeReason()">
      <svg viewBox="0 0 14 14" aria-hidden="true">
        @switch (icon()) {
          @case ('new') { <circle cx="7" cy="7" r="5.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2.2 1.6" /> }
          @case ('accepted') { <circle cx="7" cy="7" r="5.5" fill="none" stroke="currentColor" stroke-width="1.6" /><path d="M7 7V1.5A5.5 5.5 0 0 1 11.76 4.25Z" fill="currentColor" /> }
          @case ('progress') { <circle cx="7" cy="7" r="5.5" fill="none" stroke="currentColor" stroke-width="1.6" /><path d="M7 7V1.5A5.5 5.5 0 0 1 7 12.5Z" fill="currentColor" /> }
          @case ('resolved') { <circle cx="7" cy="7" r="6.2" fill="currentColor" /><path class="mark" d="M4.3 7.2l1.8 1.8 3.6-3.8" fill="none" stroke-width="1.6" /> }
          @default { <circle cx="7" cy="7" r="6.2" fill="currentColor" /><path class="mark" d="M4.8 4.8l4.4 4.4M9.2 4.8l-4.4 4.4" fill="none" stroke-width="1.6" /> }
        }
      </svg>{{ text() }}
    </span>
  `,
  styles: `
    .mark { stroke: var(--surface); }
  `,
})
export class StatusBadge {
  readonly status = input.required<TicketStatus>();
  readonly closeReason = input<CloseReason | null>(null);
  protected readonly text = computed(() => statusText({ status: this.status(), closeReason: this.closeReason() }));
  protected readonly icon = computed(() => {
    switch (this.status()) {
      case 'NEW': return 'new';
      case 'ACCEPTED': return 'accepted';
      case 'IN_PROGRESS': return 'progress';
      default: return this.closeReason() === 'RESOLVED' ? 'resolved' : 'closed';
    }
  });
}

// Priorytet jako trzy słupki: niski jeden, normalny dwa, wysoki trzy w kolorze ostrzeżenia.
@Component({
  selector: 'app-priority-mark',
  template: `
    <span class="prio" [attr.data-priority]="priority()"><span class="bars" aria-hidden="true"><i></i><i></i><i></i></span>{{ label() }}</span>
  `,
})
export class PriorityMark {
  readonly priority = input.required<Priority>();
  protected readonly label = computed(() => PRIORITY_LABELS[this.priority()]);
}
