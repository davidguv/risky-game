import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 820 } });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('http://127.0.0.1:8097/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2200);
await p.evaluate(() => window.__risky.startSolo(1,'normal'));
await p.waitForTimeout(2200);
const r = await p.evaluate(async () => {
  const a = window.__risky;
  a.autoReinforce();
  // concentra todas las tropas posibles en un solo territorio para tener un ataque largo
  let g = 0;
  while (a.state.pending > 0 && g++ < 40) {
    const own = Object.keys(a.state.territories).find(k => a.state.territories[k].owner === a.myId);
    a.act({ type: 'reinforce', territories: [own], armies: 1 });
  }
  // busca un ataque con muchas tropas para que queden varias rondas
  let best = null;
  for (const [id, t] of Object.entries(a.state.territories)) {
    if (t.owner !== a.myId || t.troops < 4) continue;
    const tg = a.legalTargetsFor(id);
    if (tg.length && (!best || t.troops > best.troops)) best = { id, to: tg[0], troops: t.troops };
  }
  if (!best) return { skip: true };
  a.tapTerritory(best.id); a.tapTerritory(best.to);
  let choiceSeen = false;
  for (let i=0;i<50;i++) { await new Promise(r=>setTimeout(r,100)); if (document.querySelector('#hud .choice-bar')) { choiceSeen = true; break; } }
  return { from: best.id, troops: best.troops, choiceSeen, choiceText: document.querySelector('#hud .choice-title')?.textContent };
});
console.log(JSON.stringify(r));
await p.screenshot({ path: '/tmp/clash2.png' });
await b.close();
