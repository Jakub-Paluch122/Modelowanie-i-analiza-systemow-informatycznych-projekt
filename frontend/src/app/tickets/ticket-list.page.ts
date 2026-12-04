import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { describeError } from '../core/api-error';
import { AuthService } from '../core/auth.service';
import { Pager } from '../shared/pager';
import { PlDatePipe } from '../shared/pl-date.pipe';
import { ActionDialog, DialogAction, DialogResult } from './action-dialog';
import { performAction } from './action-runner';
import { TicketAction, availableActions } from './ticket-actions';
import {
  CategoryView, PRIORITIES, PRIORITY_LABELS, Page, Priority, STATUSES, STATUS_LABELS, TechnicianView, TicketStatus, TicketView, statusText,
} from './ticket.models';
import { TicketsService } from './tickets.service';

export type ListMode = 'reporter' | 'technician' | 'admin';

const TITLES: Record<ListMode, string> = {
  reporter: 'Moje zgłoszenia',
  technician: 'Kolejka zgłoszeń',
  admin: 'Wszystkie zgłoszenia',
};
const SUBTITLES: Record<ListMode, string> = {
  reporter: 'Twoje zgłoszenia i ich aktualny status.',
  technician: 'Nowe zgłoszenia i zgłoszenia przydzielone do Ciebie, od najpilniejszych.',
  admin: 'Wszystkie zgłoszenia w systemie: przydział, priorytety i odrzucanie.',
};
const EMPTY: Record<ListMode, string> = {
  reporter: 'Nie masz jeszcze zgłoszeń.',
  technician: 'Kolejka jest pusta.',
  admin: 'Brak zgłoszeń spełniających filtry.',
};

