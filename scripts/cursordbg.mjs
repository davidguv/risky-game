import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 800, height: 700 } });
p.on('console', m => { const t = m.text(); if (t.includes('[cursor]')) console.log(t); });
await p.goto('http://127.0.0.1:8097/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(1500);
await p.evaluate(() => { window.__riskyDebugCursor = true; });
const r = await p.evaluate(() => {
  const a = window.__risky;
  a.startSolo(1, 'normal');
  let g = 0;
  while (a.state.pending > 0 && g++ < 40) {
    const own = Object.keys(a.state.territories).find(k => a.state.territories[k].owner === a.myId);
    a.act({ type: 'reinforce', territories: [own], armies: 1 });
  }
  const id = Object.keys(a.state.territories).find(k => a.state.territories[k].owner === a.myId && a.state.territories[k].troops > 1);
  a.tapTerritory(id);
  return { id, selected: a.selected, sel: a.board.selector };
});
console.log(JSON.stringify(r));
await p.waitForTimeout(300);
await b.close();
