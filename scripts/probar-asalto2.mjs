import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--renderer-process-limit=1'] });
const p = await b.newPage({ viewport:{width:390,height:844}, deviceScaleFactor:2 });
const errs=[]; p.on('pageerror',e=>errs.push(e.message.slice(0,120)));
await p.goto('http://127.0.0.1:8097/?test=1',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(2200);
// quitar el tutorial de en medio para ver el combate
await p.evaluate(()=>{ try{localStorage.setItem('risky:tutorial','done')}catch(e){} });
await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'world'}));
for (let i=0;i<45;i++) { if (await p.evaluate(()=>{const a=window.__risky,s=a.state; return s.players[s.turn]?.id===a.myId && s.phase!=='done';})) break; await p.waitForTimeout(600); }
await p.click('button:has-text("Repartir")');
await p.waitForTimeout(700);
// comprobar que la animación 3D existe y se ejecuta
const r = await p.evaluate(async ()=>{
  const a=window.__risky, bd=a.board, s=a.state;
  const out = { hayMotor: !!bd.assets?.listo, tiraWalk: !!bd.assets?.tira('soldier','walk'), tiraAttack: !!bd.assets?.tira('soldier','attack') };
  const pantallaDe = id => { const i=bd.territories.findIndex(t=>t.id===id); const t=bd.territories[i]; return bd.worldToScreenPoint(t.cx,t.cy); };
  const lista = Object.keys(s.territories).filter(id=>s.territories[id].owner===a.myId && s.territories[id].troops>=2);
  for (const id of lista) {
    const i = bd.territories.findIndex(t=>t.id===id);
    const vecinos = [...(bd.adjacent?.[i] ?? [])].map(n=>bd.territories[n].id);
    const v = vecinos.find(x=>s.territories[x]?.owner && s.territories[x].owner!==a.myId);
    if (!v) continue;
    bd.tap(pantallaDe(id));
    await new Promise(z=>setTimeout(z,150));
    // lanzar el ataque y contar hijos en fx durante la animación
    bd.tap(pantallaDe(v));
    await new Promise(z=>setTimeout(z,300));
    out.hijosFxDurante = bd.fx.children.length;
    await new Promise(z=>setTimeout(z,1500));
    out.hijosFxDespues = bd.fx.children.length;
    out.atacado = { desde:id, hacia:v };
    break;
  }
  return out;
});
console.log(JSON.stringify(r, null, 1));
console.log('errores:', errs.length?errs:'ninguno');
await b.close();
