/* Caza del bucle: muchos asaltos seguidos con clics y con la API, midiendo si alguno se cuelga. */
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--renderer-process-limit=1'] });
let fails = 0; const ok=(c,m)=>{console.log(c?'  OK  '+m:'FALLA  '+m); if(!c) fails++;};

for (const [label, url] of [['rápido','http://127.0.0.1:8097/?fast=1&test=1'], ['animado','http://127.0.0.1:8097/']]) {
  const p = await b.newPage({ viewport: { width: 400, height: 820 } });
  const errs=[]; p.on('pageerror', e=>errs.push(e.message.slice(0,100)));
  await p.goto(url, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(2200);
  const res = await p.evaluate(async () => {
    const a = window.__risky;
    a.startSolo(2, 'normal');
    await new Promise(r=>setTimeout(r,400));
    const out = [];
    // 25 asaltos: los suficientes para toparse con una conquista y con un empate
    for (let n = 0; n < 25; n++) {
      if (a.state.phase === 'done') break;
      // cerrar cualquier ventana abierta (ocupación, etc.)
      while (document.querySelector('#scene-root > *')) {
        const btn = document.querySelector('#scene-root .sheet .btn.primary');
        if (btn) btn.click();
        else document.querySelector('#scene-root > *')?.remove();
        await new Promise(r=>setTimeout(r,120));
      }
      // rellenar refuerzos si toca
      if (a.state.pending > 0) a.autoReinforce();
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
      let waited = 0;
      while (a.attacking && waited < 14000) { await new Promise(r=>setTimeout(r,100)); waited += 100; }
      out.push({ ms: Math.round(performance.now()-t0), stuck: !!a.attacking, owner: a.state.territories[pick.to]?.owner === a.myId });
      a.selected = null;
    }
    // cerrar ventanas pendientes al final
    while (document.querySelector('#scene-root > *')) {
      const btn = document.querySelector('#scene-root .sheet .btn.primary');
      if (btn) btn.click(); else document.querySelector('#scene-root > *')?.remove();
      await new Promise(r=>setTimeout(r,100));
    }
    return { assaults: out, attacking: !!a.attacking };
  });
  const stuck = res.assaults.filter(x => x.stuck);
  const maxMs = Math.max(...res.assaults.map(x => x.ms), 0);
  const conquests = res.assaults.filter(x => x.owner).length;
  console.log(`  ${label}: ${res.assaults.length} asaltos (${conquests} conquistas), máx ${maxMs} ms, atascados ${stuck.length}`);
  ok(stuck.length === 0, `${label}: ninguno se queda en bucle`);
  ok(!res.attacking, `${label}: attacking queda en false al terminar`);
  ok(maxMs < 13000, `${label}: duración máxima ${maxMs} ms`);
  if (errs.length) { console.log('  errores:', errs.slice(0,2)); fails++; }
  await p.close();
}
console.log(fails ? `${fails} FALLOS` : 'BUCLE: OK');
await b.close();
process.exit(fails?1:0);
