import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 820 } });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('http://127.0.0.1:8097/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2200);
await p.evaluate(() => window.__risky.startSolo(1,'normal'));
await p.waitForTimeout(2200);
const info = await p.evaluate(() => {
  const a = window.__risky;
  a.autoReinforce();
  const mine = Object.entries(a.state.territories).filter(([,t])=>t.owner===a.myId);
  const withT = mine.filter(([,t])=>t.troops>=4).length;
  const maxT = Math.max(...mine.map(([,t])=>t.troops));
  const cand = mine.filter(([id,t])=>a.legalTargetsFor(id).length).map(([id,t])=>id+':'+t.troops);
  return { phase: a.state.phase, pending: a.state.pending, mine: mine.length, withT, maxT, cand: cand.slice(0,5) };
});
console.log(JSON.stringify(info));
await b.close();
