import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 420, height: 880 } });
p.on('console', m => { const t=m.text(); if(/ROUND|rechazada/.test(t)) console.log(t.slice(0,160)); });
await p.goto('http://127.0.0.1:8097/?fast=1&test=1', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2000);
const r = await p.evaluate(async () => {
  const a = window.__risky;
  a.startSolo(1, 'normal');
  await new Promise(r => setTimeout(r, 200));
  a.autoReinforce();
  const from = Object.keys(a.state.territories).find(k => a.state.territories[k].owner === a.myId && a.state.territories[k].troops >= 4 && a.legalTargetsFor(k).length);
  const to = a.legalTargetsFor(from)[0];
  // interceptar act para ver cada ataque
  const orig = a.act.bind(a);
  a.act = (act2) => { if (act2.type==='attack') console.log('ROUND dice', JSON.stringify(act2.dice), 'from', a.state.territories[act2.from].troops, 'to', a.state.territories[act2.to].troops); return orig(act2); };
  a.tapTerritory(from); a.tapTerritory(to);
  await new Promise(r => setTimeout(r, 800));
  return { from, to, f: a.state.territories[from].troops, t: a.state.territories[to].troops };
});
console.log(JSON.stringify(r));
await b.close();
