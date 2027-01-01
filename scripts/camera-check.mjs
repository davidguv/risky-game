/* Regresión de cámara y HUD: toques reales, tres viewports y un único contador por territorio.
   Uso: CHROME=/ruta/chrome URL=http://127.0.0.1:8097/ node scripts/camera-check.mjs */
import { chromium } from 'playwright-core';

const URL = process.env.URL || 'http://127.0.0.1:8097/';
const browser = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--renderer-process-limit=1'],
});
let failures = 0;
const ok = (condition, message) => {
  console.log(condition ? `  OK  ${message}` : `FALLA  ${message}`);
  if (!condition) failures += 1;
};

for (const [name, viewport] of [['móvil pequeño', { width: 360, height: 740 }], ['móvil', { width: 390, height: 844 }], ['escritorio', { width: 1360, height: 820 }]]) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: name !== 'escritorio', hasTouch: name !== 'escritorio' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => localStorage.setItem('risky:tutorial', 'done'));
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__risky?.board?.ready);
  await page.evaluate(() => window.__risky.startSolo(2, 'normal', { mapId: 'world' }));
  await page.waitForTimeout(800);

  const initial = await page.evaluate(() => ({
    tilePx: 40 * window.__risky.board.cam.zoom,
    duplicateLabels: window.__risky.board.labels.children.length,
    armies: window.__risky.board.armyByTerritory.size,
    counters: [...window.__risky.board.armyByTerritory.values()].filter(a => a.troopLabel && !a.troopLabel.destroyed).length,
  }));
  ok(Math.abs(initial.tilePx - 30) < 0.1, `${name}: arranque legible (${initial.tilePx.toFixed(1)} px/casilla)`);
  ok(initial.duplicateLabels === 0, `${name}: sin capa de contadores duplicados`);
  ok(initial.armies === 42 && initial.counters === 42, `${name}: un contador en cada ejército (${initial.counters}/${initial.armies})`);

  await page.getByRole('button', { name: 'Ver todo el mapa', exact: true }).click({ timeout: 5000 });
  const overview = await page.evaluate(() => ({
    active: window.__risky.board.overview,
    zoom: window.__risky.board.cam.zoom,
    fit: window.__risky.board.fitInfo.fitZoom,
  }));
  ok(overview.active && Math.abs(overview.zoom - overview.fit) < 0.0001, `${name}: «Ver todo» muestra el encuadre completo`);

  await page.getByRole('button', { name: 'Volver a mi imperio', exact: true }).click({ timeout: 5000 });
  const back = await page.evaluate(() => ({ active: window.__risky.board.overview, tilePx: 40 * window.__risky.board.cam.zoom }));
  ok(!back.active && Math.abs(back.tilePx - initial.tilePx) < 0.1, `${name}: «Mi imperio» restaura la vista de juego`);

  const layout = await page.evaluate(() => {
    const selectors = ['.hud-bottom', '.tray', '.fit-btn', '.round-btn'];
    return selectors.flatMap(selector => [...document.querySelectorAll(selector)].map(element => {
      const r = element.getBoundingClientRect();
      return { selector, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    }));
  });
  ok(layout.every(r => r.left >= -0.5 && r.right <= viewport.width + 0.5 && r.top >= -0.5 && r.bottom <= viewport.height + 0.5), `${name}: ningún control queda fuera de pantalla`);
  ok(errors.length === 0, `${name}: sin errores JS${errors.length ? ` (${errors.join(' | ')})` : ''}`);
  await context.close();
}

await browser.close();
console.log(failures ? `${failures} FALLOS` : 'CÁMARA Y HUD OK');
process.exit(failures ? 1 : 0);
