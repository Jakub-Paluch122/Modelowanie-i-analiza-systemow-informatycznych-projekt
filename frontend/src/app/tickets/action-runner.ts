import { describeError } from '../core/api-error';
import { TicketView } from './ticket.models';
import { TicketsService } from './tickets.service';

export interface ActionOutcome {
  ok: boolean;
  ticket: TicketView | null; // Aktualny stan po operacji albo po ponownym odczycie; null, gdy zgłoszenie jest niedostępne.
  message: string | null;
  fields: Record<string, string>;
}

const GONE = 'Zgłoszenie nie istnieje albo nie masz do niego dostępu.';

// Wykonuje operację procesu i ujednolica reakcję na błędy:
// błąd walidacji zostaje w formularzu, a po pozostałych błędach odczytujemy aktualny stan zgłoszenia.
export async function performAction(tickets: TicketsService, current: TicketView, operation: () => Promise<TicketView>): Promise<ActionOutcome> {
  try {
    return { ok: true, ticket: await operation(), message: null, fields: {} };
  } catch (error) {
    const ui = describeError(error);
    if (ui.code === 'VALIDATION_ERROR' || ui.status === 401 || ui.status === 0) {
      return { ok: false, ticket: current, message: ui.message, fields: ui.fields };
    }
    try {
      const fresh = await tickets.get(current.id);
      return { ok: false, ticket: fresh, message: ui.message, fields: {} };
    } catch (readError) {
      const gone = describeError(readError).status === 404;
      return { ok: false, ticket: gone ? null : current, message: gone ? GONE : ui.message, fields: {} };
    }
  }
}
