import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 420, height: 880 }, deviceScaleFactor: 2 });
await p.goto('http://127.0.0.1:8097/?fast=1', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2000);
const info = await p.evaluate(async () => {
  const a = window.__risky;
  a.startSolo(1, 'normal');
  await new Promise(r => setTimeout(r, 200));
  a.autoReinforce();
  // busca un ataque que conquiste seguro: muchas tropas vs 1
  let pick = null;
  for (const [id, t] of Object.entries(a.state.territories)) {
    if (t.owner !== a.myId || t.troops < 3) continue;
    for (const n of a.legalTargetsFor(id)) {
      if (a.state.territories[n].troops === 1) { pick = { from: id, to: n, troops: t.troops }; break; }
    }
    if (pick) break;
  }
  a.tapTerritory(pick.from); a.tapTerritory(pick.to);
  await new Promise(r => setTimeout(r, 900));
  return { pick, owner: a.state.territories[pick.to].owner, myId: a.myId, tiles: a.board.tints.length };
});
console.log(JSON.stringify(info));
await p.screenshot({ path: '/tmp/conquista.png' });
await b.close();