// Listy zgłaszającego, kolejka serwisanta i lista administratora. Zakres widoczności i kolejność ustala backend.
@Component({
  selector: 'app-ticket-list-page',
  imports: [FormsModule, RouterLink, Pager, PlDatePipe, ActionDialog],
  template: `
    <div class="page-head">
      <div>
        <h1>{{ title() }}</h1>
        <p>{{ subtitle() }}</p>
      </div>
      @if (mode() === 'reporter') {
        <a class="button primary" routerLink="/nowe-zgloszenie">+ Nowe zgłoszenie</a>
      }
    </div>

    @if (mode() === 'technician') {
      <div class="tabs" role="tablist" aria-label="Status">
        <button type="button" role="tab" [attr.aria-selected]="status() === null" [class.current]="status() === null" (click)="setStatus(null)">Wszystkie</button>
        @for (s of statuses; track s) {
          <button type="button" role="tab" [attr.aria-selected]="status() === s" [class.current]="status() === s" (click)="setStatus(s)">{{ statusLabels[s] }}</button>
        }
      </div>
    }

    <form class="filters card" (ngSubmit)="load(0)">
      @if (mode() !== 'technician') {
        <label>Status
          <select name="status" [ngModel]="status()" (ngModelChange)="status.set($event)">
            <option [ngValue]="null">Wszystkie</option>
            @for (s of statuses; track s) { <option [ngValue]="s">{{ statusLabels[s] }}</option> }
          </select>
        </label>
      }
      <label>Kategoria
        <select name="category" [ngModel]="categoryId()" (ngModelChange)="categoryId.set($event)">
          <option [ngValue]="null">Wszystkie</option>
          @for (c of categories(); track c.id) { <option [ngValue]="c.id">{{ c.name }}</option> }
        </select>
      </label>
      @if (mode() === 'admin') {
        <label>Priorytet
          <select name="priority" [ngModel]="priority()" (ngModelChange)="priority.set($event)">
            <option [ngValue]="null">Wszystkie</option>
            @for (p of priorities; track p) { <option [ngValue]="p">{{ priorityLabels[p] }}</option> }
          </select>
        </label>
        <label>Serwisant
          <select name="assignee" [ngModel]="assigneeId()" (ngModelChange)="assigneeId.set($event)">
            <option [ngValue]="null">Wszyscy</option>
            @for (t of technicians(); track t.id) { <option [ngValue]="t.id">{{ t.displayName }}</option> }
          </select>
        </label>
      }
      <button type="submit">Filtruj</button>
    </form>

    @if (message()) {
      <p class="banner" [class.error]="messageIsError()" role="status">{{ message() }}</p>
    }

    @if (loading() && !page()) {
      <p class="muted">Wczytywanie…</p>
    } @else if (page(); as p) {
      @if (p.items.length === 0) {
        <p class="empty">{{ emptyText() }}</p>
      } @else {
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                @if (mode() === 'technician') { <th>Priorytet</th> }
                <th>Nr</th><th>Tytuł</th><th>Kategoria</th><th>Status</th>
                @if (mode() !== 'technician') { <th>Priorytet</th> }
                @if (mode() === 'admin') { <th>Zgłaszający</th> }
                <th>Serwisant</th><th>Utworzono</th>
                @if (mode() !== 'reporter') { <th>Akcje</th> }
              </tr>
            </thead>
            <tbody>
              @for (t of p.items; track t.id) {
                <tr>
                  @if (mode() === 'technician') { <td data-label="Priorytet"><span class="prio" [attr.data-priority]="t.priority">{{ priorityLabels[t.priority] }}</span></td> }
                  <td data-label="Nr" class="num">#{{ t.id }}</td>
                  <td data-label="Tytuł"><a [routerLink]="['/zgloszenie', t.id]">{{ t.title }}</a></td>
                  <td data-label="Kategoria">{{ t.categoryName }}</td>
                  <td data-label="Status"><span class="badge" [attr.data-status]="t.status">{{ statusText(t) }}</span></td>
                  @if (mode() !== 'technician') { <td data-label="Priorytet"><span class="prio" [attr.data-priority]="t.priority">{{ priorityLabels[t.priority] }}</span></td> }
                  @if (mode() === 'admin') { <td data-label="Zgłaszający">{{ t.reporterName }}</td> }
                  <td data-label="Serwisant" [class.muted]="!t.assigneeName">{{ assigneeText(t) }}</td>
                  <td data-label="Utworzono" class="date">{{ t.createdAt | plDate }}</td>
                  @if (mode() !== 'reporter') {
                    <td data-label="Akcje" class="actions">
                      @for (a of rowActions(t); track a) {
                        <button type="button" class="small" [class.primary]="a === 'accept' || a === 'start'" [class.danger]="a === 'reject'" [disabled]="busyId() === t.id" (click)="rowAction(t, a)">{{ rowLabel(t, a) }}</button>
                      }
                      @if (rowActions(t).length === 0) {
                        <a class="button small" [routerLink]="['/zgloszenie', t.id]">Otwórz</a>
                      }
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-pager [page]="p.page" [totalPages]="p.totalPages" [totalItems]="p.totalItems" (pageChange)="load($event)" />
      }
    }

    @if (dialog(); as d) {
      <app-action-dialog [action]="d.action" [ticket]="d.ticket" [technicians]="technicians()" [busy]="busyId() === d.ticket.id"
        [serverError]="dialogError()" [serverFields]="dialogFields()" (confirmed)="confirmDialog($event)" (closed)="dialog.set(null)" />
    }
  `,
  styles: `
    .filters { display: flex; gap: 14px; align-items: flex-end; flex-wrap: wrap; padding: 14px 16px; margin-bottom: 18px; }
    .filters label { display: flex; flex-direction: column; gap: 6px; min-width: 170px; flex: 1 1 170px; max-width: 240px; }
    .tabs { display: inline-flex; flex-wrap: wrap; gap: 4px; padding: 4px; margin-bottom: 14px; background: var(--tabs-bg); border-radius: 11px; }
    .tabs button { min-height: 32px; border: none; background: transparent; color: var(--muted); padding: 0 14px; border-radius: 8px; }
    .tabs button:hover { background: var(--tab-hover); color: var(--text); }
    .tabs button.current { background: var(--surface); color: var(--text); box-shadow: 0 1px 3px rgba(15, 23, 42, 0.12); }
    .num { color: var(--muted); font-variant-numeric: tabular-nums; white-space: nowrap; }
    .date { color: var(--muted); white-space: nowrap; font-variant-numeric: tabular-nums; }
    td[data-label="Tytuł"] { min-width: 190px; }
    td[data-label="Zgłaszający"], td[data-label="Serwisant"] { min-width: 120px; }
    .actions { white-space: nowrap; text-align: right; }
    .actions button + button { margin-left: 6px; }
    @media (max-width: 1240px) {
      .actions button { display: flex; width: 100%; }
      .actions button + button { margin: 6px 0 0; }
      td[data-label="Tytuł"] { min-width: 170px; }
    }
    @media (max-width: 640px) {
      .filters label { max-width: none; }
      .actions { text-align: right; }
    }
  `,
})
export class TicketListPage implements OnInit {
  readonly mode = input<ListMode>('reporter');

