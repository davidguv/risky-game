import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 820 } });
p.on('console', m => { const t=m.text(); if(/MV|rechazada/.test(t)) console.log(t.slice(0,160)); });
await p.goto('http://127.0.0.1:8097/?fast=1&test=1', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2200);
await p.evaluate(() => window.__risky.startSolo(1,'normal'));
await p.waitForTimeout(2400);
await p.evaluate(() => window.__risky.autoReinforce());
await p.waitForTimeout(400);
const par = await p.evaluate(() => {
  const a = window.__risky;
  a.setMode('move');
  for (const [id, t] of Object.entries(a.state.territories)) {
    if (t.owner !== a.myId || t.troops < 2) continue;
    a.selected = id; const tg = a.legalTargets(); a.selected = null;
    if (tg.length) return { from: id, to: tg[0] };
  }
  return null;
});
console.log('par', JSON.stringify(par));
await p.evaluate((d) => {
  const a = window.__risky;
  const orig = a.tapTerritory.bind(a);
  a.tapTerritory = (id) => {
    console.log('MV tap', id, 'mode', a.mode, 'sel', a.selected, 'phase', a.state.phase);
    const before = a.state.territories[d.to].troops;
    orig(id);
    console.log('MV →', 'sel', a.selected, 'mode', a.mode, 'destino tropas', before, '→', a.state.territories[d.to].troops);
  };
  a.tapTerritory(d.from);
  a.tapTerritory(d.to);
}, par);
await p.waitForTimeout(600);
console.log('estado final:', JSON.stringify(await p.evaluate((d)=>({from: window.__risky.state.territories[d.from].troops, to: window.__risky.state.territories[d.to].troops, mode: window.__risky.mode}), par)));
await b.close();
