/* Rejilla del HUD con la misma partida en cada build: BASE_REF=origin/main
   carga app.js y styles.css de esa referencia, sin crear otro checkout. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const url = process.env.URL || 'http://127.0.0.1:8097/';
const baseline = process.env.BASE_REF;
const shots = process.env.HUD_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader', '--renderer-process-limit=1'] });
const failures = [];
try {
  for (const [width, height] of [[320, 640], [360, 740], [390, 844], [1360, 820]]) {
    const mobile = width < 500;
    const c = await b.newContext({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 1 });
    const page = await c.newPage();
    page.on('pageerror', e => failures.push(e.message));
    if (baseline) {
      for (const [path, contentType] of [['app.js', 'text/javascript'], ['styles.css', 'text/css']]) {
        const body = execFileSync('git', ['show', `${baseline}:${path}`]);
        await page.route((u) => u.pathname.endsWith('/' + path), (route) => route.fulfill({ contentType, body }));
      }
    }
    await page.addInitScript(() => localStorage.setItem('risky:tutorial', 'done'));
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__risky?.board?.ready);
    const notices = await page.evaluate(() => {
      const random = Math.random;
      Math.random = () => 0.25491;
      const a = window.__risky;
      try { a.startSolo(2, 'normal', { mapId: 'world' }); }
      finally { Math.random = random; }
      // Ejercitar las cadenas más anchas de una partida real.
      a.me.name = 'WWWWWWWWW';
      a.state.round = 1200;
      a.state.pending = 46;
      a.hud.update(a.state, a.myId, a.hintText());
      a.hud.setNetwork({ online: 6, total: 6, label: 'Conectado' });
      return [...document.querySelectorAll('.toast')].filter((el) => el.textContent === 'Tu turno').length;
    });

    const sample = async (scene) => {
      const result = await page.evaluate(({ width, height, scene }) => {
        const selectors = scene === 'espectador'
          ? '.hud-top .icon-disc, .hud-top .stat small, .hud-top .stat b, .net-badge, .spectator-badge'
          : '.hud-top .icon-disc, .hud-top .stat small, .hud-top .stat b, .net-badge, .hud-bottom button, .fit-btn';
        const boxes = [...document.querySelectorAll(selectors)].map((el) => {
          const r = el.getBoundingClientRect();
          return { name: el.textContent.trim() || el.getAttribute('aria-label'), x: r.x, y: r.y, r: r.right, b: r.bottom };
        });
        const overflow = boxes.filter((a) => a.x < -0.75 || a.y < -0.75 || a.r > width + 0.75 || a.b > height + 0.75).map((a) => a.name);
        const overlap = boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) =>
          Math.min(a.r, b.r) - Math.max(a.x, b.x) > 1 && Math.min(a.b, b.b) - Math.max(a.y, b.y) > 1
        ).map((b) => [a.name, b.name]));
        const tray = [...document.querySelectorAll('.tray-actions button')].map((el) => Math.round(el.getBoundingClientRect().width));
        const board = window.__risky.board;
        return { scene, overflow, overlap, tray, zoom: board.cam.zoom, fitZoom: board.fitInfo.fitZoom };
      }, { width, height, scene });
      console.log(JSON.stringify({ build: baseline ?? 'local', url, width, height, ...result }));
      if (result.overflow.length || result.overlap.length) failures.push(`${width} × ${height} · ${scene}`);
      if (scene !== 'espectador' && result.tray.some((px) => px < 44)) failures.push(`${width} · botón menor de 44 px`);
    };
    if (notices !== 1) failures.push(`${width} · avisos «Tu turno»: ${notices}`);
    await sample('refuerzos');
    const end = page.getByRole('button', { name: 'Terminar', exact: true });
    if (!await end.count() || !await end.isDisabled()) failures.push(`${width} · Terminar activo antes de repartir`);
    if (shots && width === 360) await page.screenshot({path: `${shots}/360-hud.png`});
    await page.getByRole('button', { name: 'Repartir', exact: true }).click();
    await sample('ataque');
    if (!await end.isEnabled()) failures.push(`${width} · Terminar bloqueado tras repartir`);
    await page.evaluate(() => window.__risky.hud.setSpectator(true));
    await sample('espectador');
    await c.close();
  }
} finally {
  await b.close();
}
if (process.env.REPORT_ONLY !== '1') assert.deepEqual(failures, []);
