import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 820 } });
p.on('console', m => { const t=m.text(); if(/ANIM|rechazada/.test(t)) console.log(t.slice(0,180)); });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('http://127.0.0.1:8097/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2200);
await p.evaluate(() => window.__risky.startSolo(1,'normal'));
await p.waitForTimeout(2200);
const r = await p.evaluate(async () => {
  const a = window.__risky;
  a.autoReinforce();
  const from = Object.keys(a.state.territories).find(k => a.state.territories[k].owner === a.myId && a.state.territories[k].troops > 1 && a.legalTargetsFor(k).length);
  const to = a.legalTargetsFor(from)[0];
  const t0 = performance.now();
  console.log('ANIM start', from, to, a.state.territories[from].troops, a.state.territories[to].troops);
  a.tapTerritory(from); a.tapTerritory(to);
  // esperar a que attacking termine o 4s
  for (let i=0;i<40 && a.attacking;i++) await new Promise(r=>setTimeout(r,100));
  return { ms: Math.round(performance.now()-t0), choice: !!document.querySelector('#hud .choice-bar'), atk: a.state.territories[from].troops, def: a.state.territories[to].troops };
});
console.log(JSON.stringify(r));
await b.close();
