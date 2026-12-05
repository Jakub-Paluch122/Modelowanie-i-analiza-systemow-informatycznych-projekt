import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { describeError } from '../core/api-error';
import { AuthService } from '../core/auth.service';
import { homeFor } from '../core/guards';
import { Role } from '../core/models';
import { PlDatePipe } from '../shared/pl-date.pipe';
import { textLength } from '../shared/text-length';
import { ActionDialog, DialogAction, DialogResult } from './action-dialog';
import { performAction } from './action-runner';
import { ACTION_LABELS, TicketAction, assignLabel, availableActions } from './ticket-actions';
import { PriorityMark, StatusBadge } from './ticket-marks';
import {
  CommentView, HistoryView, STATUSES, STATUS_LABELS, TechnicianView, TicketStatus, TicketView, historyText, stageOf, statusText, ticketNo,
} from './ticket.models';
import { TicketsService } from './tickets.service';

interface Loaded<T> {
  items: T[];
  page: number;
  totalPages: number;
  error: string | null; // Komunikat, gdy listy nie udało się wczytać.
}

const COMMENT_MAX = 2000;
const BACK_LABELS: Record<Role, string> = { REPORTER: 'Moje zgłoszenia', TECHNICIAN: 'Kolejka', ADMIN: 'Wszystkie zgłoszenia' };

