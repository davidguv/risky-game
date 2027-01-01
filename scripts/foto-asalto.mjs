import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--renderer-process-limit=1'] });
const p = await b.newPage({ viewport:{width:390,height:844}, deviceScaleFactor:2 });
await p.goto('http://127.0.0.1:8097/?test=1',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(2000);
await p.evaluate(()=>{ try{localStorage.setItem('risky:tutorial','done')}catch(e){} });
await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'world'}));
for (let i=0;i<45;i++) { if (await p.evaluate(()=>{const a=window.__risky,s=a.state; return s.players[s.turn]?.id===a.myId && s.phase!=='done';})) break; await p.waitForTimeout(600); }
await p.click('button:has-text("Repartir")');
await p.waitForTimeout(700);
// acercar para ver bien el combate
await p.evaluate(()=>{ const bd=window.__risky.board; if(bd.focusEmpire) bd.focusEmpire(window.__risky.myId); bd.cam.zoom = 1.4; bd.didFit = true; });
await p.waitForTimeout(400);
// lanzar ataque y fotografiar a distintos tiempos
await p.evaluate(()=>{
  const a=window.__risky, bd=a.board, s=a.state;
  const pantallaDe = id => { const i=bd.territories.findIndex(t=>t.id===id); const t=bd.territories[i]; return bd.worldToScreenPoint(t.cx,t.cy); };
  const lista = Object.keys(s.territories).filter(id=>s.territories[id].owner===a.myId && s.territories[id].troops>=3);
  for (const id of lista) {
    const i = bd.territories.findIndex(t=>t.id===id);
    const v = [...(bd.adjacent?.[i] ?? [])].map(n=>bd.territories[n].id).find(x=>s.territories[x]?.owner && s.territories[x].owner!==a.myId);
    if (!v) continue;
    bd.tap(pantallaDe(id));
    setTimeout(()=>bd.tap(pantallaDe(v)), 150);
    window.__combate = {id, v, p1: pantallaDe(id), p2: pantallaDe(v)};
    break;
  }
});
for (const t of [350, 550, 750]) {
  await p.waitForTimeout(t===350?350:(t===550?200:200));
  await p.screenshot({path:`/tmp/lucha-${t}.png`});
}
await p.waitForTimeout(1500);
await p.screenshot({path:'/tmp/lucha-fin.png'});
await b.close(); console.log('ok');
