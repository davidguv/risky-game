import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--renderer-process-limit=1'] });
const p = await b.newPage({ viewport:{width:390,height:844} });
let fallos=0; const ok=(c,m)=>{console.log(c?'  OK  '+m:'FALLA  '+m); if(!c)fallos++;};
const errs=[]; p.on('pageerror',e=>errs.push(e.message.slice(0,90)));
await p.goto('http://127.0.0.1:8097/?test=1',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(2200);
await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'world'}));
await p.waitForTimeout(3000);
const r = await p.evaluate(async ()=>{
  const bd = window.__risky.board;
  const lista = bd.__soldadosIdle ?? [];
  if (!lista.length) return { n:0 };
  const sp = lista[0];
  const muestras = [];
  for (let i=0;i<6;i++) {
    muestras.push({ foto: sp.texture.frame.x, y: +sp.y.toFixed(2) });
    await new Promise(z=>setTimeout(z,180));
  }
  const fotos = new Set(muestras.map(m=>m.foto));
  const yes = new Set(muestras.map(m=>m.y));
  return { n: lista.length, fotosDistintas: fotos.size, alturasDistintas: yes.size, muestras };
});
console.log('soldados en reposo:', r.n);
ok(r.n>20, `hay soldados animándose (${r.n})`);
ok(r.fotosDistintas>1, `los fotogramas cambian (${r.fotosDistintas} distintos)`);
ok(r.alturasDistintas>1, `respiran: la altura varía (${r.alturasDistintas} valores)`);
ok(errs.length===0, `sin errores (${errs.join('|')||'ninguno'})`);
await b.close();
console.log(fallos?`${fallos} FALLOS`:'IDLE OK');
process.exit(fallos?1:0);