@Component({
  selector: 'app-ticket-details-page',
  imports: [FormsModule, RouterLink, PlDatePipe, ActionDialog, StatusBadge, PriorityMark],
  template: `
    <div class="page-head">
      <h1><a class="crumb" [routerLink]="backLink()">‹ {{ backLabel() }}</a> <span class="crumb">/</span> @if (ticket(); as t) { <span class="no">{{ ticketNo(t.id) }}</span> }</h1>
      @if (ticket(); as t) {
        <span class="changed">zmieniono <span class="mono">{{ t.updatedAt | plDate }}</span></span>
      }
    </div>
    @if (message()) {
      <div class="msg"><p class="banner" [class.error]="messageIsError()" role="status">{{ message() }}</p></div>
    }
    @if (gone()) {
      <div class="page-body">
        <div class="card gone">
          <h1>Zgłoszenie niedostępne</h1>
          <p class="muted">Zgłoszenie nie istnieje albo nie masz do niego dostępu.</p>
        </div>
      </div>
    } @else if (ticket(); as t) {
      <div class="det">
        <article class="doc">
          <section class="header">
            <app-status-badge [status]="t.status" [closeReason]="t.closeReason" />
            <h2 class="title">{{ t.title }}</h2>
            <ol class="stages" aria-label="Etapy zgłoszenia">
              @for (s of statuses; track s) {
                <li [class]="stageOf(t.status, s)" [attr.aria-current]="stageOf(t.status, s) === 'current' ? 'step' : null">{{ stageLabel(t, s) }}</li>
              }
            </ol>
            <p class="description">{{ t.description }}</p>
          </section>

          <section class="comments">
            <h3>Komentarze</h3>
            @if (comments().error) {
              <p class="muted">Nie udało się wczytać komentarzy. {{ comments().error }}</p>
            } @else {
              @for (c of comments().items; track c.id) {
                <div class="comment" [class.own]="c.authorId === currentUserId()">
                  <span class="dot" aria-hidden="true"><i></i></span>
                  <div class="body">
                    <div class="comment-meta"><strong>{{ c.authorName }}</strong> <span class="mono">{{ c.createdAt | plDate }}</span></div>
                    <div class="text">{{ c.content }}</div>
                  </div>
                </div>
              } @empty {
                <p class="muted">Brak komentarzy.</p>
              }
              @if (comments().page + 1 < comments().totalPages) {
                <button type="button" class="ghost small more" (click)="loadComments(comments().page + 1)">Pokaż dalsze komentarze</button>
              }
            }
            @if (can('comment')) {
              <form class="comment-form" (ngSubmit)="addComment()" novalidate>
                <label for="comment" class="visually-hidden">Treść komentarza</label>
                <textarea id="comment" name="comment" rows="3" placeholder="Napisz komentarz (1-${COMMENT_MAX} znaków)" [(ngModel)]="commentText"
                  [class.invalid]="!!commentError()"></textarea>
                <div class="comment-actions">
                  <span class="counter">{{ textLength(commentText()) }} / ${COMMENT_MAX}</span>
                  <button type="submit" class="small" [disabled]="busy()">Dodaj komentarz</button>
                </div>
                @if (commentError()) { <p class="field-error">{{ commentError() }}</p> }
              </form>
            }
          </section>

          <section class="history">
            <h3>Historia</h3>
            @if (history().error) {
              <p class="muted">Nie udało się wczytać historii. {{ history().error }}</p>
            } @else {
              <ol class="timeline">
                @for (h of history().items; track h.id) {
                  <li>
                    <span class="dot" aria-hidden="true"><i></i></span>
                    <span class="event"><strong>{{ h.actorName }}</strong> · {{ historyText(h) }}</span>
                    <span class="when mono">{{ h.createdAt | plDate }}</span>
                  </li>
                } @empty {
                  <li class="muted">Brak wpisów.</li>
                }
              </ol>
              @if (history().page + 1 < history().totalPages) {
                <button type="button" class="ghost small more" (click)="loadHistory(history().page + 1)">Pokaż dalsze wpisy</button>
              }
            }
          </section>
        </article>

        <aside class="aside">
          @if (panelActions().length > 0) {
            <h2 class="visually-hidden">Działania</h2>
            <div class="action-buttons">
              @for (a of panelActions(); track a) {
                <button type="button" [class.primary]="a === primaryAction()" [class.danger]="a === 'reject' || a === 'cancel'" [disabled]="busy()" (click)="startAction(a)">{{ actionLabel(a) }}</button>
              }
            </div>
          }
          <h2 class="visually-hidden">Dane zgłoszenia</h2>
          <dl class="meta">
            <div><dt>Status</dt><dd><app-status-badge [status]="t.status" [closeReason]="t.closeReason" /></dd></div>
            <div><dt>Priorytet</dt><dd><app-priority-mark [priority]="t.priority" /></dd></div>
            <div><dt>Serwisant</dt><dd class="assignee" [class.muted]="!t.assigneeName">{{ t.assigneeName ?? 'nieprzydzielony' }}</dd></div>
            <div class="sep"><dt>Zgłaszający</dt><dd>{{ t.reporterName }}</dd></div>
            <div><dt>Kategoria</dt><dd>{{ t.categoryName }}</dd></div>
            <div><dt>Utworzono</dt><dd class="mono">{{ t.createdAt | plDate }}</dd></div>
          </dl>
        </aside>
      </div>
    } @else {
      <div class="page-body"><p class="muted">Wczytywanie…</p></div>
    }

    @if (dialog(); as d) {
      <app-action-dialog [action]="d" [ticket]="ticket()!" [technicians]="technicians()" [busy]="busy()"
        [serverError]="dialogError()" [serverFields]="dialogFields()" (confirmed)="confirmDialog($event)" (closed)="dialog.set(null)" />
    }
  `,
  styles: `
    .page-head h1 { display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap; }
    .crumb { color: var(--muted); font-weight: 400; text-decoration: none; }
    a.crumb:hover { color: var(--text); text-decoration: underline; }
    .no { font-family: var(--mono); font-size: 13.5px; }
    .changed { color: var(--muted); font-size: 12px; }
    .msg { padding: 14px 24px 0; }
    .det { display: grid; grid-template-columns: minmax(0, 1fr) 300px; min-height: calc(100vh - 57px); }
    .doc { padding: 22px 28px 40px; max-width: 880px; min-width: 0; }
    .aside { border-left: 1px solid var(--border); background: var(--surface); padding: 18px; }
    .title { font-size: 22px; font-weight: 600; margin: 8px 0 4px; overflow-wrap: anywhere; }
    .stages { list-style: none; display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin: 16px 0 18px; padding: 0; }
    .stages li { font-size: 12px; color: var(--muted); }
    .stages li::before { content: ""; display: block; height: 4px; border-radius: 2px; background: var(--border-strong); margin-bottom: 7px; }
    .stages li.done { color: var(--text); }
    .stages li.done::before { background: var(--muted); }
    .stages li.current { color: var(--text); font-weight: 600; }
    .stages li.current::before { background: var(--accent); }
    .description { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 12px 14px; }
    h3 { font-size: 13px; font-weight: 600; margin: 26px 0 10px; }
    .comment { display: grid; grid-template-columns: 22px minmax(0, 1fr); gap: 10px; padding: 6px 0; }
    .dot { width: 22px; height: 22px; border-radius: 50%; background: var(--surface-2); border: 1px solid var(--border-strong); display: grid; place-items: center; }
    .dot i { width: 6px; height: 6px; border-radius: 50%; background: var(--muted); }
    .comment.own .dot i { background: var(--accent); }
    .comment-meta { font-size: 13px; }
    .comment-meta strong { font-weight: 600; }
    .comment-meta .mono { color: var(--muted); font-size: 11.5px; margin-left: 6px; }
    .text { margin-top: 4px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 9px 12px; white-space: pre-wrap; overflow-wrap: anywhere; }
    .more { margin: 6px 0 0 32px; }
    .comment-form { margin-top: 12px; padding: 10px 12px; border: 1px solid var(--border-strong); border-radius: var(--radius); background: var(--surface); }
    .comment-form:focus-within { border-color: var(--accent); }
    .comment-form textarea { border: none; padding: 2px 0; min-height: 56px; background: transparent; }
    .comment-form textarea:focus { box-shadow: none; }
    .comment-actions { display: flex; justify-content: flex-end; align-items: center; gap: 10px; margin-top: 6px; }
    .comment-actions .counter { margin: 0; }
    .timeline { list-style: none; margin: 0; padding: 0; }
    .timeline li { display: grid; grid-template-columns: 22px minmax(0, 1fr) auto; gap: 10px; align-items: start; padding: 6px 0; font-size: 13px; }
    .event { padding-top: 2px; overflow-wrap: anywhere; }
    .event strong { font-weight: 600; }
    .when { color: var(--muted); font-size: 11.5px; padding-top: 3px; white-space: nowrap; }
    .action-buttons { display: flex; flex-direction: column; gap: 8px; margin-bottom: 18px; }
    .action-buttons button { width: 100%; min-height: 34px; }
    .meta { margin: 0; }
    .meta div { display: grid; grid-template-columns: 92px minmax(0, 1fr); gap: 10px; padding: 7px 0; font-size: 13px; }
    .meta div.sep { margin-top: 6px; padding-top: 13px; border-top: 1px solid var(--border); }
    .meta dt { color: var(--muted); }
    .meta dd { margin: 0; overflow-wrap: anywhere; }
    .gone { max-width: 520px; }
    .gone p { margin: 6px 0 0; }
    .gone h1 { font-size: 16px; }
    @media (max-width: 900px) {
      .det { grid-template-columns: minmax(0, 1fr); min-height: 0; }
      .aside { border-left: none; border-top: 1px solid var(--border); }
    }
    @media (max-width: 640px) {
      .msg { padding: 14px 14px 0; }
      .doc { padding: 18px 14px 28px; }
      .title { font-size: 19px; }
      .stages { grid-template-columns: repeat(2, 1fr); row-gap: 10px; }
      .timeline li { grid-template-columns: 22px minmax(0, 1fr); }
      .when { grid-column: 2; padding-top: 0; }
    }
  `,
})
export class TicketDetailsPage implements OnInit {
  readonly id = input.required<string>();

