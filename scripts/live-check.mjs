import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const p = await b.newPage({ viewport: { width: 340, height: 620 } });
const L = [];
p.on('console', (m) => { if (m.type() === 'error') L.push(m.text().slice(0, 200)); });
p.on('pageerror', (e) => L.push('ERR ' + e.message));
await p.goto('https://davidguv.github.io/risky-game/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(4000);
const r = await p.evaluate(() => ({
  app: !!window.__risky,
  board: !!document.querySelector('#map-root canvas'),
  card: !!document.querySelector('#scene-root .card'),
  peer: typeof window.Peer,
  title: document.title,
}));
console.log(JSON.stringify(r), 'errores:', L.length ? L.slice(0, 3) : 'ninguno');
await p.screenshot({ path: '/tmp/risknew/live-home.png' });
await b.close();
