/* WebRTC real: dos turnos, canje tardío, reconexión y recarga como espectador.
   Servir el build en una IP accesible para ICE; URL y CHROME son opcionales. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const url = new URL(process.env.URL || 'http://127.0.0.1:8097/');
const b = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--renderer-process-limit=1'],
});
const errors = [];
async function newPlayer(viewport, hasTouch = false) {
  const page = await b.newPage({ viewport, hasTouch, isMobile: hasTouch });
  page.setDefaultTimeout(35000);
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'warning' && msg.text().startsWith('acción rechazada')) errors.push(msg.text());
  });
  await page.addInitScript(() => localStorage.setItem('risky:tutorial', 'done'));
  return page;
}
const current = (page) => page.evaluate(() => {
  const { territories, players, turn, phase, pending, round, tradeCount, cards } = window.__risky.state;
  return { territories, players, turn, phase, pending, round, tradeCount, cards };
});
// El test mide sincronización y HUD, no animación. Evita saturar SwiftShader
// con tres tableros a 40 FPS en runners de un solo núcleo.
const throttle = async (page) => {
  await page.waitForFunction(() => window.__risky?.board?.ready);
  await page.evaluate(() => { window.__risky.board.app.ticker.maxFPS = 5; });
};
const click = (page, label) => page.getByRole('button', { name: label, exact: true }).click();

try {
  const host = await newPlayer({ width: 1360, height: 820 });
  const hostUrl = new URL(url);
  hostUrl.searchParams.set('test', '1');
  hostUrl.searchParams.set('conquest-cards', '1');
  await host.goto(hostUrl.href, { waitUntil: 'commit' });
  await throttle(host);
  await host.locator('#scene-root .card input.input').first().fill('Anfitrión');
  await host.locator('#scene-root .card .btn.primary.big').click();
  await host.waitForFunction(() => window.__risky.net?.isHost && window.__risky.lobbyEl);
  const code = await host.evaluate(() => window.__risky.state.room);

  const guest = await newPlayer({ width: 390, height: 844 }, true);
  const join = new URL(url);
  join.searchParams.set('s', code);
  await guest.goto(join.href, { waitUntil: 'commit' });
  await throttle(guest);
  await host.waitForFunction(() => window.__risky.state.players.length === 2);
  // Semilla 0 pone al invitado primero: así la prueba detecta si una recarga
  // confunde al jugador que abre el turno con el anfitrión.
  await host.evaluate(() => {
    const app = window.__risky;
    const start = app.startGame;
    app.startGame = function () {
      const random = Math.random;
      Math.random = () => 0;
      try { return start.call(this); }
      finally { Math.random = random; this.startGame = start; }
    };
  });
  await host.locator('#scene-root .card .btn.primary.big').click();
  await guest.waitForFunction(() => window.__risky.state.phase === 'draft');

  const spec = await newPlayer({ width: 360, height: 740 }, true);
  await spec.goto(url.href, { waitUntil: 'commit' });
  await throttle(spec);
  await spec.locator('#scene-root input[placeholder="CÓDIGO"]').fill(code.toUpperCase());
  await spec.locator('#scene-root .btn', { hasText: 'Solo mirar' }).click();
  await spec.waitForFunction(() => {
    const a = window.__risky;
    return a.spectating && a.state.phase === 'draft' &&
      a.state.spectators.some((p) => p.id === a.myId) &&
      getComputedStyle(a.hud.tray).display === 'none';
  });
  const pages = [host, guest, spec];
  const ids = await Promise.all(pages.map((p) => p.evaluate(() => window.__risky.myId)));
  async function agreeAt(trades, phase, turnId) {
    await Promise.all(pages.map((p) => p.waitForFunction(({ trades, phase, turnId }) => {
      const s = window.__risky.state;
      return s.tradeCount === trades && s.phase === phase && s.players[s.turn]?.id === turnId;
    }, { trades, phase, turnId })));
    const [h, g, s] = await Promise.all(pages.map(current));
    assert.deepEqual(g, h);
    assert.deepEqual(s, h);
    return h;
  }

  const initial = await current(host);
  const order = [initial.players[initial.turn].id, initial.players[1 - initial.turn].id];
  assert.equal(order[0], ids[1], 'el invitado abre la partida, pero no es el anfitrión');
  await agreeAt(0, 'draft', order[0]);
  for (const [page, id] of [[guest, ids[1]], [spec, ids[2]]]) {
    const saved = await page.evaluate((room) => JSON.parse(localStorage.getItem('risky:game:' + room)), code);
    assert.equal(saved.hostId, ids[0]);
    assert.equal(saved.myId, id);
    await page.reload({ waitUntil: 'commit' });
    await throttle(page);
    await page.waitForFunction(({ code, id }) => {
      const a = window.__risky;
      return a.myId === id && a.state.room === code && a.hostOnline() && !a.isHost;
    }, { code, id });
    await agreeAt(0, 'draft', ids[1]);
  }
  await spec.waitForFunction(() => window.__risky.spectating &&
    getComputedStyle(window.__risky.hud.tray).display === 'none');
  console.log('OK: invitado y espectador recuperan sala, identidad, rol e historial tras recargar');

  // Cortar solo el canal del invitado: el PeerServer y el anfitrión siguen vivos.
  await guest.evaluate(() => window.__risky.net.hostConn.close());
  await guest.waitForFunction(() => !window.__risky.hostOnline());
  await click(guest, 'Repartir');
  const local = await current(guest);
  assert.equal(local.pending, 0);
  assert.equal(local.phase, 'attack');
  const synced = await agreeAt(0, 'attack', ids[1]);
  assert.deepEqual(synced, local);
  for (const page of pages) assert.equal(await page.evaluate(() =>
    window.__risky.log.filter((item) => item.action?.type === 'reinforce').length), 1);
  console.log('OK: el invitado reconecta y los tres aplican una sola vez el reparto en cola');
  for (const [i, id] of order.entries()) {
    const active = pages[ids.indexOf(id)];
    if (i !== 0) await click(active, 'Repartir');
    const before = await agreeAt(i, 'attack', id);
    assert.equal(before.pending, 0, 'un clic reparte todo, incluso en el invitado');
    await active.locator('#hud button.round-btn', { hasText: 'Cartas' }).click();
    await active.locator('.tcard').first().waitFor();
    assert.equal(await active.locator('.tcard').count(), 3);
    for (let j = 0; j < 3; j++) await active.locator('.tcard').nth(j).click();
    const bonus = [4, 6][i];
    await click(active, `Cambiar por +${bonus} tropas`);
    await active.getByText(`+${bonus} tropas para repartir`, { exact: true }).waitFor();
    const after = await agreeAt(i + 1, 'draft', id);
    assert.equal(after.pending, bonus);
    assert.equal(after.players[after.turn].hand.length, 0);
    for (const { id: cardId } of before.players[before.turn].hand) {
      assert.equal(after.territories[cardId].troops, before.territories[cardId].troops + 2);
    }
    await click(active, 'Repartir');
    assert.equal((await agreeAt(i + 1, 'attack', id)).pending, 0);
    await click(active, 'Terminar');
    await agreeAt(i + 1, 'draft', order[1 - i]);
    console.log(`OK: ${active === host ? 'anfitrión' : 'invitado'} canjea +${bonus}, reparte y cede el turno; tres estados idénticos`);
  }
  // Lógica de red: publica una ronda de dados ya resuelta con el mismo
  // mensaje que usa un asalto; las pruebas de asalto cubren los controles.
  await click(guest, 'Repartir');
  const beforeConquest = await agreeAt(2, 'attack', ids[1]);
  const conquest = await guest.evaluate(() => {
    const a = window.__risky;
    for (const [from, t] of Object.entries(a.state.territories)) {
      if (t.owner !== a.myId || t.troops < 2) continue;
      const to = a.legalTargetsFor(from).find((id) => a.state.territories[id].troops === 1);
      if (to) return { from, to };
    }
    return null;
  });
  assert(conquest, 'la partida sembrada ofrece una conquista de un dado');
  await guest.evaluate(({ from, to }) => {
    window.__risky.act({ type: 'attack', from, to, dice: [1, 0] });
  }, conquest);
  await Promise.all(pages.map((page) => page.waitForFunction(
    ({ to, id }) => window.__risky.state.territories[to].owner === id,
    { to: conquest.to, id: ids[1] },
  )));
  const afterConquest = await agreeAt(2, 'attack', ids[1]);
  assert.deepEqual(afterConquest.players[afterConquest.turn].hand, [{ id: beforeConquest.cards.deck[0] }]);
  assert.deepEqual(afterConquest.cards.deck, beforeConquest.cards.deck.slice(1));
  console.log('OK: una conquista entrega exactamente una carta y los tres mazos coinciden');
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
