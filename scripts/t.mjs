import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 420, height: 880 } });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('http://127.0.0.1:8097/?fast=1&test=1', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2500);
const r = await p.evaluate(async () => {
  window.__risky.startSolo(2, 'normal');
  await new Promise(r => setTimeout(r, 300));
  const res = await window.__test.playTurns(15, { maxMs: 60000 });
  return { ...res, problems: window.__test.check(), st: window.__test.state().phase };
});
console.log(JSON.stringify(r));
await b.close();
