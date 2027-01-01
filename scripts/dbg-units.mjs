import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage({ viewport: { width: 390, height: 760 } });
const L = [];
p.on('pageerror', (e) => L.push('ERR ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') L.push(m.text().slice(0, 200)); });
await p.goto('http://10.60.31.250:8097/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2500);
await p.evaluate(() => { const a = window.__risky; a.startSolo(2, 'normal'); });
await p.waitForTimeout(3000);
const info = await p.evaluate(() => {
  const a = window.__risky;
  const bd = a.board;
  return {
    unitsChildren: bd.units.children.length,
    unitsCreated: bd.unitsCreated,
    tints: bd.tints.length,
    terr: bd.territories.length,
    sampleOwner: Object.values(a.state.territories).filter(t => t.owner).length,
    state_phase: a.state.phase,
    firstId: bd.territories[0]?.id,
    stateKeys: Object.keys(a.state.territories).slice(0, 3),
  };
});
console.log(JSON.stringify(info));
console.log('errs', L.slice(0, 3));
await p.screenshot({ path: '/tmp/risknew/dbg-units.png' });
await b.close();
