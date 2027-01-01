import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport:{width:390,height:844} });
await p.goto('http://127.0.0.1:8097/?fast=1&test=1',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(2000);
await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'world'}));
for (let i=0;i<40;i++) { if (await p.evaluate(()=>{const a=window.__risky,s=a.state; return s.players[s.turn]?.id===a.myId;})) break; await p.waitForTimeout(700); }
await p.click('button:has-text("Repartir")');
await p.waitForTimeout(800);
const r = await p.evaluate(async ()=>{
  const a=window.__risky, bd=a.board, s=a.state;
  const ids = Object.keys(s.territories).filter(id=>s.territories[id].owner===a.myId);
  const id = ids[0];
  const idx = bd.territories.findIndex(t=>t.id===id);
  const c = bd.centerOf(idx);
  const out = { id, troopsBefore: s.territories[id].troops, modo: a.mode, selected: a.selected };
  // tap propio
  bd.tap({x:c.x, y:c.y});
  await new Promise(r=>setTimeout(r,200));
  out.trasTapPropio = { modo: a.mode, selected: a.selected };
  // vecino enemigo
  const vecinos = [...(bd.adjacent?.[idx] ?? [])].map(n=>bd.territories[n].id);
  const enemigo = vecinos.find(v=>s.territories[v].owner && s.territories[v].owner!==a.myId);
  if (enemigo) {
    const i2 = bd.territories.findIndex(t=>t.id===enemigo);
    const c2 = bd.centerOf(i2);
    bd.tap({x:c2.x, y:c2.y});
    await new Promise(r=>setTimeout(r,1200));
    out.enemigo = enemigo;
    out.trasTapEnemigo = { misTropas: s.territories[id].troops, suyas: s.territories[enemigo].troops, dueno: s.territories[enemigo].owner };
  } else out.enemigo = 'sin vecino enemigo';
  out.regionAt_propio = bd.regionAt(c.x, c.y);
  out.idx_esperado = idx;
  return out;
});
console.log(JSON.stringify(r, null, 1));
await b.close();
