/* Prueba P2P real: un contexto crea la partida y otro entra con el código.
   Comprueba que el anfitrión ve a los dos jugadores y que ambos llegan al tablero. */
import { chromium } from 'playwright-core';

const URL = process.env.URL || 'http://127.0.0.1:8099/';
const CHROME = process.env.CHROME;
const browser = await chromium.launch({
  executablePath: CHROME,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
});
const logs = [];
const mk = async (name) => {
  const ctx = await browser.newContext({ viewport: { width: 380, height: 760 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('console', (m) => logs.push(`[${name}:${m.type()}] ${m.text()}`));
  page.on('pageerror', (e) => logs.push(`[${name}:pageerror] ${e.message}`));
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  return page;
};

const host = await mk('host');
await host.evaluate(() => localStorage.setItem('risky:name', 'Anfitrión'));
await host.reload({ waitUntil: 'domcontentloaded' });
await host.waitForTimeout(1800);
await host.click('#scene-root .btn.primary.big');
await host.waitForTimeout(6000);
const code = await host.evaluate(() => window.__risky?.state?.room);
const phaseH = await host.evaluate(() => window.__risky?.state?.phase);
console.log('room', code, 'phase', phaseH);
if (!code) {
  console.log(logs.join('\n'));
  await browser.close();
  process.exit(1);
}

const guest = await browser.newContext({ viewport: { width: 380, height: 760 }, deviceScaleFactor: 1 }).then((c) => c.newPage());
guest.on('pageerror', (e) => logs.push(`[guest:pageerror] ${e.message}`));
await guest.goto(`${URL}?s=${code}`, { waitUntil: 'domcontentloaded' }).catch(() => {});
// el invitado sin nombre entra por la tarjeta con el botón extra
await guest.waitForTimeout(3200);
const needName = await guest.evaluate(() => !!document.querySelector('#scene-root .card input'));
if (needName) {
  await guest.fill('#scene-root .card input', 'Invitado');
  const btn = guest.locator('#scene-root .card .btn.primary.big', { hasText: 'Entrar en' });
  if (await btn.count()) await btn.click();
}
await guest.waitForTimeout(7000);
const playersH = await host.evaluate(() => window.__risky?.state?.players?.map((p) => p.name));
const playersG = await guest.evaluate(() => window.__risky?.state?.players?.map((p) => p.name));
console.log('host sees', JSON.stringify(playersH));
console.log('guest sees', JSON.stringify(playersG));

// el anfitrión arranca: ambos deben ver la fase draft y el tablero pintado
const startBtn = host.locator('#scene-root .card button.btn.primary.big');
if (await startBtn.count()) await startBtn.click();
await host.waitForTimeout(3500);
const afterH = await host.evaluate(() => ({ phase: window.__risky.state.phase, pending: window.__risky.state.pending }));
const afterG = await guest.evaluate(() => ({ phase: window.__risky.state.phase, owner0: window.__risky.state.players[0]?.name }));
console.log('after start host', JSON.stringify(afterH), 'guest', JSON.stringify(afterG));

const fs = await import('node:fs');
fs.mkdirSync('/tmp/risknew/shots', { recursive: true });
await host.screenshot({ path: '/tmp/risknew/shots/host-board.png' });
await guest.screenshot({ path: '/tmp/risknew/shots/guest-board.png' });
console.log(logs.slice(0, 15).join('\n'));
await browser.close();
