/* Reproducir: conquistar dejando tropas sin repartir → ¿se queda en bucle? */
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 820 } });
p.on('console', m => { const t=m.text(); if(/rechazada|REPRO/.test(t)) console.log(t.slice(0,150)); });
p.on('pageerror', e => console.log('ERR', e.message.slice(0,100)));
await p.goto('http://127.0.0.1:8097/?fast=1&test=1', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2200);
await p.evaluate(() => window.__risky.startSolo(1,'normal'));
await p.waitForTimeout(2400);
const r = await p.evaluate(async () => {
  const a = window.__risky;
  // DEJAR tropas sin repartir A PROPÓSITO (el caso que reporta el usuario)
  const pendingInicial = a.state.pending;
  // colocar solo una
  const own = Object.keys(a.state.territories).find(k => a.state.territories[k].owner === a.myId);
  a.tapTerritory(own);
  const out = { pendingInicial, pendingTrasUno: a.state.pending, fase: a.state.phase };
  // ahora buscar un ataque
  let pick = null;
  for (const [id, t] of Object.entries(a.state.territories)) {
    if (t.owner !== a.myId || t.troops < 2) continue;
    const tg = a.legalTargetsFor(id);
    if (tg.length) { pick = { from: id, to: tg[0] }; break; }
  }
  out.pick = pick;
  if (pick) {
    a.tapTerritory(pick.from);
    a.tapTerritory(pick.to);
    // esperar hasta 8 s
    let w = 0;
    while (a.attacking && w < 8000) { await new Promise(r=>setTimeout(r,100)); w += 100; }
    out.quedóAtacando = !!a.attacking;
    out.tropas = { from: a.state.territories[pick.from].troops, to: a.state.territories[pick.to].troops, owner: a.state.territories[pick.to].owner === a.myId };
  }
  return out;
});
console.log(JSON.stringify(r, null, 1));
await b.close();
