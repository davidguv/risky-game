import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport:{width:390,height:844} });
await p.goto('http://127.0.0.1:8097/?fast=1&test=1',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(2000);
await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'world'}));
for (let i=0;i<40;i++) {
  if (await p.evaluate(()=>{const a=window.__risky,s=a.state; return s.players[s.turn]?.id===a.myId;})) break;
  await p.waitForTimeout(700);
}
const r = await p.evaluate(()=>{
  const a=window.__risky, s=a.state;
  const antes = s.pending;
  // llamar directamente y ver qué devuelve el reducer
  const mine = Object.keys(s.territories).filter(id=>s.territories[id].owner===a.myId);
  const front = mine.filter(id=>{
    const nb = a.board?.adjacent?.[a.board.territories.findIndex(t=>t.id===id)];
    return nb && [...nb].some(n=>s.territories[a.board.territories[n].id].owner!==a.myId);
  });
  let error = null;
  try { a.act({ type:'reinforce', territories:[front[0]??mine[0]], armies:1 }); } catch(e){ error = e.message; }
  return { antes, despues: s.pending, mine: mine.length, front: front.length, error, target: front[0]??mine[0] };
});
console.log(JSON.stringify(r, null, 1));
await b.close();
