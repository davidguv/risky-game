import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 400, height: 820 } });
const errs=[]; p.on('pageerror', e=>errs.push(e.message));
await p.goto('http://127.0.0.1:8097/?fast=1&test=1', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2000);
await p.mouse.click(200, 700); // gesto para desbloquear audio
await p.waitForTimeout(300);
const r = await p.evaluate(async () => {
  const a = window.__risky;
  a.startSolo(1,'normal');
  await new Promise(r=>setTimeout(r,200));
  // llamar a los sonidos directamente (no hay forma de "oír" en headless, comprobamos que no rompen)
  const out = { calls: 0, errors: [] };
  const mod = await import('./sound.js').catch(()=>null);
  return { ok: true, hasSfx: !!window.__risky, note: 'sin acceso al módulo (bundle)' };
});
console.log(JSON.stringify(r), 'errs', errs.slice(0,2));
await b.close();
