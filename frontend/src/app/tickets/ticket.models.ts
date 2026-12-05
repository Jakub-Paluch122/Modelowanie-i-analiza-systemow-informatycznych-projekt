export type TicketStatus = 'NEW' | 'ACCEPTED' | 'IN_PROGRESS' | 'CLOSED';
export type Priority = 'LOW' | 'NORMAL' | 'HIGH';
export type CloseReason = 'RESOLVED' | 'CANCELLED' | 'REJECTED';
export type HistoryType = 'CREATED' | 'STATUS_CHANGED' | 'ASSIGNEE_CHANGED' | 'PRIORITY_CHANGED';

export const STATUSES: TicketStatus[] = ['NEW', 'ACCEPTED', 'IN_PROGRESS', 'CLOSED'];
export const PRIORITIES: Priority[] = ['HIGH', 'NORMAL', 'LOW'];

export const STATUS_LABELS: Record<TicketStatus, string> = {
  NEW: 'Nowe',
  ACCEPTED: 'Przyjęte',
  IN_PROGRESS: 'W realizacji',
  CLOSED: 'Zamknięte',
};
export const PRIORITY_LABELS: Record<Priority, string> = { LOW: 'Niski', NORMAL: 'Normalny', HIGH: 'Wysoki' };
export const CLOSE_REASON_LABELS: Record<CloseReason, string> = {
  RESOLVED: 'rozwiązane',
  CANCELLED: 'anulowane',
  REJECTED: 'odrzucone',
};

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface TicketView {
  id: number;
  title: string;
  description: string;
  categoryId: number;
  categoryName: string;
  reporterId: number;
  reporterName: string;
  assigneeId: number | null;
  assigneeName: string | null;
  status: TicketStatus;
  priority: Priority;
  closeReason: CloseReason | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryView {
  id: number;
  name: string;
  active: boolean;
  version: number;
}

export interface TechnicianView {
  id: number;
  displayName: string;
}

export interface CommentView {
  id: number;
  ticketId: number;
  authorId: number;
  authorName: string;
  content: string;
  createdAt: string;
}

export interface HistoryView {
  id: number;
  ticketId: number;
  actorId: number;
  actorName: string;
  type: HistoryType;
  oldStatus: TicketStatus | null;
  newStatus: TicketStatus | null;
  oldPriority: Priority | null;
  newPriority: Priority | null;
  oldAssigneeId: number | null;
  newAssigneeId: number | null;
  oldAssigneeName?: string | null;
  newAssigneeName?: string | null;
  closeReason: CloseReason | null;
  reason: string | null;
  createdAt: string;
}

export interface TicketFilters {
  status?: TicketStatus | null;
  categoryId?: number | null;
  priority?: Priority | null;
  assigneeId?: number | null;
}

// Status z powodem zamknięcia, np. „Zamknięte · rozwiązane”.
export function statusText(ticket: Pick<TicketView, 'status' | 'closeReason'>): string {
  const base = STATUS_LABELS[ticket.status];
  return ticket.status === 'CLOSED' && ticket.closeReason ? `${base} · ${CLOSE_REASON_LABELS[ticket.closeReason]}` : base;
}

// Numer zgłoszenia do wyświetlenia, np. ZS-0006; w adresach i API zostaje sam identyfikator.
export function ticketNo(id: number): string {
  return `ZS-${String(id).padStart(4, '0')}`;
}

// Etapy na pasku postępu w szczegółach; zgłoszenie zamknięte ma wszystkie etapy za sobą.
export function stageOf(status: TicketStatus, stage: TicketStatus): 'done' | 'current' | 'todo' {
  const now = STATUSES.indexOf(status);
  const at = STATUSES.indexOf(stage);
  return at < now ? 'done' : at === now ? 'current' : 'todo';
}

export function historyText(entry: HistoryView): string {
  switch (entry.type) {
    case 'CREATED':
      return `Utworzenie: ${label(STATUS_LABELS, entry.newStatus)}, priorytet ${label(PRIORITY_LABELS, entry.newPriority).toLowerCase()}`;
    case 'STATUS_CHANGED': {
      let text = `Status: ${label(STATUS_LABELS, entry.oldStatus)} → ${label(STATUS_LABELS, entry.newStatus)}`;
      if (entry.closeReason) {
        text += ` (${CLOSE_REASON_LABELS[entry.closeReason]})`;
      }
      return entry.reason ? `${text}; uzasadnienie: ${entry.reason}` : text;
    }
    case 'ASSIGNEE_CHANGED':
      return entry.newAssigneeName || entry.oldAssigneeName
        ? `Przydział: ${entry.oldAssigneeName ?? '-'} → ${entry.newAssigneeName ?? '-'}`
        : 'Zmieniono przydzielonego serwisanta';
    case 'PRIORITY_CHANGED':
      return `Priorytet: ${label(PRIORITY_LABELS, entry.oldPriority)} → ${label(PRIORITY_LABELS, entry.newPriority)}`;
  }
}

function label<K extends string>(labels: Record<K, string>, value: K | null): string {
  return value ? labels[value] : '-';
}
