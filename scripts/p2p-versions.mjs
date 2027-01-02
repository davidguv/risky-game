/* Dos bundles de verdad, sin otro checkout: BASE_REF apunta a la versión publicada. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';

const base = execFileSync('git', ['show', `${process.env.BASE_REF || 'origin/main'}:app.js`]);
const url = new URL(process.env.URL || 'http://127.0.0.1:8097/');
const b = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader', '--renderer-process-limit=1'],
});
const errors = [];
async function newPage(legacy) {
  const page = await b.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(35000);
  page.on('pageerror', (err) => errors.push(err.message));
  if (legacy) await page.route(/\/app\.js(?:\?|$)/, (route) =>
    route.fulfill({ contentType: 'text/javascript', body: base }));
  return page;
}
const throttle = async (page) => {
  await page.waitForFunction(() => window.__risky?.board?.ready);
  await page.evaluate(() => { window.__risky.board.app.ticker.maxFPS = 5; });
};

try {
  for (const oldHost of [true, false]) {
    const host = await newPage(oldHost);
    await host.goto(url.href, { waitUntil: 'commit' });
    await throttle(host);
    await host.locator('#scene-root .card input.input').first().fill('Anfitrión');
    await host.locator('#scene-root .card .btn.primary.big').click();
    await host.waitForFunction(() => window.__risky.lobbyEl && window.__risky.state.players.length === 1);
    const code = await host.evaluate(() => window.__risky.state.room);
    const guest = await newPage(!oldHost);
    const join = new URL(url);
    join.searchParams.set('s', code);
    await guest.goto(join.href, { waitUntil: 'commit' });
    await throttle(guest);
    if (oldHost) {
      await guest.getByText('Esta sala usa otra versión de Risky.', { exact: false }).waitFor();
      await guest.waitForFunction(() => window.__risky.homeEl && !window.__risky.net);
    } else {
      await guest.getByText('Anfitrión desconectado:', { exact: false }).waitFor();
    }
    const hosts = await host.evaluate(() => ({
      players: window.__risky.state.players.length,
      log: window.__risky.log.length,
    }));
    assert.deepEqual(hosts, { players: 1, log: 1 }, 'no se incorpora al jugador ni se aplica una acción');
    const hostId = await host.evaluate(() => window.__risky.myId);
    assert.equal(await guest.evaluate((id) => {
      const a = window.__risky;
      return a.state.players.some((p) => p.id === id) || a.log.some((item) => item.from === id);
    }, hostId), false, 'no se aplica el historial del anfitrión');
    if (oldHost) assert.equal(await guest.evaluate(() => window.__risky.log.length), 0);
    console.log(`OK: ${oldHost ? 'invitado candidato → sala antigua, con aviso de versión' :
      'invitado antiguo → sala candidata, sin recibir historial'}`);
    await guest.context().close();
    await host.context().close();
  }
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
