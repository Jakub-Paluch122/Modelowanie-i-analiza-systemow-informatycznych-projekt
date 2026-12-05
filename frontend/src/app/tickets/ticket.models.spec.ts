import { formatPlDate } from '../shared/pl-date.pipe';
import { HistoryView, historyText, stageOf, statusText, ticketNo } from './ticket.models';

const entry = (fields: Partial<HistoryView>): HistoryView => ({
  id: 1, ticketId: 101, actorId: 3, actorName: 'T1', type: 'CREATED', oldStatus: null, newStatus: null,
  oldPriority: null, newPriority: null, oldAssigneeId: null, newAssigneeId: null, closeReason: null, reason: null,
  createdAt: '2026-11-21T10:00:00Z', ...fields,
});

describe('teksty zgłoszeń', () => {
  it('status zamknięty pokazuje powód zamknięcia', () => {
    expect(statusText({ status: 'CLOSED', closeReason: 'CANCELLED' })).toBe('Zamknięte · anulowane');
    expect(statusText({ status: 'IN_PROGRESS', closeReason: null })).toBe('W realizacji');
  });

  it('numer zgłoszenia ma prefiks ZS i co najmniej cztery cyfry', () => {
    expect(ticketNo(6)).toBe('ZS-0006');
    expect(ticketNo(12345)).toBe('ZS-12345');
  });

  it('etapy przed bieżącym statusem są zakończone', () => {
    expect(stageOf('ACCEPTED', 'NEW')).toBe('done');
    expect(stageOf('ACCEPTED', 'ACCEPTED')).toBe('current');
    expect(stageOf('ACCEPTED', 'CLOSED')).toBe('todo');
    expect(stageOf('CLOSED', 'IN_PROGRESS')).toBe('done');
  });

  it('opisuje wpisy historii', () => {
    expect(historyText(entry({ type: 'CREATED', newStatus: 'NEW', newPriority: 'NORMAL' }))).toBe('Utworzenie: Nowe, priorytet normalny');
    expect(historyText(entry({ type: 'STATUS_CHANGED', oldStatus: 'NEW', newStatus: 'CLOSED', closeReason: 'REJECTED', reason: 'Duplikat' })))
      .toBe('Status: Nowe → Zamknięte (odrzucone); uzasadnienie: Duplikat');
    expect(historyText(entry({ type: 'PRIORITY_CHANGED', oldPriority: 'NORMAL', newPriority: 'HIGH' }))).toBe('Priorytet: Normalny → Wysoki');
  });

  it('przydział pokazuje nazwiska serwisantów, a bez nich ogólny opis', () => {
    expect(historyText(entry({ type: 'ASSIGNEE_CHANGED', newAssigneeId: 3, newAssigneeName: 'Serwisant demo 1' })))
      .toBe('Przydział: - → Serwisant demo 1');
    expect(historyText(entry({ type: 'ASSIGNEE_CHANGED', newAssigneeId: 3 }))).toBe('Zmieniono przydzielonego serwisanta');
  });
});

describe('daty w czasie polskim', () => {
  it('zamienia UTC na czas zimowy i letni w Polsce', () => {
    expect(formatPlDate('2026-11-21T10:05:00Z')).toBe('21.11.2026 11:05');
    expect(formatPlDate('2026-07-01T22:30:00Z')).toBe('02.07.2026 00:30');
  });

  it('pusta wartość daje pusty tekst', () => {
    expect(formatPlDate(null)).toBe('');
  });
});
