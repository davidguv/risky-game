import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
for (const id of ['world','galaxy','middle','asturias']) {
  const p = await b.newPage({ viewport: { width: 420, height: 880 }, deviceScaleFactor: 2 });
  await p.goto('http://127.0.0.1:8097/?fast=1&test=1', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(2000);
  await p.evaluate(async (mapId) => {
    const a = window.__risky;
    a.startSolo(2, 'normal', { mapId });
  }, id);
  await p.waitForTimeout(2500); // dar tiempo al encuadre
  await p.evaluate(() => { const a = window.__risky; a.board.refit(); a.render(); });
  await p.waitForTimeout(800);
  await p.screenshot({ path: `/tmp/map-${id}.png` });
  await p.close();
}
await b.close();
