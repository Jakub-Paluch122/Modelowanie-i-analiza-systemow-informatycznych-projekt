// Dane do pomiaru WN-16: uzupełnia lokalną bazę do około 500 zgłoszeń przez API (fikcyjne dane z oznaczeniem [WN-16]).
// Część zgłoszeń przechodzi przez proces, żeby listy i szczegóły miały realistyczną zawartość.
import { apiSession, demoPassword } from './przegladarka.mjs';

const [envPath = '../infra/.env', target = '500'] = process.argv.slice(2);
const PASSWORD = demoPassword(envPath);
const TARGET = Number(target);

const PROBLEMS = [
  'Drukarka nie pobiera papieru', 'Monitor nie włącza się', 'Brak dostępu do folderu wspólnego', 'Program księgowy się zawiesza',
  'Nie działa skaner', 'Wolne działanie komputera', 'Brak połączenia z siecią Wi-Fi', 'Klawiatura nie reaguje',
  'Błąd przy logowaniu do poczty', 'Projektor nie wykrywa laptopa', 'Aktualizacja systemu się nie kończy', 'Telefon stacjonarny bez sygnału',
];

const admin = await apiSession('admin1', PASSWORD);
const reporters = [await apiSession('reporter1', PASSWORD), await apiSession('reporter2', PASSWORD)];
const techs = [await apiSession('tech1', PASSWORD), await apiSession('tech2', PASSWORD)];
const categories = (await admin('GET', '/categories?page=0')).body.items.map((c) => c.id);
const before = (await admin('GET', '/tickets?page=0')).body.totalItems;
const toCreate = Math.max(0, TARGET - before);
console.log(`Zgłoszeń w bazie: ${before}, do utworzenia: ${toCreate}`);

let created = 0, accepted = 0, started = 0, resolved = 0, comments = 0, priorities = 0;
for (let i = 0; i < toCreate; i++) {
  const reporter = reporters[i % 2];
  const title = `[WN-16] ${PROBLEMS[i % PROBLEMS.length]} ${String(i + 1).padStart(3, '0')}`;
  const res = await reporter('POST', '/tickets', {
    title, description: 'Fikcyjne zgłoszenie wygenerowane do pomiaru wydajności list i szczegółów (WN-16).', categoryId: categories[i % categories.length],
  });
  if (res.status !== 201) throw new Error(`Tworzenie zgłoszenia: ${res.status}`);
  created++;
  let t = res.body;
  // Mniej więcej co trzecie zgłoszenie przechodzi dalej przez proces.
  if (i % 3 !== 0) continue;
  const tech = techs[i % 2];
  t = (await tech('POST', `/tickets/${t.id}/accept`, { version: t.version })).body; accepted++;
  await tech('POST', `/tickets/${t.id}/comments`, { content: 'Przyjmuję zgłoszenie, sprawdzę na miejscu.' }); comments++;
  await reporter('POST', `/tickets/${t.id}/comments`, { content: 'Dziękuję, będę w pokoju do 15:00.' }); comments++;
  if (i % 9 === 0) { t = (await admin('PATCH', `/tickets/${t.id}/priority`, { priority: 'HIGH', version: t.version })).body; priorities++; }
  if (i % 6 !== 0) continue;
  t = (await tech('POST', `/tickets/${t.id}/start`, { version: t.version })).body; started++;
  if (i % 12 !== 0) continue;
  t = (await tech('POST', `/tickets/${t.id}/resolve`, { resolution: 'Usterkę usunięto, sprzęt działa poprawnie.', version: t.version })).body; resolved++;
}
const after = (await admin('GET', '/tickets?page=0')).body.totalItems;
console.log(`Utworzono ${created}, przyjęto ${accepted}, rozpoczęto ${started}, rozwiązano ${resolved}, komentarzy ${comments}, zmian priorytetu ${priorities}.`);
console.log(`Zgłoszeń w bazie po uzupełnieniu: ${after}`);
