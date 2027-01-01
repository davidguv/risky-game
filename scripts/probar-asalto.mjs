import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--renderer-process-limit=1'] });
const p = await b.newPage({ viewport:{width:390,height:844}, deviceScaleFactor:2 });
const errs=[]; p.on('pageerror',e=>errs.push(e.message.slice(0,120)));
await p.goto('http://127.0.0.1:8097/?test=1',{waitUntil:'domcontentloaded'}); // SIN ?fast para que anime
await p.waitForTimeout(2200);
await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'world'}));
for (let i=0;i<45;i++) { if (await p.evaluate(()=>{const a=window.__risky,s=a.state; return s.players[s.turn]?.id===a.myId;})) break; await p.waitForTimeout(700); }
await p.click('button:has-text("Repartir")');
await p.waitForTimeout(900);

// lanzar un ataque y capturar a mitad de la animación
const objetivo = await p.evaluate(()=>{
  const a=window.__risky, bd=a.board, s=a.state;
  const pantallaDe = id => { const i=bd.territories.findIndex(t=>t.id===id); const t=bd.territories[i]; return bd.worldToScreenPoint(t.cx,t.cy); };
  const lista = Object.keys(s.territories).filter(id=>s.territories[id].owner===a.myId && s.territories[id].troops>=3);
  for (const id of lista) {
    const i = bd.territories.findIndex(t=>t.id===id);
    const vecinos = [...(bd.adjacent?.[i] ?? [])].map(n=>bd.territories[n].id);
    const v = vecinos.find(x=>s.territories[x]?.owner && s.territories[x].owner!==a.myId);
    if (!v) continue;
    const s1 = pantallaDe(id); bd.tap({x:s1.x,y:s1.y});
    return { desde:id, hacia:v, pantalla:v };
  }
  return null;
});
console.log('objetivo:', JSON.stringify(objetivo));
if (objetivo) {
  await p.waitForTimeout(250);
  const s2 = objetivo.pantalla;
  await p.evaluate((pt)=>{ window.__risky.board.tap({x:pt.x,y:pt.y}); }, s2);
  // capturar durante la animación
  for (const ms of [180, 340, 520]) {
    await p.waitForTimeout(ms === 180 ? 180 : 160);
    await p.screenshot({ path:`/tmp/asalto-${ms}.png` });
  }
  await p.waitForTimeout(2000);
  await p.screenshot({ path:'/tmp/asalto-final.png' });
}
console.log('errores:', errs.length?errs:'ninguno');
await b.close();
