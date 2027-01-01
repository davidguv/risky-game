import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport:{width:390,height:844}, deviceScaleFactor:2 });
const errs=[]; p.on('pageerror',e=>errs.push(e.message.slice(0,140)));
await p.goto('http://127.0.0.1:8097/?fast=1&test=1',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(2000);
await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'world'}));
// esperar a que sea MI turno
for (let i=0;i<40;i++) {
  const esMio = await p.evaluate(()=>{
    const a=window.__risky; const s=a.state;
    return s.phase!=='done' && s.players[s.turn]?.id === a.myId;
  });
  if (esMio) break;
  await p.waitForTimeout(700);
}
const est0 = await p.evaluate(()=>{
  const a=window.__risky, s=a.state;
  return { esMiTurno: s.players[s.turn]?.id===a.myId, fase:s.phase, pending:s.pending, mine: Object.values(s.territories).filter(t=>t.owner===a.myId).length };
});
console.log('estado en mi turno:', JSON.stringify(est0));
await p.screenshot({path:'/tmp/turno-0-inicio.png'});
// pulsar Repartir AHORA
await p.click('button:has-text("Repartir")');
await p.waitForTimeout(1500);
const est1 = await p.evaluate(()=>({ pending: window.__risky.state.pending, fase: window.__risky.state.phase }));
console.log('tras Repartir:', JSON.stringify(est1));
await p.screenshot({path:'/tmp/turno-1-repartido.png'});
console.log('errores:', errs.length?errs:'ninguno');
await b.close();
