import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 420, height: 880 }, deviceScaleFactor: 2 });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('http://127.0.0.1:8097/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2200);
await p.evaluate(() => window.__risky.startSolo(1,'normal'));
await p.waitForTimeout(2200);
await p.evaluate(() => {
  const a = window.__risky;
  a.autoReinforce();
  const from = Object.keys(a.state.territories).find(k => a.state.territories[k].owner === a.myId && a.state.territories[k].troops >= 3 && a.legalTargetsFor(k).length);
  window.__duel = { from, to: a.legalTargetsFor(from)[0] };
  a.tapTerritory(from);
  a.tapTerritory(window.__duel.to);
});
// captura a media animación
await p.waitForTimeout(900);
await p.screenshot({ path: '/tmp/clash-mid.png' });
await p.waitForTimeout(1900);
await p.screenshot({ path: '/tmp/clash-choice.png' });
const st = await p.evaluate(() => ({ choice: !!document.querySelector('#hud .choice-bar'), text: document.querySelector('#hud .choice-title')?.textContent }));
console.log(JSON.stringify(st));
// pulsa Seguir
const seguir = p.locator('#hud .choice-bar .btn', { hasText: /Seguir/i }).first();
if (await seguir.count()) { await seguir.click(); await p.waitForTimeout(2600); }
console.log('tras seguir:', JSON.stringify(await p.evaluate(() => ({ choice: !!document.querySelector('#hud .choice-bar'), atk: window.__risky.state.territories[window.__duel.from].troops, def: window.__risky.state.territories[window.__duel.to].troops }))));
await b.close();
