/* Verifica que las estadísticas de partida cuadran con lo que ha pasado. */
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 420, height: 880 }, deviceScaleFactor: 2 });
const errs=[]; p.on('pageerror', e=>errs.push(e.message.slice(0,140)));
let fails=0; const ok=(c,m)=>{console.log(c?'  OK  '+m:'FALLA  '+m); if(!c) fails++;};

await p.goto('http://127.0.0.1:8097/?fast=1&test=1', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2200);
const r = await p.evaluate(async () => {
  const a = window.__risky;
  a.startSolo(1, 'normal');
  await new Promise(r=>setTimeout(r,300));
  // jugar hasta terminar
  for (let i=0;i<300;i++) {
    const st = await window.__test.waitMyTurn(8000);
    if (st === 'done') break;
    if (st !== 'mine') return { error: 'timeout' };
    await window.__test.playTurn({ attacks: 10 });
  }
  const s = a.state;
  return {
    phase: s.phase,
    winner: s.winner,
    players: s.players.map(p => ({ name: p.name, stats: p.stats, terr: Object.values(s.territories).filter(t=>t.owner===p.id).length })),
  };
});
console.log(JSON.stringify(r, null, 1).slice(0, 900));
if (r.phase === 'done') {
  ok(true, 'partida terminada');
  const totalKills = r.players.reduce((s,p)=>s+(p.stats?.kills??0),0);
  const totalLosses = r.players.reduce((s,p)=>s+(p.stats?.losses??0),0);
  ok(totalKills > 0 || totalLosses > 0, `hay bajas contabilizadas (${totalKills} causadas / ${totalLosses} sufridas)`);
  ok(r.players.every(p => p.stats !== undefined), 'todos los jugadores tienen estadísticas');
  const screenshot = await p.evaluate(() => !!document.querySelector('.stats-table'));
  ok(screenshot, 'la tabla de estadísticas aparece al final');
  await p.screenshot({ path: '/tmp/stats.png' });
} else {
  ok(false, 'la partida no terminó: ' + JSON.stringify(r).slice(0,120));
}
console.log(errs.length ? 'ERRORES: '+errs.slice(0,2).join(' | ') : 'sin errores JS');
console.log(fails ? `${fails} FALLOS` : 'ESTADÍSTICAS OK');
await b.close();
process.exit(fails?1:0);
