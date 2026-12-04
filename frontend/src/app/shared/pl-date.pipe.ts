import { Pipe, PipeTransform } from '@angular/core';

const FORMAT = new Intl.DateTimeFormat('pl-PL', {
  timeZone: 'Europe/Warsaw',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

// Czas z API (UTC) pokazany w czasie polskim jako DD.MM.RRRR GG:MM.
export function formatPlDate(value: string | null | undefined): string {
  if (!value) {
    return '';
  }
  const parts = Object.fromEntries(FORMAT.formatToParts(new Date(value)).map((p) => [p.type, p.value]));
  return `${parts['day']}.${parts['month']}.${parts['year']} ${parts['hour']}:${parts['minute']}`;
}

@Pipe({ name: 'plDate' })
export class PlDatePipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    return formatPlDate(value);
  }
}
