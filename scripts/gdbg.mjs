import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const ctx = await b.newContext({ viewport: { width: 420, height: 880 } });
const p = await ctx.newPage();
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('http://127.0.0.1:8097/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2000);
// simular invitado: guardar preferencias y unirse a una sala
await p.evaluate(() => localStorage.setItem('risky:prefs', JSON.stringify({ name: 'Inv', color: 'cobalto' })));
await p.goto('http://127.0.0.1:8097/?s=abc12', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(4000);
const st = await p.evaluate(() => ({ room: window.__risky.state.room, phase: window.__risky.state.phase, stored: Object.keys(localStorage).filter(k=>k.startsWith('risky:')) }));
console.log(JSON.stringify(st));
await b.close();
