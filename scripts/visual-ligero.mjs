import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--renderer-process-limit=1','--disable-gpu-compositing'] });
let fallos = 0;
const ok = (c,m)=>{ console.log(c?'  OK  '+m:'FALLA  '+m); if(!c) fallos++; };
const p = await b.newPage({ viewport:{width:390,height:844} });
const errs=[]; p.on('pageerror',e=>errs.push(e.message.slice(0,90)));
await p.goto('http://127.0.0.1:8097/?fast=1&test=1',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(2200);
await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'world'}));
await p.waitForTimeout(3200);
// 1) solapes de interfaz
const r = await p.evaluate(()=>{
  const caja = (sel)=>{const e=document.querySelector(sel); if(!e) return null; const b=e.getBoundingClientRect(); return b.width?{l:b.left,r:b.right,t:b.top,b:b.bottom}:null;};
  const stats = document.querySelectorAll('.hud-top .stat');
  const cajas = [...stats].map(e=>{const b=e.getBoundingClientRect(); return {l:b.left,r:b.right,t:b.top,bb:b.bottom,txt:e.textContent.trim().slice(0,10)};});
  let solapa = null;
  for (let i=0;i<cajas.length;i++) for (let j=i+1;j<cajas.length;j++) {
    const a=cajas[i], c=cajas[j];
    if (!(a.r<=c.l || a.l>=c.r || a.bb<=c.t || a.t>=c.bb)) solapa=[a.txt,c.txt];
  }
  return { stats: cajas.length, solapa, net: caja('.net-badge'), anchoStats: [...stats].reduce((s,e)=>s+e.getBoundingClientRect().width,0) };
});
ok(!r.solapa, `marcador: los datos no se solapan${r.solapa?' ('+r.solapa.join(' / ')+')':''}`);
ok(errs.length===0, `sin errores de página (${errs.join('|')||'ninguno'})`);
// 2) mapa centrado y con objetos
const m = await p.evaluate(()=>{
  const bd=window.__risky.board, W=window.innerWidth, H=window.innerHeight;
  let x1=1e9,x2=-1e9,y1=1e9,y2=-1e9;
  for (const t of bd.territories) for (const c of t.cells) {
    const s=bd.worldToScreenPoint(c%64, Math.floor(c/64));
    x1=Math.min(x1,s.x);x2=Math.max(x2,s.x);y1=Math.min(y1,s.y);y2=Math.max(y2,s.y);
  }
  return { ocupaIzq:x1, ocupaDer:x2-W, zoom:+bd.cam.zoom.toFixed(2), sprites:bd.sprites3d.children.length,
           casillaPx: Math.round(40*bd.cam.zoom), hayTierra: x1<W && x2>0 };
});
ok(m.hayTierra, 'el mapa se ve en pantalla');
ok(m.casillaPx>=18, `casillas tocables (${m.casillaPx} px)`);
ok(m.sprites>30, `objetos 3D colocados (${m.sprites})`);
await p.screenshot({path:'/tmp/visual/final-movil.png'});
await b.close();
console.log(fallos?`${fallos} FALLOS`:'VISUAL OK');
process.exit(fallos?1:0);
