/* Mover tropas: ¿funciona el modo 'Mover'? */
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 820 } });
p.on('console', m => { const t=m.text(); if(/MOVE|rechazada/.test(t)) console.log(t.slice(0,140)); });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('http://127.0.0.1:8097/?fast=1&test=1', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2200);
await p.evaluate(() => window.__risky.startSolo(1, 'normal'));
await p.waitForTimeout(2400);
const r = await p.evaluate(() => {
  const a = window.__risky;
  a.autoReinforce();
  const out = { fase: a.state.phase, modoInicial: a.mode };
  // poner modo mover
  a.setMode('move');
  out.modoTrasPulsar = a.mode;
  // buscar dos territorios míos conectados con tropas
  let par = null;
  for (const [id, t] of Object.entries(a.state.territories)) {
    if (t.owner !== a.myId || t.troops < 2) continue;
    const dest = a.legalTargetsFor(id).filter(n => a.state.territories[n].owner === a.myId);
    const nb = Object.keys(a.state.territories).filter(k => a.state.territories[k].owner === a.myId && (window.__risky.board ? true : true));
    if (dest.length) { par = { from: id, to: dest[0] }; break; }
    void nb;
  }
  out.par = par;
  if (par) {
    const before = a.state.territories[par.to].troops;
    a.tapTerritory(par.from);
    out.selected = a.selected;
    a.tapTerritory(par.to);
    out.after = { origen: a.state.territories[par.from].troops, destino: a.state.territories[par.to].troops, antes: before, modoFinal: a.mode };
  }
  return out;
});
console.log(JSON.stringify(r, null, 1));
await b.close();
