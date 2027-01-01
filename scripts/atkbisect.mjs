import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 420, height: 880 } });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('http://127.0.0.1:8097/?fast=1&test=1', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2000);
const r = await p.evaluate(async () => {
  const a = window.__risky;
  a.startSolo(1, 'normal');
  await new Promise(r => setTimeout(r, 200));
  a.autoReinforce();
  const from = Object.keys(a.state.territories).find(k => a.state.territories[k].owner === a.myId && a.state.territories[k].troops >= 4 && a.legalTargetsFor(k).length);
  const to = a.legalTargetsFor(from)[0];
  const before = { from: a.state.territories[from].troops, to: a.state.territories[to].troops, toOwner: a.state.territories[to].owner };
  a.tapTerritory(from);
  a.tapTerritory(to);
  // en modo fast la animación es instantánea
  await new Promise(r => setTimeout(r, 600));
  const after = { from: a.state.territories[from].troops, to: a.state.territories[to].troops, toOwner: a.state.territories[to].owner };
  return { from, to, before, after, myId: a.myId, attacking: a.attacking, overlays: document.querySelectorAll('#scene-root > *').length };
});
console.log(JSON.stringify(r, null, 1));
await b.close();
