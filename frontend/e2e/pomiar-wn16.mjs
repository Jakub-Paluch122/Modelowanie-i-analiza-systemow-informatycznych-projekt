// Pomiar WN-16: czas wyświetlenia listy i szczegółów zgłoszenia przy około 500 zgłoszeniach w bazie.
// Czas liczy przeglądarka (performance.now od początku nawigacji) do chwili pojawienia się danych na ekranie,
// czyli razem: pobranie aplikacji, start Angulara, sprawdzenie sesji i zapytania API.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { apiSession, demoPassword, openBrowser } from './przegladarka.mjs';

const [envPath = '../infra/.env', outDir = 'e2e-wyniki/wn16', runsArg = '5'] = process.argv.slice(2);
const PASSWORD = demoPassword(envPath);
const RUNS = Number(runsArg);
const LIMIT_MS = 2000;

// Obserwator zapisuje, kiedy na stronie pierwszy raz pojawiły się wiersze listy lub elementy szczegółów.
const OBSERVER = `
  window.__seen = {};
  const marks = { list: 'tbody tr', empty: '.empty', details: '.meta dd', history: '.timeline li', comments: '.comment' };
  const check = () => { for (const [k, s] of Object.entries(marks)) if (!window.__seen[k] && document.querySelector(s)) window.__seen[k] = performance.now(); };
  new MutationObserver(check).observe(document, { childList: true, subtree: true });
`;

const b = await openBrowser(outDir, 9343);
await b.cdp('Page.addScriptToEvaluateOnNewDocument', { source: OBSERVER });
const results = [];

async function measure(name, path, readyKeys) {
  const times = [];
  for (let i = 0; i < RUNS; i++) {
    await b.cdp('Page.navigate', { url: (process.env.MASI_WEB_URL ?? 'http://127.0.0.1:8080') + path });
    await b.waitFor(`window.__seen && ${readyKeys.map((k) => `window.__seen.${k}`).join(' && ')}`, name, 15000);
    await b.idle();
    const seen = await b.js('JSON.stringify(window.__seen)');
    const api = await b.js(`JSON.stringify(performance.getEntriesByType('resource').filter((e) => e.name.includes('/api/v1/'))
      .map((e) => ({ url: e.name.replace(location.origin, ''), ms: Math.round(e.duration) })))`);
    const ready = Math.max(...readyKeys.map((k) => JSON.parse(seen)[k]));
    times.push({ ms: Math.round(ready), api: JSON.parse(api) });
    if (i === 0) await b.shot(name.replace(/[^a-z0-9]+/gi, '-').toLowerCase());
  }
  const sorted = times.map((t) => t.ms).sort((x, y) => x - y);
  const median = sorted[Math.floor(sorted.length / 2)];
  const row = { name, path, cold: times[0].ms, median, max: sorted[sorted.length - 1], ok: sorted[sorted.length - 1] < LIMIT_MS, api: times[times.length - 1].api };
  results.push(row);
  console.log(`${row.ok ? 'OK  ' : 'BŁĄD'} ${name}: zimny ${row.cold} ms, mediana ${median} ms, maks. ${row.max} ms`);
}

try {
  const admin = await apiSession('admin1', PASSWORD);
  const total = (await admin('GET', '/tickets?page=0')).body.totalItems;
  const resolved = (await admin('GET', '/tickets?page=0&status=CLOSED')).body.items.find((t) => t.title.startsWith('[WN-16]') && t.closeReason === 'RESOLVED');
  console.log(`Zgłoszeń w bazie: ${total}`);

  await b.go('/logowanie');
  await b.login('reporter1', PASSWORD);
  await b.waitFor('location.pathname === "/moje-zgloszenia"', 'logowanie reporter1');
  await measure('Lista zgłaszającego (S2)', '/moje-zgloszenia', ['list']);
  await b.logout();
  await b.login('tech1', PASSWORD);
  await b.waitFor('location.pathname === "/kolejka"', 'logowanie tech1');
  await measure('Kolejka serwisanta (S4)', '/kolejka', ['list']);
  await b.logout();
  await b.login('admin1', PASSWORD);
  await b.waitFor('location.pathname === "/zgloszenia"', 'logowanie admin1');
  await measure('Lista administratora (S6)', '/zgloszenia', ['list']);
  await measure('Szczegóły zgłoszenia z komentarzami i historią (S5)', `/zgloszenie/${resolved.id}`, ['details', 'history', 'comments']);

  const report = { date: new Date().toISOString(), totalTickets: total, runs: RUNS, limitMs: LIMIT_MS, results };
  writeFileSync(join(outDir, 'pomiar.json'), JSON.stringify(report, null, 2));
  for (const r of results) b.check(`WN-16: ${r.name} poniżej ${LIMIT_MS} ms`, r.ok, `maks. ${r.max} ms`);
} catch (e) {
  b.check('Przebieg pomiaru', false, e.message);
  await b.shot('blad').catch(() => {});
} finally {
  process.exit((await b.finish()) ? 1 : 0);
}
