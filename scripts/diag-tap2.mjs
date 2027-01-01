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
  // coordenadas de PANTALLA (lo que usa tap)
  const sp = bd.worldToScreenPoint(bd.territories[idx].cx, bd.territories[idx].cy);
  const out = { id, idx, pantalla:[Math.round(sp.x),Math.round(sp.y)], regionAt: bd.regionAt(sp.x, sp.y) };
  bd.tap({x:sp.x, y:sp.y});
  await new Promise(r=>setTimeout(r,250));
  out.selectedTrasTap = a.selected;
  return out;
});
console.log(JSON.stringify(r, null, 1));
await b.close();
