import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 820 } });
p.on('pageerror', e => console.log('ERR', e.message));
p.on('console', m => m.type()==='error' && console.log('CERR', m.text().slice(0,150)));
await p.goto('http://127.0.0.1:8097/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2200);
await p.evaluate(() => window.__risky.startSolo(1,'normal'));
await p.waitForTimeout(2200);
const r = await p.evaluate(async () => {
  const a = window.__risky;
  a.autoReinforce();
  const from = Object.keys(a.state.territories).find(k => a.state.territories[k].owner === a.myId && a.state.territories[k].troops >= 3 && a.legalTargetsFor(k).length);
  const to = a.legalTargetsFor(from)[0];
  const t0 = performance.now();
  a.tapTerritory(from);
  a.tapTerritory(to);
  const seen = [];
  for (let i=0;i<70;i++) {
    await new Promise(r=>setTimeout(r,100));
    const bar = document.querySelector('#hud .choice-bar');
    if (bar) { seen.push(Math.round(performance.now()-t0)); break; }
  }
  return { from, to, atkStart: 3, seenAt: seen, attacking: a.attacking, hint: document.querySelector('#hud .tray-hint')?.textContent };
});
console.log(JSON.stringify(r));
await b.close();
