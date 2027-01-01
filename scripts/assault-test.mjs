/* El asalto SIEMPRE termina: ni bucles ni ataques eternos. Se prueba con muchos combates. */
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--renderer-process-limit=1'] });
let fails = 0; const ok=(c,m)=>{console.log(c?'  OK  '+m:'FALLA  '+m); if(!c) fails++;};

for (const [label, url] of [['rápido','http://127.0.0.1:8097/?fast=1&test=1'], ['con animación','http://127.0.0.1:8097/']]) {
  const p = await b.newPage({ viewport: { width: 400, height: 820 } });
  const errs=[]; p.on('pageerror', e=>errs.push(e.message.slice(0,100)));
  await p.goto(url, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(2200);
  const res = await p.evaluate(async () => {
    const a = window.__risky;
    a.startSolo(1, 'normal');
    await new Promise(r=>setTimeout(r,400));
    a.autoReinforce();
    const out = [];
    for (let n = 0; n < 6; n++) {
      const plan = a.bestAttackForTests ? a.bestAttackForTests() : null;
      let pick = null;
      for (const [id, t] of Object.entries(a.state.territories)) {
        if (t.owner !== a.myId || t.troops < 2) continue;
        const tg = a.legalTargetsFor(id);
        if (tg.length) { pick = { from: id, to: tg[0] }; break; }
      }
      if (!pick) break;
      const t0 = performance.now();
      a.tapTerritory(pick.from);
      if (a.selected !== pick.from) a.tapTerritory(pick.from);
      a.tapTerritory(pick.to);
      // esperar a que el asalto termine, con tope de 15 s
      let waited = 0;
      while (a.attacking && waited < 15000) {
        await new Promise(r=>setTimeout(r,100));
        waited += 100;
      }
      out.push({ ms: Math.round(performance.now()-t0), stuck: !!a.attacking, atk: a.state.territories[pick.from].troops, def: a.state.territories[pick.to].troops, owner: a.state.territories[pick.to].owner === a.myId });
      a.selected = null;
      if (a.state.phase === 'done') break;
    }
    return { assaults: out };
  });
  const stuck = res.assaults.filter(x => x.stuck);
  const maxMs = Math.max(...res.assaults.map(x => x.ms), 0);
  console.log(`  ${label}: ${res.assaults.length} asaltos, máx ${maxMs} ms, atascados ${stuck.length}`);
  ok(stuck.length === 0, `${label}: ningún asalto se queda en bucle`);
  ok(maxMs < 12000, `${label}: los asaltos duran menos de 12 s (máx ${maxMs} ms)`);
  if (errs.length) { console.log('  errores:', errs.slice(0,2)); fails++; }
  await p.close();
}
console.log(fails ? `${fails} FALLOS` : 'ASALTOS OK');
await b.close();
process.exit(fails?1:0);
