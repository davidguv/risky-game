import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
await p.goto('http://127.0.0.1:8097/?fast=1', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2300);
await p.evaluate(() => window.__risky.startSolo(2,'normal'));
await p.waitForTimeout(2400);
await p.evaluate(() => window.__risky.autoReinforce());
await p.waitForTimeout(600);
const check = await p.evaluate(() => {
  const a = window.__risky, bd = a.board;
  // comprobar que cada ejército está sobre tierra
  let offLand = 0;
  for (const t of bd.territories) {
    const st = a.state.territories[t.id];
    if (!st?.owner) continue;
    const cell = t.cell ?? (Math.floor(t.cy) * 64 + Math.floor(t.cx));
    if (bd.regionOfCell[cell] < 0) offLand++;
  }
  return { offLand, territories: bd.territories.length };
});
console.log(JSON.stringify(check));
await p.screenshot({ path: '/tmp/desktop.png' });
await b.close();
