import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport:{width:390,height:844} });
await p.goto('http://127.0.0.1:8097/?fast=1&test=1',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(2000);
await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'world'}));
for (let i=0;i<40;i++) { if (await p.evaluate(()=>{const a=window.__risky,s=a.state; return s.players[s.turn]?.id===a.myId;})) break; await p.waitForTimeout(700); }
await p.click('button:has-text("Repartir")');
await p.waitForTimeout(900);
const r = await p.evaluate(async ()=>{
  const a=window.__risky, bd=a.board, s=a.state;
  const pantallaDe = id => { const i=bd.territories.findIndex(t=>t.id===id); const t=bd.territories[i]; return bd.worldToScreenPoint(t.cx,t.cy); };
  const lista = Object.keys(s.territories).filter(id=>s.territories[id].owner===a.myId && s.territories[id].troops>=2);
  const id = lista[0];
  const i = bd.territories.findIndex(t=>t.id===id);
  const vecinos = [...(bd.adjacent?.[i] ?? [])].map(n=>bd.territories[n].id);
  const v = vecinos.find(x=>s.territories[x]?.owner && s.territories[x].owner!==a.myId);
  const antes = { mio: s.territories[id].troops, suyo: s.territories[v].troops, fase: s.phase, modo: a.mode };
  const s1 = pantallaDe(id); bd.tap({x:s1.x,y:s1.y}); await new Promise(z=>setTimeout(z,200));
  const sel = a.selected;
  const s2 = pantallaDe(v); bd.tap({x:s2.x,y:s2.y}); await new Promise(z=>setTimeout(z,1500));
  const despues = { mio: s.territories[id].troops, suyo: s.territories[v].troops, dueno: s.territories[v].owner, fase: s.phase };
  return { id, v, antes, sel, despues, igualDueño: s.territories[v].owner===a.myId };
});
console.log(JSON.stringify(r, null, 1));
await b.close();
