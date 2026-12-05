// Próba w przeglądarce na rzeczywistym API: listy, formularz, szczegóły, wszystkie operacje procesu,
// komentarze, historia, przydział, odrzucenie i konflikt wersji.
import { apiSession, demoPassword, openBrowser } from './przegladarka.mjs';

const [envPath = '../infra/.env', outDir = 'e2e-wyniki/zgloszenia'] = process.argv.slice(2);
const PASSWORD = demoPassword(envPath);
const b = await openBrowser(outDir, 9334);
const { check, waitFor, go, path, text, shot, login, js, type, click } = b;
const stamp = new Date().toISOString().slice(0, 19).replace('T', ' ');
const has = (s) => `document.body.innerText.includes(${JSON.stringify(s)})`;
const priority = () => js('document.querySelector(".meta .prio")?.dataset.priority'); // Priorytet z panelu danych zgłoszenia.

async function createTicket(title) {
  await go('/nowe-zgloszenie');
  await waitFor('document.querySelectorAll("#categoryId option").length > 1', 'kategorie w formularzu');
  await type('#title', title);
  await b.selectByText('#categoryId', 'Sprzęt');
  await type('#description', 'W pokoju 12 drukarka nie pobiera papieru.');
  await js('document.querySelector("button[type=submit]").click()');
  await waitFor(`location.pathname.startsWith("/zgloszenie/") && ${has(title)}`, 'szczegóły zgłoszenia ' + title);
  return js('location.pathname');
}

async function dialogConfirm(textValue) {
  await waitFor('!!document.querySelector("dialog[open]")', 'okno dialogowe');
  if (textValue !== undefined) await type('dialog[open] textarea', textValue);
  await js('document.querySelector("dialog[open] button[type=submit]").click()');
}

const saved = async () => { await waitFor(`${has('Zapisano zmianę zgłoszenia')} && !document.querySelector("dialog[open]")`, 'zapis zmiany'); await b.idle(); };

