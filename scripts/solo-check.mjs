import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage({ viewport: { width: 340, height: 640 } });
const L = [];
p.on('console', (m) => { if (m.type() === 'error') L.push(m.text().slice(0, 160)); });
p.on('pageerror', (e) => L.push('ERR ' + e.message));
await p.goto('https://davidguv.github.io/risky-game/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2500);
await p.fill('#scene-root .card input.input', 'David');
await p.click('#scene-root .card .btn.good.big');
await p.waitForTimeout(800);
await p.click('#scene-root .sheet .btn.primary.big');
await p.waitForTimeout(1500);
const st = () => p.evaluate(() => ({
  phase: window.__risky.state.phase,
  players: window.__risky.state.players.map((x) => x.name + (window.__risky.solo?.bots.some(b => b.id === x.id) ? '(bot)' : '')),
  turn: window.__risky.state.players[window.__risky.state.turn]?.name,
  pending: window.__risky.state.pending,
  solo: !!window.__risky.solo,
  round: window.__risky.state.round,
}));
console.log('start', JSON.stringify(await st()));
await p.screenshot({ path: '/tmp/risknew/solo-board.png' });
// deja que los bots jueguen: avanza el turno del jugador
for (let i = 0; i < 3; i++) {
  await p.evaluate(() => {
    const a = window.__risky;
    while (a.state.pending > 0) {
      const mine = Object.entries(a.state.territories).find(([, t]) => t.owner === a.state.players[a.state.turn]?.id);
      if (!mine) break;
      a.act({ type: 'reinforce', territories: [mine[0]], armies: 1 });
    }
    a.act({ type: 'endTurn' });
  });
  await p.waitForTimeout(3500);
  console.log('tras turno', i + 1, JSON.stringify(await st()));
}
await p.screenshot({ path: '/tmp/risknew/solo-after.png' });
await p.evaluate(() => { const a = window.__risky; const mine = Object.entries(a.state.territories).find(([, t]) => t.owner === a.state.players[0].id && t.troops > 1); if (mine) a.tapTerritory(mine[0]); });
await p.waitForTimeout(900);
await p.screenshot({ path: '/tmp/risknew/solo-select.png' });
console.log('errores', L.length ? L.slice(0, 4) : 'ninguno');
await b.close();
