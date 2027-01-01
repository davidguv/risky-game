import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport:{width:390,height:844}, deviceScaleFactor:2 });
const errs=[]; p.on('pageerror',e=>errs.push(e.message.slice(0,140)));
await p.goto('http://127.0.0.1:8097/?fast=1&test=1',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(2000);
await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'world'}));
for (let i=0;i<40;i++) { if (await p.evaluate(()=>{const a=window.__risky,s=a.state; return s.players[s.turn]?.id===a.myId;})) break; await p.waitForTimeout(700); }
await p.click('button:has-text("Repartir")');
await p.waitForTimeout(900);

// jugar ataques con COORDENADAS DE PANTALLA
const r = await p.evaluate(async ()=>{
  const a=window.__risky, bd=a.board, s=a.state;
  const pantallaDe = (id) => { const i=bd.territories.findIndex(t=>t.id===id); const t=bd.territories[i]; return bd.worldToScreenPoint(t.cx,t.cy); };
  const mios = () => Object.values(a.state.territories).filter(t=>t.owner===a.myId).length;
  const antes = mios();
  let ataques=0, conquistas=0;
  for (const round of [0,1,2,3,4]) {
    const lista = Object.keys(a.state.territories).filter(id=>a.state.territories[id].owner===a.myId && a.state.territories[id].troops>=2);
    let hecho=false;
    for (const id of lista) {
      const i = bd.territories.findIndex(t=>t.id===id);
      const vecinos = [...(bd.adjacent?.[i] ?? [])].map(n=>bd.territories[n].id);
      const victima = vecinos.find(v=>a.state.territories[v]?.owner && a.state.territories[v].owner!==a.myId);
      if (!victima) continue;
      const s1 = pantallaDe(id); bd.tap({x:s1.x,y:s1.y});
      await new Promise(z=>setTimeout(z,180));
      const s2 = pantallaDe(victima); bd.tap({x:s2.x,y:s2.y});
      await new Promise(z=>setTimeout(z,1100));
      ataques++;
      if (a.state.territories[victima].owner===a.myId) conquistas++;
      hecho=true;
      if (ataques>=4) break;
    }
    if (ataques>=4 || !hecho) break;
  }
  return { ataques, conquistas, antes, despues: mios(), fase: a.state.phase, pendientes: a.state.pending };
});
console.log('RESULTADO:', JSON.stringify(r));
await p.waitForTimeout(1000);
await p.screenshot({path:'/tmp/juego-real.png'});
console.log('errores:', errs.length?errs:'ninguno');
await b.close();
