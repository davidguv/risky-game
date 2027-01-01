import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 420, height: 880 }, deviceScaleFactor: 2 });
const errs=[]; p.on('pageerror', e=>errs.push(e.message.slice(0,120)));
await p.goto('http://127.0.0.1:8097/?fast=1', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2200);
const r = await p.evaluate(async () => {
  const a = window.__risky;
  a.startSolo(2, 'normal', { fog: true });
  await new Promise(r => setTimeout(r, 400));
  a.autoReinforce();
  await new Promise(r => setTimeout(r, 300));
  return { fog: !!a.state.settings?.fog, layers: a.board.fogLayer?.children.length, memory: a.board.fogMemory?.size };
});
console.log(JSON.stringify(r), 'errs', errs.slice(0,2));
await p.screenshot({ path: '/tmp/fog.png' });
await b.close();
