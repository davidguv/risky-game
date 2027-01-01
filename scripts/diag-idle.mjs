import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--renderer-process-limit=1'] });
const p = await b.newPage({ viewport:{width:390,height:844} });
p.on('console', m=>{const t=m.text(); if(t.includes('idle')) console.log('LOG:',t.slice(0,100));});
await p.goto('http://127.0.0.1:8097/?test=1',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(2200);
await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'world'}));
await p.waitForTimeout(3000);
const r = await p.evaluate(async ()=>{
  const bd=window.__risky.board;
  const out = { tickLlama: typeof bd.tick === 'function' };
  // ¿tick se ejecuta? marcar y esperar
  const orig = bd.tick.bind(bd);
  let llamadas = 0;
  bd.tick = (dt) => { llamadas++; return orig(dt); };
  await new Promise(z=>setTimeout(z,400));
  out.llamadasTick = llamadas;
  out.lista = bd.__soldadosIdle?.length ?? 0;
  out.tiempoMil = bd.__tiempoSoldados ?? 0;
  const sp = bd.__soldadosIdle?.[0];
  out.tieneIdle = !!sp?.__idle;
  out.fotoAntes = sp?.texture?.frame?.x;
  await new Promise(z=>setTimeout(z,400));
  out.fotoDespues = sp?.texture?.frame?.x;
  out.tiempoMilDespues = bd.__tiempoSoldados ?? 0;
  return out;
});
console.log(JSON.stringify(r,null,1));
await b.close();
