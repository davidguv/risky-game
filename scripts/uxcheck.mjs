import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 820 } });
await p.goto('http://127.0.0.1:8097/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2200);
await p.evaluate(() => window.__risky.startSolo(2, 'normal'));
await p.waitForTimeout(2400);
const r = await p.evaluate(() => {
  const q = (sel) => { const e = document.querySelector(sel); if (!e) return 'NO EXISTE'; const cs = getComputedStyle(e); const b = e.getBoundingClientRect(); return { display: cs.display, visibility: cs.visibility, opacity: cs.opacity, rect: [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)] }; };
  return {
    tray: q('#hud .tray'),
    trayButtons: [...document.querySelectorAll('#hud .tray-actions button')].map(b => ({ t: b.textContent.trim(), disabled: b.disabled, vis: getComputedStyle(b).display })),
    hudBottom: q('#hud .hud-bottom'),
    hudTop: q('#hud .hud-top'),
  };
});
console.log(JSON.stringify(r, null, 1));
await b.close();
