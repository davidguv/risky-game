/* Same seeded partida in both builds. A baseline can record known failures without throwing. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const url = process.env.URL || 'http://127.0.0.1:8097/';
const baseline = process.env.BASELINE === '1';
const browser = await chromium.launch({ executablePath: process.env.CHROME,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader', '--renderer-process-limit=1'] });
try {
  for (const [width, height] of [[390, 844], [1360, 820]]) {
    const mobile = width === 390;
    const context = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => localStorage.setItem('risky:tutorial', 'done'));
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__risky?.board?.ready);
    await page.evaluate(() => {
      const original = Math.random;
      Math.random = () => 0.25491;
      try { window.__risky.startSolo(2, 'normal', { mapId: 'world' }); }
      finally { Math.random = original; }
    });
    await page.waitForTimeout(800);
    const positions = await page.evaluate(() => {
      const app = window.__risky;
      const board = app.board;
      const center = i => board.worldToScreenPoint(i % 64, Math.floor(i / 64));
      let land, coast;
      for (let i = 65; i < 4030; i++) {
        const p = center(i);
        if (p.y < 190 || p.y > innerHeight - 170 || p.x < 32 || p.x > innerWidth - 32) continue;
        if (document.elementFromPoint(p.x, p.y) !== board.app.canvas) continue;
        const r = board.regionOfCell[i];
        if (r >= 0) {
          const id = board.territories[r].id;
          if (!land && app.state.territories[id].owner === app.myId) land = { ...p, id };
        } else if (!coast && [i - 64, i + 64, i - 1, i + 1].some(n => board.regionOfCell[n] >= 0)) coast = p;
        if (land && coast) break;
      }
      return { land, coast, pending: app.state.pending, zoom: board.cam.zoom, fitZoom: board.fitInfo.fitZoom };
    });
    assert(positions.land && positions.coast, 'faltan puntos de tierra y costa en pantalla');
    if (mobile && process.env.SCREENSHOT) await page.screenshot({path: process.env.SCREENSHOT});
    const tap = ({x, y}) => mobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
    const canvas = page.locator('#map-root canvas');
    const before = await page.evaluate(id => window.__risky.state.territories[id].troops, positions.land.id);
    await tap(positions.land);
    await page.waitForFunction(({id, n}) => window.__risky.state.territories[id].troops === n + 1,
      {id: positions.land.id, n: before}, {timeout: 3000});
    const coastRegion = await canvas.evaluate((el, p) => {
      const rect = el.getBoundingClientRect();
      return window.__risky.board.regionAt(p.x - rect.left, p.y - rect.top);
    }, positions.coast);
    await tap(positions.coast);
    const after = await page.evaluate(() => window.__risky.state.pending);
    console.log(JSON.stringify({url, width, height, zoom: positions.zoom, fitZoom: positions.fitZoom,
      territory: positions.land.id, coastRegion, pendingAfterLand: positions.pending - 1, after, errors}));
    if (!baseline) {
      assert.equal(coastRegion, null, 'el agua no es un territorio');
      assert.equal(after, positions.pending - 1, 'tocar agua no gasta refuerzos');
    }
    assert.deepEqual(errors, []);
    await context.close();
  }
} finally {
  await browser.close();
}
