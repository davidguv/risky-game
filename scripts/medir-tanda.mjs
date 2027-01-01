import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--renderer-process-limit=1'] });
const p = await b.newPage({ viewport:{width:390,height:844} });
let fallos=0; const ok=(c,m)=>{console.log(c?'  OK  '+m:'FALLA  '+m); if(!c)fallos++;};
const errs=[]; p.on('pageerror',e=>errs.push(e.message.slice(0,80)));
await p.goto((process.env.URL || 'http://127.0.0.1:8097/') + '?test=1',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(2200);
await p.evaluate(()=>{try{localStorage.removeItem('risky:tutorial')}catch(e){}});
await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'world'}));
await p.waitForTimeout(3000);
// 1) marcador sin solapes
const hud = await p.evaluate(()=>{
  const cajas=[...document.querySelectorAll('.hud-top .stat')].map(e=>{const b=e.getBoundingClientRect();return{l:b.left,r:b.right,t:b.top,bb:b.bottom,txt:e.textContent.trim().slice(0,12)};});
  let solapa=null;
  for(let i=0;i<cajas.length;i++)for(let j=i+1;j<cajas.length;j++){const a=cajas[i],c=cajas[j];if(!(a.r<=c.l||a.l>=c.r||a.bb<=c.t||a.t>=c.bb))solapa=[a.txt,c.txt];}
  const tut=document.querySelector('.tutorial');
  return { solapa, n:cajas.length, tutorial: tut? Math.round(tut.getBoundingClientRect().height):0, textoHud: cajas.map(c=>c.txt).join('|') };
});
ok(!hud.solapa, `marcador sin solapes (${hud.textoHud})`);
// antes era un panel de media pantalla (~230 px); 90 deja margen y sigue siendo una tira
  ok(hud.tutorial>0 && hud.tutorial<90, `tutorial compacto (${hud.tutorial} px de alto)`);
// 2) esperar a mi turno y comprobar asalto 3D
for(let i=0;i<45;i++){ if(await p.evaluate(()=>{const a=window.__risky,s=a.state;return s.players[s.turn]?.id===a.myId&&s.phase!=='done';})) break; await p.waitForTimeout(600); }
await p.click('button:has-text("Repartir")');
await p.waitForTimeout(700);
// El asalto 3D se comprueba llamando al método: si devuelve true, animó con sprites.
// (No sirve mirar fx.children al final: cada render() limpia la capa de efectos.)
const asalto = await p.evaluate(async ()=>{
  const a=window.__risky, bd=a.board, s=a.state;
  const lista=Object.keys(s.territories).filter(id=>s.territories[id].owner===a.myId&&s.territories[id].troops>=3);
  for(const id of lista){
    const i=bd.territories.findIndex(t=>t.id===id);
    const v=[...(bd.adjacent?.[i]??[])].map(n=>bd.territories[n].id).find(x=>s.territories[x]?.owner&&s.territories[x].owner!==a.myId);
    if(!v)continue;
    const antes = bd.fx.children.length;
    const animo = await bd.asalto3d(id, v, {lostAtk:1,lostDef:1,conquer:false});
    await new Promise(z=>setTimeout(z,80));
    return { animo, antes, pico: bd.fx.children.length, desde:id, hacia:v };
  }
  return null;
});
ok(asalto?.animo === true, `asalto 3D animado con sprites (${asalto?.desde} -> ${asalto?.hacia})`);
ok(errs.length===0, `sin errores (${errs.join('|')||'ninguno'})`);
await b.close();
console.log(fallos?`${fallos} FALLOS`:'MEDIDAS OK');
process.exit(fallos?1:0);
