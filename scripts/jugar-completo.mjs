import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport:{width:390,height:844}, deviceScaleFactor:2 });
const errs=[]; p.on('pageerror',e=>errs.push(e.message.slice(0,140)));
await p.goto('http://127.0.0.1:8097/?fast=1&test=1',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(2000);
await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'world'}));
for (let i=0;i<40;i++) { if (await p.evaluate(()=>{const a=window.__risky,s=a.state; return s.players[s.turn]?.id===a.myId;})) break; await p.waitForTimeout(700); }
await p.click('button:has-text("Repartir")');
await p.waitForTimeout(1000);
await p.screenshot({path:'/tmp/juego-final-1.png'});
// atacar: buscar frontera y atacar 3 veces con clics REALES sobre el mapa
const res = await p.evaluate(async ()=>{
  const a = window.__risky; const bd = a.board;
  const s = a.state;
  const mineIds = Object.keys(s.territories).filter(id=>s.territories[id].owner===a.myId);
  let ataques = 0, conquistas = 0;
  const numTerritorios = () => Object.values(a.state.territories).filter(t=>t.owner===a.myId).length;
  const antes = numTerritorios();
  for (const id of mineIds) {
    const idx = bd.territories.findIndex(t=>t.id===id);
    const vecinos = [...(bd.adjacent?.[idx] ?? [])].map(n=>bd.territories[n].id);
    for (const v of vecinos) {
      const st = a.state.territories[v];
      if (!st?.owner || st.owner === a.myId) continue;
      if (a.state.territories[id].troops < 2) continue;
      const p1 = bd.centerOf(idx);
      bd.tap({ x: p1.x, y: p1.y });
      await new Promise(r=>setTimeout(r,120));
      const idx2 = bd.territories.findIndex(t=>t.id===v);
      const p2 = bd.centerOf(idx2);
      bd.tap({ x: p2.x, y: p2.y });
      await new Promise(r=>setTimeout(r,900));
      ataques++;
      if (a.state.territories[v].owner === a.myId) conquistas++;
      if (ataques >= 3) break;
    }
    if (ataques >= 3) break;
  }
  return { ataques, conquistas, antes, despues: numTerritorios(), fase: a.state.phase };
});
console.log('combate:', JSON.stringify(res));
await p.waitForTimeout(1200);
await p.screenshot({path:'/tmp/juego-final-2.png'});
console.log('errores:', errs.length?errs:'ninguno');
await b.close();