try {
  // --- Zgłaszający: formularz, utworzenie, komentarz, anulowanie ---
  await go('/logowanie');
  await login('reporter1', PASSWORD);
  await waitFor('location.pathname === "/moje-zgloszenia" && !!document.querySelector("table, .empty")', 'lista zgłaszającego');
  check('Moje zgłoszenia: lista zgłaszającego się wczytuje', !!(await js('document.querySelector("table, .empty")')));

  await click('+ Nowe zgłoszenie');
  await waitFor('location.pathname === "/nowe-zgloszenie" && document.querySelectorAll("#categoryId option").length > 1', 'formularz');
  await type('#title', 'Druk');
  await js('document.querySelector("button[type=submit]").click()');
  const form1 = await text();
  check('Formularz: krótki tytuł i brak kategorii dają błędy przy polach, zgłoszenie nie powstaje',
    form1.includes('Tytuł musi mieć od 5 do 150 znaków.') && form1.includes('Wybierz kategorię.') && (await path()) === '/nowe-zgloszenie');
  await shot('01-formularz-bledy');

  const titleA = 'Drukarka A ' + stamp;
  const pathA = await createTicket(titleA);
  const idA = Number(pathA.split('/').pop());
  const detailsA = await text();
  check('Utworzenie: nowe zgłoszenie ma status „Nowe”, priorytet normalny i wpis „Utworzenie”',
    detailsA.includes('Nowe') && (await priority()) === 'NORMAL' && detailsA.includes('Utworzenie: Nowe, priorytet normalny'), pathA);
  check('Macierz: zgłaszający przy nowym zgłoszeniu ma „Anuluj zgłoszenie” i komentarz', detailsA.includes('Anuluj zgłoszenie') && await js('!!document.querySelector("#comment")'));

  await type('#comment', 'Drukarka stoi przy oknie.');
  await click('Dodaj komentarz');
  await waitFor(`${has('Drukarka stoi przy oknie.')} && document.querySelector("#comment").value === ""`, 'komentarz zgłaszającego');
  check('Komentarz: komentarz zgłaszającego jest widoczny z autorem', (await text()).includes('Konto demonstracyjne reporter1'));

  const titleB = 'Do anulowania ' + stamp;
  await createTicket(titleB);
  await click('Anuluj zgłoszenie');
  await dialogConfirm('Usterka sama ustąpiła.');
  await saved();
  const cancelled = await text();
  check('Anulowanie: zamyka zgłoszenie z powodem i uzasadnieniem w historii',
    cancelled.includes('Zamknięte · anulowane') && cancelled.includes('uzasadnienie: Usterka sama ustąpiła.') && !cancelled.includes('Anuluj zgłoszenie') && !(await js('!!document.querySelector("#comment")')));
  await shot('02-anulowane');

  await go('/moje-zgloszenia');
  await waitFor('!!document.querySelector("tbody")', 'lista po utworzeniu');
  check('Moje zgłoszenia: najnowsze zgłoszenie jest na górze listy', (await js('document.querySelector("tbody tr td:nth-child(2) a").innerText')) === titleB);
  await click('Zamknięte');
  await waitFor(`${has(titleB)} && !${has(titleA)}`, 'filtr statusu');
  check('Moje zgłoszenia: filtr statusu „Zamknięte” pokazuje tylko zamknięte zgłoszenia',
    await js('[...document.querySelectorAll("tbody tr .badge")].every((s) => s.dataset.status === "CLOSED")'));
  await shot('03-lista-zglaszajacego');

  await b.logout();
  await login('reporter2', PASSWORD);
  await waitFor('location.pathname === "/moje-zgloszenia"', 'logowanie reporter2');
  await go(pathA);
  await waitFor(has('Zgłoszenie niedostępne'), 'odmowa cudzego zgłoszenia');
  check('Cudze zgłoszenie: drugi zgłaszający dostaje „niedostępne”, bez danych zgłoszenia', !(await text()).includes(titleA));
  const titleR2 = 'Od drugiego zgłaszającego ' + stamp;
  await createTicket(titleR2);

  // --- Serwisant: kolejka, przyjęcie, komentarz, rozpoczęcie, priorytet, rozwiązanie ---
  await b.logout();
  await login('tech1', PASSWORD);
  await waitFor('location.pathname === "/kolejka" && !!document.querySelector("tbody")', 'kolejka');
  check('Kolejka: kolejka zawiera nowe zgłoszenie i przycisk „Przyjmij”', (await text()).includes(titleA) && (await text()).includes('Przyjmij'));
  check('Kolejka: pierwsza kolumna kolejki to priorytet', (await js('document.querySelector("thead th").textContent.trim()')) === 'Priorytet');
  await shot('04-kolejka');
  await js(`[...document.querySelectorAll("tbody tr")].find((r) => r.innerText.includes(${JSON.stringify(titleA)})).querySelector("button").click()`);
  await waitFor(`location.pathname === ${JSON.stringify(pathA)} && ${has('Przyjęte')}`, 'przyjęcie z kolejki');
  const accepted = await text();
  check('Przyjęcie: „Przyjmij” z kolejki przydziela zgłoszenie i otwiera szczegóły',
    (await js('document.querySelector(".assignee").textContent.trim()')) === 'Konto demonstracyjne tech1' && accepted.includes('Rozpocznij realizację'));
  check('Historia przydziału: pokazuje nazwisko przydzielonego serwisanta', accepted.includes('Przydział: - → Konto demonstracyjne tech1'));

  await type('#comment', 'Przyjdę po 13:00.');
  await click('Dodaj komentarz');
  await waitFor(has('Przyjdę po 13:00.'), 'komentarz serwisanta');
  await click('Rozpocznij realizację');
  await waitFor(`${has('W realizacji')} && ${has('Rozwiąż')}`, 'rozpoczęcie');
  check('Rozpoczęcie: zmienia status na „W realizacji”', (await js('document.querySelector(".header .badge").dataset.status')) === 'IN_PROGRESS');
  await click('Zmień priorytet');
  await waitFor('!!document.querySelector("dialog[open] select")', 'okno priorytetu');
  await b.selectByText('dialog[open] select', 'Wysoki');
  await dialogConfirm();
  await saved();
  check('Priorytet: zmiana priorytetu i wpis w historii', (await priority()) === 'HIGH' && (await text()).includes('Priorytet: Normalny → Wysoki'));

  await click('Rozwiąż');
  await dialogConfirm('');
  await waitFor('!!document.querySelector("dialog[open] .field-error")', 'błąd pustego opisu');
  check('Rozwiązanie: pusty opis rozwiązania jest zatrzymany w oknie', (await js('document.querySelector("dialog[open] .field-error").innerText')).includes('Wpisz od 1 do 2000 znaków.'));
  await dialogConfirm('Wymieniono rolkę podajnika.');
  await saved();
  const resolved = await text();
  check('Rozwiązanie: zamknięcie z powodem „rozwiązane”, opis jako komentarz, brak dalszych działań',
    resolved.includes('Zamknięte · rozwiązane') && resolved.includes('Wymieniono rolkę podajnika.') && !resolved.includes('Działania') && !(await js('!!document.querySelector("#comment")')));
  const historyOrder = ['Utworzenie', 'Status: Nowe → Przyjęte', 'Status: Przyjęte → W realizacji', 'Priorytet: Normalny → Wysoki', 'Status: W realizacji → Zamknięte (rozwiązane)']
    .map((s) => resolved.indexOf(s));
  check('Historia: historia zawiera wszystkie zmiany w kolejności', historyOrder.every((v, i) => v >= 0 && (i === 0 || v > historyOrder[i - 1])), historyOrder.join(','));
  await shot('05-rozwiazane');

  // --- Zgłaszający widzi wynik ---
  await b.logout();
  await login('reporter1', PASSWORD);
  await waitFor('location.pathname === "/moje-zgloszenia" && !!document.querySelector("tbody")', 'powrót zgłaszającego');
  const ownList = await text();
  check('Moje zgłoszenia: lista zawiera własne zgłoszenia, bez zgłoszenia drugiego zgłaszającego', ownList.includes(titleA) && !ownList.includes(titleR2));
  await go(pathA);
  await waitFor(has('Zamknięte · rozwiązane'), 'szczegóły u zgłaszającego');
  const seen = await text();
  const order = ['Drukarka stoi przy oknie.', 'Przyjdę po 13:00.', 'Wymieniono rolkę podajnika.'].map((s) => seen.indexOf(s));
  check('Widok zgłaszającego: zgłaszający widzi status, serwisanta, komentarze w kolejności i historię',
    (await js('document.querySelector(".assignee").textContent.trim()')) === 'Konto demonstracyjne tech1' && order.every((v, i) => v >= 0 && (i === 0 || v > order[i - 1])) && seen.includes('Zamknięte (rozwiązane)'));

  // --- Administrator: lista, filtr, przydział, odrzucenie, konflikt wersji ---
  const titleC = 'Do przydziału ' + stamp;
  const titleD = 'Do odrzucenia ' + stamp;
  await createTicket(titleC);
  const pathD = await createTicket(titleD);
  await b.logout();
  await login('admin1', PASSWORD);
  await waitFor('location.pathname === "/zgloszenia" && !!document.querySelector("tbody")', 'lista administratora');
  const all = await text();
  check('Wszystkie zgłoszenia: administrator widzi zgłoszenia obu zgłaszających', all.includes(titleR2) && all.includes(titleC));
  const pages = await js('document.querySelector(".pager")?.innerText ?? ""');
  if (Number(pages.match(/strona 1 z (\d+)/)?.[1] ?? 1) > 1) { // Druga strona istnieje tylko przy ponad 20 zgłoszeniach.
    await click('Następna ›');
    await waitFor('document.querySelector(".pager").innerText.includes("strona 2 z")', 'druga strona listy');
    check('Stronicowanie: lista ma strony po 20 i przechodzi na drugą stronę', (await js('document.querySelectorAll("tbody tr").length')) <= 20, pages.trim());
    await click('‹ Poprzednia');
    await waitFor('document.querySelector(".pager").innerText.includes("strona 1 z")', 'powrót na pierwszą stronę');
  }
  await b.selectByText('select[name=priority]', 'Wysoki');
  await click('Filtruj');
  await waitFor(`${has(titleA)} && !${has(titleC)}`, 'filtr priorytetu');
  check('Wszystkie zgłoszenia: filtr priorytetu „Wysoki” pokazuje tylko zgłoszenia o wysokim priorytecie',
    await js('[...document.querySelectorAll("tbody tr .prio")].every((s) => s.dataset.priority === "HIGH")'));
  await b.selectByText('select[name=priority]', 'Wszystkie');
  await click('Filtruj');
  await waitFor(has(titleC), 'lista bez filtra');

  await js(`[...document.querySelectorAll("tbody tr")].find((r) => r.innerText.includes(${JSON.stringify(titleC)})).querySelector("button").click()`);
  await waitFor('!!document.querySelector("dialog[open] select")', 'okno przydziału');
  const options = await js('[...document.querySelectorAll("dialog[open] option")].map((o) => o.textContent.trim())');
  check('Wszystkie zgłoszenia: okno przydziału zawiera tylko aktywnych serwisantów', options.some((o) => o.includes('tech2')) && !options.some((o) => o.includes('tech3')), options.join(', '));
  await shot('06-przydzial');
  await b.selectByText('dialog[open] select', 'Konto demonstracyjne tech2');
  await dialogConfirm();
  await saved();
  const rowC = await js(`[...document.querySelectorAll("tbody tr")].find((r) => r.innerText.includes(${JSON.stringify(titleC)})).innerText`);
  check('Przydział: z listy zmienia status na „Przyjęte” i serwisanta', rowC.includes('Przyjęte') && rowC.includes('tech2'));

  await js(`[...document.querySelectorAll("tbody tr")].find((r) => r.innerText.includes(${JSON.stringify(titleD)})).querySelectorAll("button")[1].click()`);
  await dialogConfirm('');
  await waitFor('!!document.querySelector("dialog[open] .field-error")', 'wymagane uzasadnienie');
  await dialogConfirm('Zgłoszenie nie dotyczy serwisu.');
  await saved();
  check('Odrzucenie: wymaga uzasadnienia i zamyka zgłoszenie',
    (await js(`[...document.querySelectorAll("tbody tr")].find((r) => r.innerText.includes(${JSON.stringify(titleD)})).innerText`)).includes('Zamknięte · odrzucone'));

  // Konflikt: administrator ma otwarte szczegóły, a serwisant w tym czasie zmienia priorytet przez API.
  await go('/zgloszenia');
  await waitFor(has(titleC), 'lista');
  const pathC = await js(`[...document.querySelectorAll("tbody tr a")].find((a) => a.innerText === ${JSON.stringify(titleC)}).getAttribute("href")`);
  await go(pathC);
  await waitFor(has('Zmień priorytet'), 'szczegóły C');
  const tech2 = await apiSession('tech2', PASSWORD);
  const idC = Number(pathC.split('/').pop());
  const ticketC = (await tech2('GET', `/tickets/${idC}`)).body;
  const changed = await tech2('PATCH', `/tickets/${idC}/priority`, { priority: 'LOW', version: ticketC.version });
  await click('Zmień priorytet');
  await waitFor('!!document.querySelector("dialog[open] select")', 'okno priorytetu');
  await b.selectByText('dialog[open] select', 'Wysoki');
  await dialogConfirm();
  await waitFor(has('Zgłoszenie zmieniło się w międzyczasie'), 'komunikat konfliktu');
  const conflict = await text();
  check('Konflikt wersji: konflikt 409 pokazuje komunikat i odświeża dane (priorytet niski)',
    changed.status === 200 && conflict.includes('Zgłoszenie zmieniło się w międzyczasie') && (await priority()) === 'LOW', `PATCH serwisanta: ${changed.status}`);
  await shot('07-konflikt');
  await js('document.querySelector("dialog[open]")?.close()');

  // Ponad 20 komentarzy: własny komentarz trafia na koniec listy i ma być widoczny od razu po dodaniu.
  for (let i = 1; i <= 21; i++) await tech2('POST', `/tickets/${idC}/comments`, { content: `Notatka serwisanta ${i}` });
  await go(pathC);
  await waitFor(`${has('Pokaż dalsze komentarze')} && ${has('Notatka serwisanta 20')}`, 'pierwsza strona komentarzy');
  const lastComment = 'Komentarz administratora po 21 notatkach ' + stamp;
  await type('#comment', '  ' + lastComment + ' 👍  ');
  check('Komentarz: licznik znaków liczy po obcięciu spacji, emoji jako jeden znak',
    (await js('document.querySelector(".comment-form .counter").innerText.trim()')) === `${[...lastComment].length + 2} / 2000`);
  await click('Dodaj komentarz');
  await waitFor(`${has(lastComment)} && !document.querySelector("#comment").value`, 'nowy komentarz na końcu listy');
  await b.idle();
  check('Komentarz: przy ponad 20 komentarzach nowy komentarz jest widoczny po dodaniu',
    (await js('[...document.querySelectorAll(".comment")].at(-1).innerText')).includes(lastComment) && !(await text()).includes('Pokaż dalsze komentarze'));

  await b.cdp('Emulation.setDeviceMetricsOverride', { width: 360, height: 740, deviceScaleFactor: 2, mobile: true });
  await go('/zgloszenia');
  await waitFor('!!document.querySelector("tbody")', 'lista na wąskim ekranie');
  check('360 px: lista jako karty bez poziomego przewijania', !(await js('document.documentElement.scrollWidth > window.innerWidth')));
  await shot('08-administrator-360px');
  await go(pathA);
  await waitFor(has('Historia'), 'szczegóły na wąskim ekranie');
  check('360 px: szczegóły bez poziomego przewijania', !(await js('document.documentElement.scrollWidth > window.innerWidth')));
  await shot('09-szczegoly-360px');
  void idA;
  void pathD;
} catch (e) {
  check('Przebieg próby', false, e.message);
  await shot('blad').catch(() => {});
} finally {
  process.exit((await b.finish()) ? 1 : 0);
}
