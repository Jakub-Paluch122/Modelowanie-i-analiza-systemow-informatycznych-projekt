import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { describeError } from '../core/api-error';
import { AuthService } from '../core/auth.service';
import { homeFor } from '../core/guards';
import { PlDatePipe } from '../shared/pl-date.pipe';
import { initials } from '../shared/initials';
import { textLength } from '../shared/text-length';
import { ActionDialog, DialogAction, DialogResult } from './action-dialog';
import { performAction } from './action-runner';
import { ACTION_LABELS, TicketAction, assignLabel, availableActions } from './ticket-actions';
import { CommentView, HistoryView, PRIORITY_LABELS, TechnicianView, TicketView, historyText, statusText } from './ticket.models';
import { TicketsService } from './tickets.service';

interface Loaded<T> {
  items: T[];
  page: number;
  totalPages: number;
  error: string | null; // Komunikat, gdy listy nie udało się wczytać.
}

const COMMENT_MAX = 2000;

@Component({
  selector: 'app-ticket-details-page',
  imports: [FormsModule, RouterLink, PlDatePipe, ActionDialog],
  template: `
    <a class="back" [routerLink]="backLink()">‹ Wróć do listy</a>
    @if (message()) {
      <p class="banner" [class.error]="messageIsError()" role="status">{{ message() }}</p>
    }
    @if (gone()) {
      <div class="card gone">
        <h1>Zgłoszenie niedostępne</h1>
        <p class="muted">Zgłoszenie nie istnieje albo nie masz do niego dostępu.</p>
      </div>
    } @else if (ticket(); as t) {
      <section class="card header">
        <div class="title-row">
          <div>
            <span class="ticket-no">Zgłoszenie #{{ t.id }}</span>
            <h1>{{ t.title }}</h1>
          </div>
          <div class="chips">
            <span class="badge" [attr.data-status]="t.status">{{ statusText(t) }}</span>
            <span class="prio" [attr.data-priority]="t.priority">Priorytet: {{ priorityLabels[t.priority] }}</span>
          </div>
        </div>
        <dl class="meta">
          <div><dt>Kategoria</dt><dd>{{ t.categoryName }}</dd></div>
          <div><dt>Zgłaszający</dt><dd>{{ t.reporterName }}</dd></div>
          <div><dt>Serwisant</dt><dd class="assignee" [class.muted]="!t.assigneeName">{{ t.assigneeName ?? 'nieprzydzielony' }}</dd></div>
          <div><dt>Utworzono</dt><dd>{{ t.createdAt | plDate }}</dd></div>
          <div><dt>Zmieniono</dt><dd>{{ t.updatedAt | plDate }}</dd></div>
        </dl>
        <p class="description">{{ t.description }}</p>
      </section>

      <div class="columns">
        <section class="card comments">
          <h2>Komentarze</h2>
          @if (comments().error) {
            <p class="muted">Nie udało się wczytać komentarzy. {{ comments().error }}</p>
          } @else {
            @for (c of comments().items; track c.id) {
              <div class="comment" [class.own]="c.authorId === currentUserId()">
                <span class="avatar" aria-hidden="true">{{ initialsOf(c.authorName) }}</span>
                <div class="bubble">
                  <div class="comment-meta"><strong>{{ c.authorName }}</strong> · {{ c.createdAt | plDate }}</div>
                  <div class="description">{{ c.content }}</div>
                </div>
              </div>
            } @empty {
              <p class="muted">Brak komentarzy.</p>
            }
            @if (comments().page + 1 < comments().totalPages) {
              <button type="button" class="small" (click)="loadComments(comments().page + 1)">Pokaż dalsze komentarze</button>
            }
          }
          @if (can('comment')) {
            <form class="comment-form" (ngSubmit)="addComment()" novalidate>
              <label for="comment" class="visually-hidden">Treść komentarza</label>
              <textarea id="comment" name="comment" rows="3" placeholder="Napisz komentarz (1-${COMMENT_MAX} znaków)" [(ngModel)]="commentText"
                [class.invalid]="!!commentError()"></textarea>
              <div class="counter">{{ textLength(commentText()) }} / ${COMMENT_MAX}</div>
              @if (commentError()) { <p class="field-error">{{ commentError() }}</p> }
              <div class="comment-actions"><button type="submit" class="primary small" [disabled]="busy()">Dodaj komentarz</button></div>
            </form>
          }
        </section>

        <div class="side">
          @if (actions().length > 0) {
            <section class="card">
              <h2>Działania</h2>
              <div class="action-buttons">
                @for (a of panelActions(); track a) {
                  <button type="button" [class.primary]="a === primaryAction()" [class.danger]="a === 'reject' || a === 'cancel'" [disabled]="busy()" (click)="startAction(a)">{{ actionLabel(a) }}</button>
                }
              </div>
            </section>
          }
          <section class="card">
            <h2>Historia</h2>
            @if (history().error) {
              <p class="muted">Nie udało się wczytać historii. {{ history().error }}</p>
            } @else {
              <ol class="timeline">
                @for (h of history().items; track h.id) {
                  <li>
                    <div class="event">{{ historyText(h) }}</div>
                    <div class="when">{{ h.createdAt | plDate }} · {{ h.actorName }}</div>
                  </li>
                } @empty {
                  <li class="muted">Brak wpisów.</li>
                }
              </ol>
              @if (history().page + 1 < history().totalPages) {
                <button type="button" class="small" (click)="loadHistory(history().page + 1)">Pokaż dalsze wpisy</button>
              }
            }
          </section>
        </div>
      </div>
    } @else {
      <p class="muted">Wczytywanie…</p>
    }

    @if (dialog(); as d) {
      <app-action-dialog [action]="d" [ticket]="ticket()!" [technicians]="technicians()" [busy]="busy()"
        [serverError]="dialogError()" [serverFields]="dialogFields()" (confirmed)="confirmDialog($event)" (closed)="dialog.set(null)" />
    }
  `,
  styles: `
    .back { display: inline-block; margin-bottom: 14px; color: var(--muted); font-weight: 600; font-size: 14px; }
    .back:hover { color: var(--primary); text-decoration: none; }
    .header { margin-bottom: 18px; }
    .title-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 14px; flex-wrap: wrap; }
    .ticket-no { color: var(--muted); font-size: 13px; font-weight: 600; }
    .title-row h1 { margin-top: 2px; overflow-wrap: anywhere; }
    .chips { display: flex; gap: 8px; flex-wrap: wrap; }
    .meta { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px 20px; margin: 18px 0 0; padding: 16px 0 0; border-top: 1px solid var(--border); }
    .meta dt { color: var(--muted); font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; }
    .meta dd { margin: 2px 0 0; font-weight: 600; }
    .description { white-space: pre-wrap; overflow-wrap: anywhere; }
    .header .description { margin: 16px 0 0; padding: 14px 16px; background: var(--surface-2); border-radius: 10px; }
    .columns { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); gap: 18px; align-items: start; }
    .side { display: flex; flex-direction: column; gap: 18px; }
    .comment { display: flex; gap: 10px; margin-bottom: 14px; }
    .comment .bubble { background: var(--surface-2); border: 1px solid var(--border); border-radius: 4px 12px 12px 12px; padding: 9px 13px; max-width: 85%; }
    .comment.own { flex-direction: row-reverse; }
    .comment.own .bubble { background: var(--primary-soft); border-color: var(--primary-soft-border); border-radius: 12px 4px 12px 12px; }
    .comment-meta { color: var(--muted); font-size: 12.5px; margin-bottom: 2px; }
    .comment-meta strong { color: var(--text); font-weight: 600; }
    .comment-form { margin-top: 16px; padding-top: 16px; border-top: 1px solid var(--border); }
    .counter { text-align: right; color: var(--muted); font-size: 12.5px; margin-top: 4px; }
    .comment-actions { display: flex; justify-content: flex-end; margin-top: 8px; }
    .action-buttons { display: flex; flex-direction: column; gap: 8px; }
    .action-buttons button { width: 100%; }
    .timeline { list-style: none; margin: 0; padding: 0 0 0 18px; position: relative; }
    .timeline::before { content: ""; position: absolute; left: 5px; top: 6px; bottom: 6px; width: 2px; background: var(--border); }
    .timeline li { position: relative; padding: 0 0 14px 6px; }
    .timeline li::before { content: ""; position: absolute; left: -18px; top: 5px; width: 10px; height: 10px; border-radius: 50%; background: var(--surface); border: 2px solid var(--primary); }
    .event { font-weight: 600; font-size: 14px; }
    .when { color: var(--muted); font-size: 12.5px; }
    .gone { text-align: center; padding: 40px 20px; }
    .gone p { margin: 8px 0 0; }
    @media (max-width: 900px) { .columns { grid-template-columns: 1fr; } }
  `,
})
export class TicketDetailsPage implements OnInit {
  readonly id = input.required<string>();

  private readonly tickets = inject(TicketsService);
  private readonly auth = inject(AuthService);

  protected readonly priorityLabels = PRIORITY_LABELS;
  protected readonly statusText = statusText;
  protected readonly historyText = historyText;
  protected readonly initialsOf = initials;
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

  async ngOnInit(): Promise<void> {
    await this.reload();
    if (this.auth.user()?.role === 'ADMIN') {
      this.tickets.technicians().then((list) => this.technicians.set(list)).catch(() => undefined);
    }
  }

  protected can(action: TicketAction): boolean {
    return this.actions().includes(action);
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
