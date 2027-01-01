import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 820 } });
p.on('console', m => { const t = m.text(); if (/DBG|rechazada/.test(t)) console.log(t.slice(0,200)); });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('http://127.0.0.1:8097/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2300);
await p.evaluate(() => window.__risky.startSolo(1,'normal'));
await p.waitForTimeout(2400);
const r = await p.evaluate(() => {
  const a = window.__risky;
  a.autoReinforce();
  const out = { phase: a.state.phase, pending: a.state.pending, myTurn: a.myTurn };
  const from = Object.keys(a.state.territories).find(k => a.state.territories[k].owner === a.myId && a.state.territories[k].troops > 1 && a.legalTargetsFor(k).length);
  out.from = from; out.targets = from ? a.legalTargetsFor(from) : [];
  if (from) {
    a.tapTerritory(from);
    out.selected = a.selected;
    const to = out.targets[0];
    a.tapTerritory(to);
    out.after = { overlays: document.querySelectorAll('#scene-root > *').length, choice: !!document.querySelector('#hud .choice-bar'), attacking: a.attacking };
  }
  return out;
});
console.log(JSON.stringify(r, null, 1));
await p.waitForTimeout(2500);
console.log('tras animación:', JSON.stringify(await p.evaluate(() => ({ choice: !!document.querySelector('#hud .choice-bar'), phase: window.__risky.state.phase }))));
await b.close();
