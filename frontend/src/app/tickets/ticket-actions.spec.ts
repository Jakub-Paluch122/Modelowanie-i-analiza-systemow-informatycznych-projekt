import { SessionUser } from '../core/models';
import { availableActions } from './ticket-actions';
import { TicketStatus, TicketView } from './ticket.models';

const reporter: SessionUser = { id: 1, login: 'reporter1', displayName: 'R1', role: 'REPORTER' };
const otherReporter: SessionUser = { id: 2, login: 'reporter2', displayName: 'R2', role: 'REPORTER' };
const tech: SessionUser = { id: 3, login: 'tech1', displayName: 'T1', role: 'TECHNICIAN' };
const otherTech: SessionUser = { id: 4, login: 'tech2', displayName: 'T2', role: 'TECHNICIAN' };
const admin: SessionUser = { id: 6, login: 'admin1', displayName: 'A', role: 'ADMIN' };

function ticket(status: TicketStatus): TicketView {
  return {
    id: 101, title: 'Drukarka nie drukuje', description: 'Opis', categoryId: 1, categoryName: 'Sprzęt',
    reporterId: 1, reporterName: 'R1', assigneeId: status === 'NEW' ? null : 3, assigneeName: status === 'NEW' ? null : 'T1',
    status, priority: 'NORMAL', closeReason: status === 'CLOSED' ? 'RESOLVED' : null, version: 1,
    createdAt: '2026-11-21T10:00:00Z', updatedAt: '2026-11-21T10:00:00Z',
  };
}

// Oczekiwane działania dla każdej roli i każdego statusu zgłoszenia.
describe('macierz działań według roli i statusu', () => {
  const cases: [string, SessionUser, TicketStatus, string[]][] = [
    ['zgłaszający, własne nowe', reporter, 'NEW', ['cancel', 'comment']],
    ['zgłaszający, własne przyjęte', reporter, 'ACCEPTED', ['comment']],
    ['zgłaszający, własne w realizacji', reporter, 'IN_PROGRESS', ['comment']],
    ['zgłaszający, własne zamknięte', reporter, 'CLOSED', []],
    ['zgłaszający, cudze', otherReporter, 'NEW', []],
    ['serwisant, nowe', tech, 'NEW', ['accept']],
    ['serwisant przydzielony, przyjęte', tech, 'ACCEPTED', ['start', 'priority', 'comment']],
    ['serwisant przydzielony, w realizacji', tech, 'IN_PROGRESS', ['resolve', 'priority', 'comment']],
    ['serwisant przydzielony, zamknięte', tech, 'CLOSED', []],
    ['inny serwisant, przyjęte', otherTech, 'ACCEPTED', []],
    ['administrator, nowe', admin, 'NEW', ['assign', 'reject', 'priority', 'comment']],
    ['administrator, przyjęte', admin, 'ACCEPTED', ['assign', 'reject', 'priority', 'comment']],
    ['administrator, w realizacji', admin, 'IN_PROGRESS', ['assign', 'priority', 'comment']],
    ['administrator, zamknięte', admin, 'CLOSED', []],
  ];
  for (const [name, user, status, expected] of cases) {
    it(name, () => expect(availableActions(user, ticket(status))).toEqual(expected));
  }

  it('bez zalogowanego użytkownika nie ma działań', () => {
    expect(availableActions(null, ticket('NEW'))).toEqual([]);
  });
});
