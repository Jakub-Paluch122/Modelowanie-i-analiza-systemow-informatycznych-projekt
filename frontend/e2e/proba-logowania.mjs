// Próba w przeglądarce: logowanie, role, sesja i wylogowanie.
import { demoPassword, openBrowser } from './przegladarka.mjs';

const [envPath = '../infra/.env', outDir = 'e2e-wyniki/logowanie'] = process.argv.slice(2);
const PASSWORD = demoPassword(envPath);
const b = await openBrowser(outDir);
const { check, waitFor, go, path, text, shot, login } = b;

try {
  await go('/');
  await waitFor('location.pathname === "/logowanie"', 'przekierowanie do logowania');
  check('Niezalogowany trafia na ekran logowania', true, await path());
  await shot('01-logowanie');

  const startTheme = await b.js('document.documentElement.getAttribute("data-theme")');
  await b.js('document.querySelector("[data-theme-toggle]").click()');
  await waitFor(`document.documentElement.getAttribute("data-theme") !== ${JSON.stringify(startTheme)}`, 'zmiana motywu');
  await go('/logowanie');
  const kept = await b.js('document.documentElement.getAttribute("data-theme")');
  const darkBg = await b.js('getComputedStyle(document.body).backgroundColor');
  check('Tryb ciemny/jasny: przełącznik zmienia motyw i wybór zostaje po odświeżeniu', kept !== startTheme, `${startTheme} -> ${kept}, tło ${darkBg}`);
  if (kept === 'dark') await shot('01b-logowanie-ciemny');
  await b.js('document.querySelector("[data-theme-toggle]").click()');
  await waitFor(`document.documentElement.getAttribute("data-theme") === ${JSON.stringify(startTheme)}`, 'powrót motywu');

  await login('', '');
  check('Puste pola: błędy przy polach, bez wysyłania', (await text()).includes('Podaj login.') && (await text()).includes('Podaj hasło.'));

  await login('reporter1', 'zle-haslo-123');
  await waitFor('document.body.innerText.includes("Niepoprawny login lub hasło.")', 'komunikat błędnego hasła');
  check('Błędne hasło: ogólny komunikat 401, użytkownik zostaje na logowaniu', (await b.js('location.pathname')) === '/logowanie');
  await shot('02-bledne-haslo');

  await login('tech3', PASSWORD);
  await waitFor('document.body.innerText.includes("Niepoprawny login lub hasło.") && !document.querySelector("button[type=submit]").disabled', 'odmowa dla tech3');
  check('Nieaktywne konto tech3: ten sam komunikat', (await path()).startsWith('/logowanie'));

  await login('reporter1', PASSWORD);
  await waitFor('location.pathname === "/moje-zgloszenia"', 'ekran startowy zgłaszającego');
  const t1 = await text();
  check('Zgłaszający: ekran „Moje zgłoszenia” i menu roli', t1.includes('Moje zgłoszenia') && t1.includes('Nowe zgłoszenie') && t1.includes('zgłaszający') && !t1.includes('Kolejka'));
  await shot('03-zglaszajacy');

  await go('/kolejka');
  await waitFor('location.pathname === "/moje-zgloszenia"', 'przekierowanie z cudzego ekranu');
  check('Zgłaszający na /kolejka wraca na własny ekran startowy', !(await text()).includes('Kolejka zgłoszeń'));

  await go('/moje-zgloszenia');
  check('Po przeładowaniu strony sesja jest odtworzona (/auth/me)', (await path()) === '/moje-zgloszenia');

  await go('/nie-ma-takiej');
  check('Nieznany adres pokazuje „Nie znaleziono strony”', (await text()).includes('Nie znaleziono strony'));

  await b.logout();
  await go('/moje-zgloszenia');
  await waitFor('location.pathname === "/logowanie"', 'blokada po wylogowaniu');
  check('Po wylogowaniu chroniony ekran wymaga logowania', (await path()).includes('powrot=%2Fmoje-zgloszenia'), await path());

  await login('tech1', PASSWORD);
  await waitFor('location.pathname === "/kolejka"', 'ekran serwisanta');
  check('Serwisant trafia do kolejki', (await text()).includes('Kolejka zgłoszeń') && (await text()).includes('serwisant'));
  await shot('04-serwisant');

  await b.cdp('Network.clearBrowserCookies');
  await go('/kolejka');
  await waitFor('location.pathname === "/logowanie"', 'powrót do logowania po utracie sesji');
  check('Utrata ciasteczka sesji: powrót do logowania z adresem powrotu', (await path()).includes('powrot=%2Fkolejka'), await path());

  await login('admin1', PASSWORD);
  await waitFor('location.pathname === "/zgloszenia"', 'ekran administratora');
  check('Administrator po powrocie na /kolejka trafia na „Wszystkie zgłoszenia”', (await text()).includes('administrator'));
  await shot('05-administrator');

  await b.cdp('Emulation.setDeviceMetricsOverride', { width: 360, height: 640, deviceScaleFactor: 2, mobile: true });
  await go('/zgloszenia');
  check('Szerokość 360 px bez poziomego przewijania', !(await b.js('document.documentElement.scrollWidth > window.innerWidth')));
  await shot('06-administrator-360px');
} catch (e) {
  check('Przebieg próby', false, e.message);
  await shot('blad').catch(() => {});
} finally {
  process.exit((await b.finish()) ? 1 : 0);
}
