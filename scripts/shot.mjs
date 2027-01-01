/* Captura del arranque y del tablero con un navegador real. Ligero: DPR 1 y viewport móvil. */
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const URL = process.env.URL || 'http://127.0.0.1:8099/';
const OUT = process.env.OUT || '/tmp/risknew/shots';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));

await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2600);
await page.screenshot({ path: `${OUT}/home.png` });

// partida de prueba con 3 jugadores, sin red: se carga el estado directo en el tablero
const info = await page.evaluate(async () => {
  const app = window.__risky;
  const rules = await import('./app.js').catch(() => null);
  void rules;
  const ids = ['p1', 'p2'];
  if (!app.state.players.some((p) => p.id === app.meId)) {
    app.state.players.push({ id: app.meId, name: 'David', color: 'carmesi', avatar: '🦞', hand: [] });
  }
  for (const [i, id] of ids.entries()) app.state.players.push({ id, name: ['Lucía', 'Marco'][i], color: ['cobalto', 'verde'][i], avatar: '🦊', hand: [] });
  window.__testDeal = app;
  return { players: app.state.players.length, room: app.state.room };
});
void info;

// arranca la partida con el reparto inicial real
await page.evaluate(() => {
  const app = window.__risky;
  app.hostError = null;
  // sin red en esta prueba: el anfitrión es el propio navegador
  app.net = { isHost: true, send() {} };
  app.startGame();
});
await page.waitForTimeout(2400);
await page.screenshot({ path: `${OUT}/board-1.png` });

// selecciona un territorio propio con tropas para ver resaltado + HUD
await page.evaluate(() => {
  const app = window.__risky;
  const mine = Object.entries(app.state.territories).find(([, t]) => t.owner === app.meId && t.troops > 1);
  if (mine) app.tapTerritory(mine[0]);
});
await page.waitForTimeout(700);
await page.screenshot({ path: `${OUT}/board-select.png` });

fs.writeFileSync(`${OUT}/console.log`, logs.join('\n'));
console.log(logs.slice(0, 20).join('\n'));
console.log('OK');
await browser.close();
