import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 820 } });
p.on('console', m => { const t=m.text(); if(/MV/.test(t)) console.log(t.slice(0,150)); });
await p.goto('http://127.0.0.1:8097/?fast=1&test=1', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2200);
const r = await p.evaluate(() => {
  const a = window.__risky;
  a.startSolo(1,'normal');
  return null;
});
void r;
await p.waitForTimeout(2400);
const info = await p.evaluate(() => {
  const a = window.__risky;
  a.autoReinforce();
  a.setMode('move');
  const orig = a.tapTerritory.bind(a);
  a.tapTerritory = (id) => {
    console.log('MV tap', id, 'mode', a.mode, 'sel', a.selected, 'myTurn', a.myTurn);
    orig(id);
    console.log('MV  → sel', a.selected);
  };
  // un territorio propio con 2+ tropas
  const id = Object.keys(a.state.territories).find(k => a.state.territories[k].owner === a.myId && a.state.territories[k].troops > 1);
  return { id, troops: a.state.territories[id].troops, mode: a.mode, phase: a.state.phase };
});
console.log('info', JSON.stringify(info));
await p.evaluate((id) => window.__risky.tapTerritory(id), info.id);
await p.waitForTimeout(400);
console.log('selected tras tap directo:', await p.evaluate(()=>window.__risky.selected));
await b.close();