  private readonly tickets = inject(TicketsService);
  private readonly auth = inject(AuthService);

  protected readonly statuses = STATUSES;
  protected readonly stageOf = stageOf;
  protected readonly ticketNo = ticketNo;
  protected readonly historyText = historyText;
  protected readonly textLength = textLength;

  protected readonly ticket = signal<TicketView | null>(null);
  protected readonly gone = signal(false);
  protected readonly comments = signal<Loaded<CommentView>>({ items: [], page: 0, totalPages: 0, error: null });
  protected readonly history = signal<Loaded<HistoryView>>({ items: [], page: 0, totalPages: 0, error: null });
  protected readonly technicians = signal<TechnicianView[]>([]);
  protected readonly busy = signal(false);
  protected readonly message = signal<string | null>(null);
  protected readonly messageIsError = signal(true);
  protected readonly commentText = signal('');
  protected readonly commentError = signal<string | null>(null);
  protected readonly dialog = signal<DialogAction | null>(null);
  protected readonly dialogError = signal<string | null>(null);
  protected readonly dialogFields = signal<Record<string, string>>({});

  protected readonly actions = computed(() => {
    const t = this.ticket();
    return t ? availableActions(this.auth.user(), t) : [];
  });
  protected readonly currentUserId = computed(() => this.auth.user()?.id ?? null);
  protected readonly panelActions = computed(() => this.actions().filter((a) => a !== 'comment'));
  protected readonly primaryAction = computed(() => this.panelActions().find((a) => ['accept', 'start', 'resolve'].includes(a)));
  protected readonly backLink = computed(() => {
    const user = this.auth.user();
    return user ? homeFor(user.role) : '/';
  });
  protected readonly backLabel = computed(() => BACK_LABELS[this.auth.user()?.role ?? 'REPORTER']);

