import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport:{width:390,height:844}, deviceScaleFactor:2 });
const errs=[]; p.on('pageerror',e=>errs.push(e.message.slice(0,120)));
await p.goto('http://127.0.0.1:8097/?fast=1&test=1',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(2000);
await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'world'}));
await p.waitForTimeout(3500);

// 1) TOCAR REPARTIR (como un jugador)
await p.click('text=Repartir');
await p.waitForTimeout(1200);
const trasRepartir = await p.evaluate(()=>({ pending: window.__risky.state.pending, fase: window.__risky.state.phase }));
console.log('tras pulsar Repartir:', JSON.stringify(trasRepartir));
await p.screenshot({path:'/tmp/juego-1-repartir.png'});

// 2) ir a atacar
await p.click('text=Atacar');
await p.waitForTimeout(800);
await p.screenshot({path:'/tmp/juego-2-atacar.png'});
const modo = await p.evaluate(()=>({ modo: window.__risky.mode, hint: document.querySelector('.hint')?.textContent?.slice(0,80) }));
console.log('modo ataque:', JSON.stringify(modo));

// 3) tocar un territorio propio y luego uno enemigo
const tocado = await p.evaluate(()=>{
  const a = window.__risky; const bd = a.board;
  const mio = Object.entries(a.state.territories).find(([id,t])=>t.owner===a.myId);
  const enemigo = Object.entries(a.state.territories).find(([id,t])=>t.owner && t.owner!==a.myId);
  if (!mio || !enemigo) return null;
  bd.onTerritoryTap?.(mio[0]);
  return { mio: mio[0], enemigo: enemigo[0] };
});
console.log('territorios:', JSON.stringify(tocado));
await p.waitForTimeout(600);
console.log('errores:', errs.length?errs:'ninguno');
await b.close();
