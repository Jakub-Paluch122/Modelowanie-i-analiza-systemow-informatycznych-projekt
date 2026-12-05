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
import { PriorityMark, StatusBadge } from './ticket-marks';
import {
  CategoryView, PRIORITIES, PRIORITY_LABELS, Page, Priority, STATUSES, STATUS_LABELS, TechnicianView, TicketStatus, TicketView, ticketNo,
} from './ticket.models';
import { TicketsService } from './tickets.service';

export type ListMode = 'reporter' | 'technician' | 'admin';

const TITLES: Record<ListMode, string> = {
  reporter: 'Moje zgłoszenia',
  technician: 'Kolejka zgłoszeń',
  admin: 'Wszystkie zgłoszenia',
};
const SUBTITLES: Record<ListMode, string> = {
  reporter: 'status i historia Twoich zgłoszeń',
  technician: 'nowe i przydzielone do Ciebie, od najpilniejszych',
  admin: 'przydział, priorytety i odrzucanie',
};
const EMPTY: Record<ListMode, string> = {
  reporter: 'Nie masz jeszcze zgłoszeń.',
  technician: 'Kolejka jest pusta.',
  admin: 'Brak zgłoszeń spełniających filtry.',
};

// Listy zgłaszającego, kolejka serwisanta i lista administratora. Zakres widoczności i kolejność ustala backend.
@Component({
  selector: 'app-ticket-list-page',
  imports: [FormsModule, RouterLink, Pager, PlDatePipe, ActionDialog, StatusBadge, PriorityMark],
  template: `
    <div class="page-head">
      <h1>{{ title() }} <span class="sub">· {{ subtitle() }}</span></h1>
      <div class="seg" role="tablist" aria-label="Status">
        <button type="button" role="tab" [attr.aria-selected]="status() === null" [class.current]="status() === null" (click)="setStatus(null)">Wszystkie</button>
        @for (s of statuses; track s) {
          <button type="button" role="tab" [attr.aria-selected]="status() === s" [class.current]="status() === s" (click)="setStatus(s)">{{ statusLabels[s] }}</button>
        }
      </div>
    </div>

    <form class="filters" (ngSubmit)="load(0)">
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
      @if (mode() === 'reporter') {
        <a class="button primary new" routerLink="/nowe-zgloszenie">+ Nowe zgłoszenie</a>
      }
    </form>

    <div class="page-body">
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
                <th>Nr</th><th>Tytuł</th><th>Status</th>
                @if (mode() !== 'technician') { <th>Priorytet</th> }
                <th>Serwisant</th><th>Utworzono</th>
                @if (mode() !== 'reporter') { <th class="actions-head"><span class="visually-hidden">Akcje</span></th> }
              </tr>
            </thead>
            <tbody>
              @for (t of p.items; track t.id) {
                <tr>
                  @if (mode() === 'technician') { <td data-label="Priorytet"><app-priority-mark [priority]="t.priority" /></td> }
                  <td data-label="Nr" class="num">{{ ticketNo(t.id) }}</td>
                  <td data-label="Tytuł" class="title"><a [routerLink]="['/zgloszenie', t.id]">{{ t.title }}</a><small>{{ t.categoryName }}@if (mode() === 'admin') { · {{ t.reporterName }} }</small></td>
                  <td data-label="Status"><app-status-badge [status]="t.status" [closeReason]="t.closeReason" /></td>
                  @if (mode() !== 'technician') { <td data-label="Priorytet"><app-priority-mark [priority]="t.priority" /></td> }
                  <td data-label="Serwisant" class="person" [class.muted]="!t.assigneeName">{{ assigneeText(t) }}</td>
                  <td data-label="Utworzono" class="date">{{ t.createdAt | plDate }}</td>
                  @if (mode() !== 'reporter') {
                    <td data-label="Akcje" class="actions">
                      @for (a of rowActions(t); track a) {
                        <button type="button" class="small" [class.primary]="a === 'accept' || a === 'start' || (a === 'assign' && t.status === 'NEW')" [class.danger]="a === 'reject'" [disabled]="busyId() === t.id" (click)="rowAction(t, a)">{{ rowLabel(t, a) }}</button>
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
    </div>

    @if (dialog(); as d) {
      <app-action-dialog [action]="d.action" [ticket]="d.ticket" [technicians]="technicians()" [busy]="busyId() === d.ticket.id"
        [serverError]="dialogError()" [serverFields]="dialogFields()" (confirmed)="confirmDialog($event)" (closed)="dialog.set(null)" />
    }
  `,
  styles: `
    .sub { color: var(--muted); font-weight: 400; font-size: 13px; }
    .seg { display: inline-flex; flex-wrap: wrap; gap: 2px; padding: 2px; background: var(--surface); border: 1px solid var(--border); border-radius: 7px; }
    .seg button { min-height: 26px; padding: 0 10px; border: none; border-radius: 5px; background: transparent; color: var(--muted); font-weight: 500; }
    .seg button:hover { background: var(--surface-2); color: var(--text); }
    .seg button.current { background: var(--surface-2); color: var(--text); font-weight: 600; box-shadow: 0 0 0 1px var(--border-strong); }
    .filters { display: flex; gap: 10px; align-items: flex-end; flex-wrap: wrap; padding: 10px 24px; border-bottom: 1px solid var(--border); }
    .filters label { display: flex; flex-direction: column; gap: 4px; flex: 0 1 190px; min-width: 150px; color: var(--muted); font-size: 11.5px; font-weight: 600; }
    .filters select { min-height: 30px; padding: 4px 8px; font-size: 12.5px; }
    .filters button, .filters .button { min-height: 30px; }
    .filters .new { margin-left: auto; }
    .num { font-family: var(--mono); font-size: 12px; color: var(--muted); white-space: nowrap; }
    td.title { min-width: 220px; padding-top: 6px; padding-bottom: 6px; }
    .title a { display: block; overflow-wrap: anywhere; }
    .title small { display: block; color: var(--muted); font-size: 12px; }
    .person { min-width: 130px; }
    .date { font-family: var(--mono); font-size: 12px; color: var(--muted); white-space: nowrap; }
    .actions-head { width: 1%; }
    .actions { white-space: nowrap; text-align: right; padding-top: 6px; padding-bottom: 6px; }
    .actions button { display: flex; width: 100%; }
    .actions button + button { margin-top: 4px; }
    @media (max-width: 640px) {
      .page-head .seg { width: 100%; }
      .filters { padding: 10px 14px; }
      .filters label { flex: 1 1 140px; }
      .filters .new { margin-left: 0; }
      td.title { display: block; min-width: 0; text-align: left; }
      td.title::before { display: block; margin-bottom: 2px; }
      .actions { flex-wrap: wrap; justify-content: flex-end; gap: 6px; }
      .actions button { display: inline-flex; width: auto; }
      .actions button + button { margin: 0; }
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
  protected readonly ticketNo = ticketNo;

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
      this.message.set(`Zapisano zmianę zgłoszenia ${ticketNo(t.id)}.`); // Komunikat po odświeżeniu listy.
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
