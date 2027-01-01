import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 800, height: 700 } });
await p.goto('http://127.0.0.1:8097/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(1500);
const r = await p.evaluate(async () => {
  const lib = await import('./app.js').catch(() => null);
  void lib;
  const g = new (window.PIXI?.Graphics ?? Object)();
  return { hasPixi: !!window.PIXI, keys: Object.keys(g).slice(0, 5) };
});
console.log(JSON.stringify(r));
await b.close();
