import { SessionUser } from '../core/models';
import { TicketView } from './ticket.models';

export type TicketAction = 'accept' | 'assign' | 'start' | 'resolve' | 'cancel' | 'reject' | 'priority' | 'comment';

export const ACTION_LABELS: Record<TicketAction, string> = {
  accept: 'Przyjmij',
  assign: 'Przydziel',
  start: 'Rozpocznij realizację',
  resolve: 'Rozwiąż',
  cancel: 'Anuluj zgłoszenie',
  reject: 'Odrzuć',
  priority: 'Zmień priorytet',
  comment: 'Dodaj komentarz',
};

// Działania dostępne w szczegółach zgłoszenia według roli, statusu i przypisania.
// Ukrycie przycisku jest tylko wygodą: uprawnienia i stan sprawdza backend.
export function availableActions(user: SessionUser | null, t: TicketView): TicketAction[] {
  if (!user || t.status === 'CLOSED') {
    return [];
  }
  switch (user.role) {
    case 'REPORTER':
      if (t.reporterId !== user.id) {
        return [];
      }
      return t.status === 'NEW' ? ['cancel', 'comment'] : ['comment'];
    case 'TECHNICIAN':
      if (t.status === 'NEW') {
        return ['accept'];
      }
      if (t.assigneeId !== user.id) {
        return [];
      }
      return t.status === 'ACCEPTED' ? ['start', 'priority', 'comment'] : ['resolve', 'priority', 'comment'];
    case 'ADMIN':
      return t.status === 'IN_PROGRESS'
        ? ['assign', 'priority', 'comment']
        : ['assign', 'reject', 'priority', 'comment'];
  }
}

// Dla zgłoszenia już przydzielonego ta sama operacja zmienia tylko serwisanta.
export function assignLabel(t: TicketView): string {
  return t.status === 'NEW' ? 'Przydziel' : 'Zmień serwisanta';
}
