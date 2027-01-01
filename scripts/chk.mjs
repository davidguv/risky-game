import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 820 } });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('http://127.0.0.1:8097/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2300);
await p.evaluate(() => window.__risky.startSolo(1,'normal'));
await p.waitForTimeout(2400);
await p.evaluate(() => {
  const a = window.__risky;
  a.autoReinforce();
  const from = Object.keys(a.state.territories).find(k => a.state.territories[k].owner === a.myId && a.state.territories[k].troops > 1 && a.legalTargetsFor(k).length);
  a.tapTerritory(from);
  a.tapTerritory(a.legalTargetsFor(from)[0]);
});
for (const t of [1200, 2400, 3600]) {
  await p.waitForTimeout(1200);
  console.log(t, JSON.stringify(await p.evaluate(() => ({ choice: !!document.querySelector('#hud .choice-bar'), attacking: window.__risky.attacking, troops: Object.values(window.__risky.state.territories).filter(t=>t.owner===window.__risky.myId).reduce((s,t)=>s+t.troops,0) }))));
}
await p.screenshot({ path: '/tmp/clash.png' });
await b.close();
