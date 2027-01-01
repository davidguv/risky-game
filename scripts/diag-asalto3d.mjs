import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--renderer-process-limit=1'] });
const p = await b.newPage({ viewport:{width:390,height:844} });
p.on('console', m=>{const t=m.text(); if(t.includes('asalto')||t.includes('clash')) console.log('LOG:',t.slice(0,120));});
const errs=[]; p.on('pageerror',e=>errs.push(e.message.slice(0,150)));
await p.goto('http://127.0.0.1:8097/?test=1',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(2200);
await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'world'}));
await p.waitForTimeout(3000);
for(let i=0;i<45;i++){ if(await p.evaluate(()=>{const a=window.__risky,s=a.state;return s.players[s.turn]?.id===a.myId&&s.phase!=='done';})) break; await p.waitForTimeout(600); }
await p.click('button:has-text("Repartir")');
await p.waitForTimeout(700);
const r = await p.evaluate(async ()=>{
  const a=window.__risky, bd=a.board;
  const out = {
    motorListo: !!bd.assets?.listo,
    tiraWalk: !!bd.assets?.tira('soldier','walk'),
    tiraAttack: !!bd.assets?.tira('soldier','attack'),
    fast: !!window.__riskyFast,
    tieneMetodo: typeof bd.asalto3d,
  };
  // llamar directamente al método
  const s=a.state;
  const lista=Object.keys(s.territories).filter(id=>s.territories[id].owner===a.myId&&s.territories[id].troops>=3);
  const i=bd.territories.findIndex(t=>t.id===lista[0]);
  const v=[...(bd.adjacent?.[i]??[])].map(n=>bd.territories[n].id).find(x=>s.territories[x]?.owner&&s.territories[x].owner!==a.myId);
  if (v && typeof bd.asalto3d === 'function') {
    const promesa = bd.asalto3d(lista[0], v, {lostAtk:1,lostDef:1,conquer:false});
    await new Promise(z=>setTimeout(z,250));
    out.fxDurante = bd.fx.children.length;
    out.resultado = await promesa;
    await new Promise(z=>setTimeout(z,300));
    out.fxDespues = bd.fx.children.length;
  }
  return out;
});
console.log(JSON.stringify(r,null,1));
console.log('errores:', errs.length?errs:'ninguno');
await b.close();
