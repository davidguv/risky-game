/* Repetir asaltos hasta encontrar el caso en que no causa bajas, y capturar el porqué. */
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 820 } });
const logs = [];
p.on('console', m => { const t = m.text(); if (/rechazada|CASO/.test(t)) logs.push(t.slice(0,150)); });
await p.goto('http://127.0.0.1:8097/?fast=1&test=1', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2200);
await p.evaluate(() => window.__risky.startSolo(2,'normal'));
await p.waitForTimeout(2400);
const r = await p.evaluate(async () => {
  const a = window.__risky;
  const casos = [];
  for (let n = 0; n < 40; n++) {
    if (a.state.phase === 'done') break;
    // cerrar ventanas
    while (document.querySelector('#scene-root > *')) {
      const btn = document.querySelector('#scene-root .sheet .btn.primary');
      if (btn) btn.click(); else document.querySelector('#scene-root > *').remove();
      await new Promise(r=>setTimeout(r,80));
    }
    if (a.state.pending > 0) a.autoReinforce();
    let pick = null;
    for (const [id, t] of Object.entries(a.state.territories)) {
      if (t.owner !== a.myId || t.troops < 2) continue;
      const tg = a.legalTargetsFor(id);
      if (tg.length) { pick = { from: id, to: tg[0] }; break; }
    }
    if (!pick) break;
    const antes = { f: a.state.territories[pick.from].troops, t: a.state.territories[pick.to].troops, phase: a.state.phase, pending: a.state.pending };
    a.tapTerritory(pick.from);
    if (a.selected !== pick.from) a.tapTerritory(pick.from);
    a.tapTerritory(pick.to);
    let w = 0;
    while (a.attacking && w < 8000) { await new Promise(r=>setTimeout(r,80)); w += 80; }
    a.selected = null;
    const despues = { f: a.state.territories[pick.from].troops, t: a.state.territories[pick.to].troops, owner: a.state.territories[pick.to].owner === a.myId };
    const cambio = antes.f !== despues.f || antes.t !== despues.t || despues.owner || antes.t === 0;
    if (!cambio) casos.push({ n, pick, antes, despues, bucle: w >= 8000 });
  }
  return { casos, total: casos.length };
});
console.log(JSON.stringify(r, null, 1).slice(0, 1200));
console.log('logs:', logs.slice(-3).join(' | '));
await b.close();