  private readonly tickets = inject(TicketsService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly statuses = STATUSES;
  protected readonly priorities = PRIORITIES;
  protected readonly statusLabels = STATUS_LABELS;
  protected readonly priorityLabels = PRIORITY_LABELS;
  protected readonly statusText = statusText;

  protected readonly status = signal<TicketStatus | null>(null);
  protected readonly categoryId = signal<number | null>(null);
  protected readonly priority = signal<Priority | null>(null);
  protected readonly assigneeId = signal<number | null>(null);
  protected readonly categories = signal<CategoryView[]>([]);
  protected readonly technicians = signal<TechnicianView[]>([]);
  protected readonly page = signal<Page<TicketView> | null>(null);
  protected readonly loading = signal(false);
  protected readonly message = signal<string | null>(null);
  protected readonly messageIsError = signal(true);
  protected readonly busyId = signal<number | null>(null);
  protected readonly dialog = signal<{ action: DialogAction; ticket: TicketView } | null>(null);
  protected readonly dialogError = signal<string | null>(null);
  protected readonly dialogFields = signal<Record<string, string>>({});

  protected readonly title = computed(() => TITLES[this.mode()]);
  protected readonly subtitle = computed(() => SUBTITLES[this.mode()]);
  private readonly filtered = signal(false);
  protected readonly emptyText = computed(() => (this.filtered() ? 'Brak zgłoszeń spełniających filtry.' : EMPTY[this.mode()]));

  async ngOnInit(): Promise<void> {
    void this.loadLookups();
    await this.load(0);
  }

  protected setStatus(status: TicketStatus | null): void {
    this.status.set(status);
    void this.load(0);
  }

  async load(pageNumber: number): Promise<void> {
    this.loading.set(true);
    try {
      const admin = this.mode() === 'admin';
      const filters = {
        status: this.status(),
        categoryId: this.categoryId(),
        priority: admin ? this.priority() : null,
        assigneeId: admin ? this.assigneeId() : null,
      };
      this.page.set(await this.tickets.list(filters, pageNumber));
      this.filtered.set(Object.values(filters).some((v) => v !== null));
    } catch (e) {
      this.showError(describeError(e).message);
    } finally {
      this.loading.set(false);
    }
  }

  protected assigneeText(t: TicketView): string {
    if (!t.assigneeName) {
      return '-';
    }
    return t.assigneeId === this.auth.user()?.id ? 'ja' : t.assigneeName;
  }

  // Na liście są tylko szybkie operacje (przyjęcie i rozpoczęcie albo przydział i odrzucenie); pozostałe są w szczegółach.
  protected rowActions(t: TicketView): TicketAction[] {
    const allowed = availableActions(this.auth.user(), t);
    const quick: TicketAction[] = this.mode() === 'technician' ? ['accept', 'start'] : ['assign', 'reject'];
    return quick.filter((a) => allowed.includes(a));
  }

  protected rowLabel(t: TicketView, action: TicketAction): string {
    const labels: Partial<Record<TicketAction, string>> = {
      accept: 'Przyjmij', start: 'Rozpocznij', reject: 'Odrzuć',
      assign: t.status === 'NEW' ? 'Przydziel' : 'Zmień serwisanta',
    };
    return labels[action] ?? action;
  }

  protected async rowAction(t: TicketView, action: TicketAction): Promise<void> {
    this.message.set(null);
    if (action === 'assign' || action === 'reject') {
      this.dialogError.set(null);
      this.dialogFields.set({});
      this.dialog.set({ action, ticket: t });
      return;
    }
    await this.run(t, () => (action === 'accept' ? this.tickets.accept(t) : this.tickets.start(t)), true);
  }

  protected async confirmDialog(result: DialogResult): Promise<void> {
    const d = this.dialog();
    if (!d) {
      return;
    }
    const op = d.action === 'assign'
      ? () => this.tickets.assign(d.ticket, result.assigneeId!)
      : () => this.tickets.reject(d.ticket, result.text);
    await this.run(d.ticket, op, false);
  }

  private async run(t: TicketView, operation: () => Promise<TicketView>, openAfter: boolean): Promise<void> {
    this.busyId.set(t.id);
    const outcome = await performAction(this.tickets, t, operation);
    this.busyId.set(null);
    if (outcome.ok) {
      this.dialog.set(null);
      if (openAfter) {
        await this.router.navigate(['/zgloszenie', t.id]);
        return;
      }
      await this.load(this.page()?.page ?? 0);
      this.messageIsError.set(false);
      this.message.set(`Zapisano zmianę zgłoszenia #${t.id}.`); // Komunikat po odświeżeniu listy.
      return;
    }
    if (this.dialog() && Object.keys(outcome.fields).length > 0) {
      this.dialogFields.set(outcome.fields);
      this.dialogError.set(outcome.message);
      return;
    }
    this.dialog.set(null);
    this.showError(outcome.message);
    await this.load(this.page()?.page ?? 0); // Odświeżenie po konflikcie lub utracie dostępu.
  }

  private showError(message: string | null): void {
    this.messageIsError.set(true);
    this.message.set(message);
  }

  private async loadLookups(): Promise<void> {
    try {
      this.categories.set(await this.tickets.categories());
      if (this.mode() === 'admin') {
        this.technicians.set(await this.tickets.technicians());
      }
    } catch (e) {
      this.showError(describeError(e).message);
    }
  }
}