  async ngOnInit(): Promise<void> {
    await this.reload();
    if (this.auth.user()?.role === 'ADMIN') {
      this.tickets.technicians().then((list) => this.technicians.set(list)).catch(() => undefined);
    }
  }

  protected can(action: TicketAction): boolean {
    return this.actions().includes(action);
  }

  // Ostatni etap zamkniętego zgłoszenia pokazuje powód zamknięcia, np. „Zamknięte · rozwiązane”.
  protected stageLabel(t: TicketView, stage: TicketStatus): string {
    return stage === 'CLOSED' && t.status === 'CLOSED' ? statusText(t) : STATUS_LABELS[stage];
  }

  protected actionLabel(action: TicketAction): string {
    return action === 'assign' && this.ticket() ? assignLabel(this.ticket()!) : ACTION_LABELS[action];
  }

  protected async startAction(action: TicketAction): Promise<void> {
    const t = this.ticket();
    if (!t) {
      return;
    }
    this.message.set(null);
    if (action === 'accept' || action === 'start') {
      await this.run(() => (action === 'accept' ? this.tickets.accept(t) : this.tickets.start(t)));
      return;
    }
    this.dialogError.set(null);
    this.dialogFields.set({});
    this.dialog.set(action as DialogAction);
  }

  protected async confirmDialog(result: DialogResult): Promise<void> {
    const t = this.ticket();
    const action = this.dialog();
    if (!t || !action) {
      return;
    }
    const operations: Record<DialogAction, () => Promise<TicketView>> = {
      resolve: () => this.tickets.resolve(t, result.text),
      cancel: () => this.tickets.cancel(t, result.text),
      reject: () => this.tickets.reject(t, result.text),
      assign: () => this.tickets.assign(t, result.assigneeId!),
      priority: () => this.tickets.changePriority(t, result.priority!),
    };
    await this.run(operations[action]);
  }

  protected async addComment(): Promise<void> {
    const t = this.ticket();
    const content = this.commentText().trim();
    this.commentError.set(null);
    if (!t || textLength(content) === 0 || textLength(content) > COMMENT_MAX) {
      this.commentError.set(`Komentarz musi mieć od 1 do ${COMMENT_MAX} znaków.`);
      return;
    }
    this.busy.set(true);
    try {
      await this.tickets.addComment(t.id, content);
      this.commentText.set('');
      await this.loadAll(); // Nowy komentarz jest na końcu listy, więc doczytujemy ją do ostatniej strony.
    } catch (e) {
      const ui = describeError(e);
      if (ui.fields['content']) {
        this.commentError.set(ui.fields['content']);
      } else {
        this.showMessage(ui.message, true);
        await this.reload(); // Treść komentarza zostaje w polu do skopiowania (np. po TICKET_CLOSED).
      }
    } finally {
      this.busy.set(false);
    }
  }

