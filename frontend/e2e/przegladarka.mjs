// Wspólna obsługa prób w prawdziwej przeglądarce: Edge lub Chrome headless sterowany przez DevTools Protocol.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const BASE = process.env.MASI_WEB_URL ?? 'http://127.0.0.1:8080';
// Przeglądarka ze zmiennej BROWSER albo pierwsza znaleziona w typowych miejscach instalacji Edge i Chrome.
const BROWSER = process.env.BROWSER ?? [
  ...['ProgramFiles(x86)', 'ProgramFiles'].flatMap((v) => process.env[v] ? [
    join(process.env[v], 'Microsoft/Edge/Application/msedge.exe'),
    join(process.env[v], 'Google/Chrome/Application/chrome.exe'),
  ] : []),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/microsoft-edge',
].find((p) => existsSync(p));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Hasło kont demonstracyjnych czytamy z lokalnego .env i nigdzie go nie wypisujemy.
export function demoPassword(envPath) {
  if (process.env.MASI_E2E_PASSWORD) return process.env.MASI_E2E_PASSWORD; // Np. gdy lokalnie zmieniono hasła kont.
  return readFileSync(envPath, 'utf8').match(/^MASI_DEMO_PASSWORD=(.*)$/m)[1].trim();
}

// Druga, niezależna sesja API (np. inny użytkownik zmienia zgłoszenie w tym samym czasie co przeglądarka).
export async function apiSession(login, password) {
  let cookie = '';
  let csrf = null;
  const call = async (method, path, body) => {
    const headers = { 'Content-Type': 'application/json', Cookie: cookie };
    if (csrf && method !== 'GET') headers[csrf.headerName] = csrf.token;
    const res = await fetch(BASE + '/api/v1' + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  };
  csrf = (await call('GET', '/auth/csrf')).body;
  const result = await call('POST', '/auth/login', { login, password });
  if (result.status !== 200) throw new Error('Logowanie sesji API nie powiodło się: ' + result.status);
  csrf = (await call('GET', '/auth/csrf')).body;
  return call;
}

export async function openBrowser(outDir, port = 9333) {
  mkdirSync(outDir, { recursive: true });
  const proc = spawn(BROWSER, ['--headless=new', '--disable-gpu', `--remote-debugging-port=${port}`,
    `--user-data-dir=${mkdtempSync(join(tmpdir(), 'masi-e2e-'))}`, '--window-size=1100,760', 'about:blank'], { stdio: 'ignore' });
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page'); } catch { await sleep(200); }
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let seq = 0;
  const pending = new Map();
  const inflight = new Set(); // Żądania sieciowe w toku (do czekania na odpowiedzi API).
  let lastNetwork = Date.now();
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    if (m.method === 'Network.requestWillBeSent') { inflight.add(m.params.requestId); lastNetwork = Date.now(); }
    if (m.method === 'Network.loadingFinished' || m.method === 'Network.loadingFailed') { inflight.delete(m.params.requestId); lastNetwork = Date.now(); }
  });
  const cdp = (method, params = {}) => new Promise((res, rej) => {
    const id = ++seq;
    pending.set(id, (m) => (m.error ? rej(new Error(m.error.message)) : res(m.result)));
    ws.send(JSON.stringify({ id, method, params }));
  });
  const js = async (expr) => (await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result.value;
  const waitFor = async (expr, what, ms = 8000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (await js(expr)) return; await sleep(150); }
    throw new Error('Nie doczekano się: ' + what);
  };
  // Czeka, aż aplikacja dostanie wszystkie odpowiedzi API i przez chwilę nic nie wysyła.
  const idle = async (quietMs = 300, ms = 8000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (inflight.size === 0 && Date.now() - lastNetwork >= quietMs) return;
      await sleep(50);
    }
  };
  const results = [];
  const b = {
    cdp, js, waitFor, idle, results,
    go: async (path) => {
      await cdp('Page.navigate', { url: BASE + path });
      await sleep(300);
      await waitFor('document.readyState === "complete" && !!document.querySelector("app-root")?.children.length', 'załadowanie ' + path);
    },
    path: () => js('location.pathname + location.search'),
    text: async () => { await idle(); return js('document.body.innerText'); },
    shot: async (name) => writeFileSync(join(outDir, name + '.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64')),
    // Wpisanie wartości tak, jak robi to użytkownik (zdarzenia input i change dla formularzy Angulara).
    type: (selector, value) => js(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); el.value = ${JSON.stringify(value)};
      el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); el.dispatchEvent(new Event('blur')); })()`),
    selectByText: (selector, text) => js(`(() => { const el = document.querySelector(${JSON.stringify(selector)});
      const i = [...el.options].findIndex((o) => o.textContent.trim() === ${JSON.stringify(text)}); el.selectedIndex = i;
      el.dispatchEvent(new Event('change', { bubbles: true })); return i; })()`),
    click: (text, scope = 'button, a') => js(`(() => { const el = [...document.querySelectorAll(${JSON.stringify(scope)})]
      .find((e) => e.textContent.trim() === ${JSON.stringify(text)} && !e.disabled); if (!el) return false; el.click(); return true; })()`),
    login: async (login, password) => {
      await b.type('#login', login);
      await b.type('#password', password);
      await js('document.querySelector("button[type=submit]").click()');
    },
    logout: async () => {
      await b.click('Wyloguj');
      await waitFor('location.pathname === "/logowanie"', 'wylogowanie');
    },
    check: (name, ok, detail = '') => {
      results.push({ name, ok, detail });
      console.log((ok ? 'OK   ' : 'BŁĄD ') + name + (detail ? ' - ' + detail : ''));
    },
    finish: async (fileName = 'wyniki.json') => {
      ws.close();
      proc.kill();
      writeFileSync(join(outDir, fileName), JSON.stringify(results, null, 2));
      const failed = results.filter((r) => !r.ok).length;
      console.log(`\n${results.length - failed}/${results.length} sprawdzeń zaliczonych`);
      return failed;
    },
  };
  await cdp('Page.enable');
  await cdp('Runtime.enable');
  await cdp('Network.enable');
  return b;
}
