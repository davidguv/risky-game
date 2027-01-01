import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 420, height: 880 } });
await p.goto('http://127.0.0.1:8097/', { waitUntil: 'domcontentloaded' });   // SIN fast: animación real
await p.waitForTimeout(2000);
const r = await p.evaluate(async () => {
  const a = window.__risky;
  a.startSolo(1, 'normal');
  await new Promise(r => setTimeout(r, 200));
  a.autoReinforce();
  const from = Object.keys(a.state.territories).find(k => a.state.territories[k].owner === a.myId && a.state.territories[k].troops >= 4 && a.legalTargetsFor(k).length);
  const to = a.legalTargetsFor(from)[0];
  const trace = [];
  const origAct = a.act.bind(a);
  a.act = (ac) => {
    if (ac.type === 'attack') trace.push({ kind: 'act', dice: ac.dice, fromT: a.state.territories[ac.from].troops, toT: a.state.territories[ac.to].troops, toOwner: a.state.territories[ac.to].owner });
    const res = origAct(ac);
    if (ac.type === 'attack') trace.push({ kind: 'after', fromT: a.state.territories[ac.from].troops, toT: a.state.territories[ac.to].troops, toOwner: a.state.territories[ac.to].owner });
    return res;
  };
  a.tapTerritory(from); a.tapTerritory(to);
  for (let i = 0; i < 90 && a.attacking; i++) await new Promise(r => setTimeout(r, 100));
  return { from, to, trace, f: a.state.territories[from].troops, t: a.state.territories[to].troops, o: a.state.territories[to].owner, overlays: document.querySelectorAll('#scene-root > *').length };
});
console.log(JSON.stringify(r, null, 1).slice(0, 1800));
await b.close();
