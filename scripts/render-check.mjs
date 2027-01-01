import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage({ viewport: { width: 390, height: 760 } });
const L = [];
p.on('pageerror', (e) => L.push('ERR ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') L.push(m.text().slice(0, 200)); });
await p.goto('http://10.60.31.250:8097/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2400);
await p.evaluate(() => window.__risky.startSolo(2, 'normal'));
await p.waitForTimeout(2800);
await p.screenshot({ path: '/tmp/risknew/newmap.png' });
// zoom al centro y selección
await p.evaluate(() => { const a = window.__risky; a.board.zoomAt(1.6, 195, 400); a.board.tick(); });
await p.waitForTimeout(700);
await p.evaluate(() => {
  const a = window.__risky;
  const mine = Object.entries(a.state.territories).find(([, t]) => t.owner === a.state.players[0].id && t.troops > 1);
  if (mine) a.tapTerritory(mine[0]);
});
await p.waitForTimeout(900);
await p.screenshot({ path: '/tmp/risknew/newmap-zoom.png' });
console.log('errores', L.length ? L.slice(0, 4) : 'ninguno');
await b.close();