  async loadComments(page: number): Promise<void> {
    const id = Number(this.id());
    try {
      const p = await this.tickets.comments(id, page);
      const items = page === 0 ? p.items : [...this.comments().items, ...p.items];
      this.comments.set({ items, page: p.page, totalPages: p.totalPages, error: null });
    } catch (e) {
      this.listFailed(e, (error) => this.comments.set({ items: [], page: 0, totalPages: 0, error }));
    }
  }

  async loadHistory(page: number): Promise<void> {
    const id = Number(this.id());
    try {
      const p = await this.tickets.history(id, page);
      const items = page === 0 ? p.items : [...this.history().items, ...p.items];
      this.history.set({ items, page: p.page, totalPages: p.totalPages, error: null });
    } catch (e) {
      this.listFailed(e, (error) => this.history.set({ items: [], page: 0, totalPages: 0, error }));
    }
  }

  // 404 przy komentarzach lub historii oznacza, że zgłoszenie przestało być widoczne (np. zmiana przydziału).
  private listFailed(e: unknown, setError: (message: string) => void): void {
    const ui = describeError(e);
    if (ui.status === 404) {
      this.gone.set(true);
      this.ticket.set(null);
    } else {
      setError(ui.message);
    }
  }

  // Po własnej zmianie wczytujemy komentarze i historię do ostatniej strony, żeby nowy wpis był widoczny.
  private async loadAll(): Promise<void> {
    const loadToEnd = async (load: (page: number) => Promise<void>, state: () => Loaded<unknown>) => {
      await load(0);
      while (!state().error && !this.gone() && state().page + 1 < state().totalPages) {
        await load(state().page + 1);
      }
    };
    await Promise.all([
      loadToEnd((p) => this.loadComments(p), () => this.comments()),
      loadToEnd((p) => this.loadHistory(p), () => this.history()),
    ]);
  }

  private async reload(): Promise<void> {
    try {
      this.ticket.set(await this.tickets.get(Number(this.id())));
      this.gone.set(false);
    } catch (e) {
      const ui = describeError(e);
      if (ui.status === 404 || ui.code === 'VALIDATION_ERROR') {
        this.gone.set(true); // Ten sam widok dla zgłoszenia nieistniejącego i cudzego.
        this.ticket.set(null);
      } else {
        this.showMessage(ui.message, true);
      }
      return;
    }
    await Promise.all([this.loadComments(0), this.loadHistory(0)]);
  }

  private async run(operation: () => Promise<TicketView>): Promise<void> {
    const current = this.ticket();
    if (!current) {
      return;
    }
    this.busy.set(true);
    const outcome = await performAction(this.tickets, current, operation);
    this.busy.set(false);
    if (outcome.ok) {
      this.dialog.set(null);
      this.ticket.set(outcome.ticket);
      await this.loadAll(); // Po rozwiązaniu dochodzi komentarz z opisem rozwiązania.
      this.showMessage('Zapisano zmianę zgłoszenia.', false); // Komunikat dopiero po odświeżeniu komentarzy i historii.
      return;
    }
    if (this.dialog() && Object.keys(outcome.fields).length > 0) {
      this.dialogFields.set(outcome.fields);
      this.dialogError.set(outcome.message);
      return;
    }
    if (!outcome.ticket) {
      this.dialog.set(null);
      this.gone.set(true);
      this.ticket.set(null);
      this.showMessage(outcome.message, true);
      return;
    }
    this.ticket.set(outcome.ticket);
    await this.loadAll();
    const stillAllowed = this.dialog() !== null && this.actions().includes(this.dialog()!);
    if (stillAllowed) {
      this.dialogError.set(outcome.message); // Okno zostaje otwarte z wpisanym tekstem.
    } else {
      this.dialog.set(null);
      this.showMessage(outcome.message, true);
    }
  }

  private showMessage(message: string | null, isError: boolean): void {
    this.messageIsError.set(isError);
    this.message.set(message);
  }
}
