import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 820 } });
p.on('console', m => { const t=m.text(); if(/rechazada|REPRO/.test(t)) console.log(t.slice(0,140)); });
await p.goto('http://127.0.0.1:8097/?fast=1&test=1', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2200);
await p.evaluate(() => window.__risky.startSolo(1,'normal'));
await p.waitForTimeout(2400);
const r = await p.evaluate(async () => {
  const a = window.__risky;
  const out = { pendingAntes: a.state.pending };
  // el jugador reparte primero con el botón
  a.autoReinforce();
  out.pendingTrasRepartir = a.state.pending;
  out.faseTrasRepartir = a.state.phase;
  let pick = null;
  for (const [id, t] of Object.entries(a.state.territories)) {
    if (t.owner !== a.myId || t.troops < 2) continue;
    const tg = a.legalTargetsFor(id);
    if (tg.length) { pick = { from: id, to: tg[0] }; break; }
  }
  out.pick = pick;
  if (!pick) return out;
  const antes = a.state.territories[pick.to].troops;
  a.tapTerritory(pick.from);
  if (a.selected !== pick.from) a.tapTerritory(pick.from);
  a.tapTerritory(pick.to);
  let w = 0;
  while (a.attacking && w < 9000) { await new Promise(r=>setTimeout(r,100)); w += 100; }
  out.pendingDespues = a.state.pending;
  out.fase = a.state.phase;
  out.defensor = { antes, despues: a.state.territories[pick.to].troops, mio: a.state.territories[pick.to].owner === a.myId };
  out.bucle = w >= 9000;
  return out;
});
console.log(JSON.stringify(r, null, 1));
await b.close();
