import { Component, ElementRef, afterNextRender, computed, input, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { textLength } from '../shared/text-length';
import { PRIORITIES, PRIORITY_LABELS, Priority, TechnicianView, TicketView, ticketNo } from './ticket.models';

export type DialogAction = 'resolve' | 'cancel' | 'reject' | 'assign' | 'priority';

export interface DialogResult {
  text: string;
  assigneeId: number | null;
  priority: Priority | null;
}

interface DialogConfig {
  title: string;
  confirm: string;
  textLabel?: string;
  textRequired?: boolean;
  hint?: string;
}

const CONFIG: Record<DialogAction, DialogConfig> = {
  resolve: { title: 'Rozwiąż zgłoszenie', confirm: 'Rozwiąż', textLabel: 'Opis rozwiązania', textRequired: true,
    hint: 'Opis zostanie dodany jako komentarz. Zamkniętego zgłoszenia nie można ponownie otworzyć.' },
  cancel: { title: 'Anuluj zgłoszenie', confirm: 'Anuluj zgłoszenie', textLabel: 'Uzasadnienie (opcjonalne)', textRequired: false,
    hint: 'Anulowanego zgłoszenia nie można ponownie otworzyć.' },
  reject: { title: 'Odrzuć zgłoszenie', confirm: 'Odrzuć', textLabel: 'Uzasadnienie', textRequired: true,
    hint: 'Odrzuconego zgłoszenia nie można ponownie otworzyć.' },
  assign: { title: 'Przydziel serwisanta', confirm: 'Przydziel',
    hint: 'Dla zgłoszenia „Nowe” przydział zmienia status na „Przyjęte”. W statusie „Przyjęte” lub „W realizacji” zmienia tylko serwisanta.' },
  priority: { title: 'Zmień priorytet', confirm: 'Zapisz' },
};

const MAX_TEXT = 2000;

// Okno potwierdzenia operacji procesu; natywny <dialog> zapewnia fokus i zamknięcie klawiszem Esc.
@Component({
  selector: 'app-action-dialog',
  imports: [FormsModule],
  template: `
    <dialog #dialog (close)="closed.emit()" aria-labelledby="dialog-title">
      <form (ngSubmit)="submit()" novalidate>
        <span class="ticket-no">Zgłoszenie {{ ticketNo(ticket().id) }}</span>
        <h2 id="dialog-title">{{ config().title }}</h2>
        @if (error()) {
          <p class="banner error" role="alert">{{ error() }}</p>
        }
        @switch (action()) {
          @case ('assign') {
            <label class="field-label" for="dlg-assignee">Serwisant (tylko aktywne konta)</label>
            <select id="dlg-assignee" name="assignee" [(ngModel)]="assigneeId" [class.invalid]="!!fieldError('assigneeId')">
              <option [ngValue]="null" disabled>Wybierz serwisanta</option>
              @for (t of technicianOptions(); track t.id) {
                <option [ngValue]="t.id">{{ t.displayName }}</option>
              }
            </select>
            @if (fieldError('assigneeId')) { <p class="field-error">{{ fieldError('assigneeId') }}</p> }
          }
          @case ('priority') {
            <label class="field-label" for="dlg-priority">Nowy priorytet</label>
            <select id="dlg-priority" name="priority" [(ngModel)]="priority">
              @for (p of priorityOptions(); track p) {
                <option [ngValue]="p">{{ priorityLabels[p] }}</option>
              }
            </select>
            @if (fieldError('priority')) { <p class="field-error">{{ fieldError('priority') }}</p> }
          }
          @default {
            <label class="field-label" for="dlg-text">{{ config().textLabel }}</label>
            <textarea id="dlg-text" name="text" rows="5" [(ngModel)]="text" [class.invalid]="!!fieldError(textField())"></textarea>
            <div class="counter">{{ textLength(text()) }} / ${MAX_TEXT}</div>
            @if (fieldError(textField())) { <p class="field-error">{{ fieldError(textField()) }}</p> }
          }
        }
        @if (config().hint) {
          <p class="hint">{{ config().hint }}</p>
        }
        <div class="buttons">
          <button type="button" class="ghost" (click)="dialog.close()">Wróć</button>
          <button type="submit" [class.primary]="!destructive()" [class.danger]="destructive()" [class.solid]="destructive()" [disabled]="busy()">{{ busy() ? 'Zapisywanie…' : config().confirm }}</button>
        </div>
      </form>
    </dialog>
  `,
  styles: `
    dialog { width: min(460px, calc(100vw - 24px)); border: 1px solid var(--border-strong); background: var(--surface); border-radius: var(--radius); padding: 20px 22px; box-shadow: var(--shadow-dialog); color: var(--text); }
    dialog::backdrop { background: var(--backdrop); }
    .ticket-no { color: var(--muted); font-family: var(--mono); font-size: 12px; }
    h2 { font-size: 16px; margin: 2px 0 14px; }
    label { display: block; margin-bottom: 6px; }
    .hint { margin: 12px 0 0; }
    .buttons { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; padding-top: 14px; border-top: 1px solid var(--border); }
  `,
})
export class ActionDialog {
  readonly action = input.required<DialogAction>();
  readonly ticket = input.required<TicketView>();
  readonly technicians = input<TechnicianView[]>([]);
  readonly busy = input(false);
  readonly serverError = input<string | null>(null);
  readonly serverFields = input<Record<string, string>>({});
  readonly confirmed = output<DialogResult>();
  readonly closed = output<void>();

  protected readonly priorityLabels = PRIORITY_LABELS;
  protected readonly textLength = textLength;
  protected readonly ticketNo = ticketNo;
  protected readonly text = signal('');
  protected readonly assigneeId = signal<number | null>(null);
  protected readonly priority = signal<Priority | null>(null);
  private readonly localError = signal<string | null>(null);
  private readonly localFields = signal<Record<string, string>>({});
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly config = computed(() => CONFIG[this.action()]);
  protected readonly destructive = computed(() => this.action() === 'reject' || this.action() === 'cancel');
  protected readonly error = computed(() => this.localError() ?? this.serverError());
  protected readonly technicianOptions = computed(() => this.technicians().filter((t) => t.id !== this.ticket().assigneeId));
  protected readonly priorityOptions = computed(() => PRIORITIES.filter((p) => p !== this.ticket().priority));
  protected readonly textField = computed(() => (this.action() === 'resolve' ? 'resolution' : 'reason'));

  constructor() {
    afterNextRender(() => {
      this.priority.set(this.priorityOptions()[0] ?? null);
      this.dialog().nativeElement.showModal();
    });
  }

  protected fieldError(field: string): string | null {
    return this.localFields()[field] ?? this.serverFields()[field] ?? null;
  }

  close(): void {
    this.dialog().nativeElement.close();
  }

  protected submit(): void {
    this.localError.set(null);
    this.localFields.set({});
    const text = this.text().trim();
    const action = this.action();
    if (action === 'assign' && this.assigneeId() === null) {
      this.localFields.set({ assigneeId: 'Wybierz serwisanta.' });
      return;
    }
    if (action === 'resolve' || action === 'reject' || action === 'cancel') {
      const required = this.config().textRequired;
      if ((required && textLength(text) === 0) || textLength(text) > MAX_TEXT) {
        const message = required ? `Wpisz od 1 do ${MAX_TEXT} znaków.` : `Uzasadnienie może mieć najwyżej ${MAX_TEXT} znaków.`;
        this.localFields.set({ [this.textField()]: message });
        return;
      }
    }
    this.confirmed.emit({ text, assigneeId: this.assigneeId(), priority: this.priority() });
  }
}
