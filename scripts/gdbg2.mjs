import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 420, height: 880 } });
const errs=[]; p.on('pageerror', e=>errs.push(e.message.slice(0,140)));
p.on('console', m=>m.type()==='error' && errs.push(m.text().slice(0,140)));
await p.goto('http://127.0.0.1:8097/?s=abc12', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(5000);
const st = await p.evaluate(() => ({
  room: window.__risky.state.room,
  phase: window.__risky.state.phase,
  keys: Object.keys(localStorage).filter(k=>k.startsWith('risky:')),
  persistCalled: typeof window.__risky.persist,
}));
console.log(JSON.stringify(st), 'errs:', errs.slice(0,2));
await b.close();
