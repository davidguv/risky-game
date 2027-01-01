import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 390, height: 760 } });
p.on('console', m => { const t = m.text(); if (t.includes('TAPDBG') || t.includes('rechazada')) console.log(t); });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('http://127.0.0.1:8097/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2200);
await p.fill('#scene-root .card input.input', 'David');
await p.click('#scene-root .card .btn.good.big');
await p.waitForTimeout(600);
await p.locator('#scene-root .sheet button', { hasText: /^1$/ }).first().click();
await p.locator('#scene-root .sheet .btn.primary.big').click();
await p.waitForTimeout(2200);
const duel = await p.evaluate(() => {
  const a = window.__risky;
  let g = 0;
  while (a.state.pending > 0 && g++ < 40) {
    const own = Object.keys(a.state.territories).find(k => a.state.territories[k].owner === a.myId);
    a.act({ type: 'reinforce', territories: [own], armies: 1 });
  }
  const bd = a.board;
  for (const [id, t] of Object.entries(a.state.territories)) {
    if (t.owner !== a.myId || t.troops < 2) continue;
    const r = bd.territories.findIndex(x => x.id === id);
    const enem = [...(bd.adjacent[r] || [])].map(n => bd.territories[n].id).filter(n => a.state.territories[n].owner && a.state.territories[n].owner !== a.myId);
    if (enem.length) return { from: id, fromR: r, to: enem[0], toR: [...(bd.adjacent[r] || [])].find(n => bd.territories[n].id === enem[0]) };
  }
  return null;
});
console.log('duel', JSON.stringify(duel));
const pts = await p.evaluate((d) => {
  const bd = window.__risky.board;
  const pt = (r) => { const t = bd.territories[r]; const c = t.cells[Math.floor(t.cells.length/2)]; const gx = c % 30, gy = Math.floor(c/30); const z = bd.cam.zoom; return { x: (gx-gy)*46*z + bd.cam.x, y: (gx+gy)*23*z + bd.cam.y }; };
  // comprobar qué región devuelve regionAt en esos puntos
  const p1 = pt(d.fromR), p2 = pt(d.toR);
  return { p1, p2, r1: bd.regionAt(p1.x, p1.y), r2: bd.regionAt(p2.x, p2.y), scale: bd.world.scale.x, cam: bd.cam };
}, duel);
console.log('puntos', JSON.stringify(pts));
await b.close();
