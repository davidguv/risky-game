/* Ciclo completo: anfitrión + invitado → cae el anfitrión → el invitado juega → el anfitrión
   vuelve a levantar la sala → el invitado se reconecta y sincroniza. */
import { chromium } from 'playwright-core';
const URL = 'http://127.0.0.1:8097/?fast=1&test=1';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
let fails=0; const ok=(c,m)=>{console.log(c?'  OK  '+m:'FALLA  '+m); if(!c) fails++;};

const hc = await b.newContext({ viewport: { width: 330, height: 620 } });
const host = await hc.newPage();
await host.goto(URL, { waitUntil:'domcontentloaded' }); await host.waitForTimeout(1800);
await host.fill('#scene-root .card input.input','Host'); await host.click('#scene-root .card .btn.primary.big');
await host.waitForTimeout(6000);
const code = await host.evaluate(()=>window.__risky.state.room);
console.log('sala', code);

const gc = await b.newContext({ viewport: { width: 330, height: 620 } });
const g = await gc.newPage();
g.on('pageerror', e=>console.log('  G ERR', e.message.slice(0,80)));
await g.goto(`${URL}&s=${code}`, { waitUntil:'domcontentloaded' }); await g.waitForTimeout(6000);
ok(await g.evaluate(()=>window.__risky.hostOnline()), 'invitado conectado');

// 1) cae el anfitrión: se cierra su pestaña y se abre otra en el MISMO contexto (conserva
//    localStorage con la sala guardada, que es lo que pasa al recargar).
const savedKeys = await host.evaluate(() => ({ ...localStorage }));
await host.close();
const host2 = await hc.newPage();
await host2.goto(URL, { waitUntil: 'domcontentloaded' });
// restaurar el almacenamiento del anfitrión para que reconozca la sala como suya
await host2.evaluate((keys) => {
  for (const [k, v] of Object.entries(keys)) localStorage.setItem(k, v);
}, savedKeys);
await host2.reload({ waitUntil: 'domcontentloaded' });
await host2.waitForTimeout(2500);
await g.waitForTimeout(1500);
await g.evaluate(()=>{ try{window.__risky.net?.hostConn?.close();}catch{} });
await g.waitForTimeout(1000);
ok(!(await g.evaluate(()=>window.__risky.hostOnline())), 'el invitado nota la caída');

// 2) el invitado juega en local
const q = await g.evaluate(()=>{ const a=window.__risky; a.act({type:'chat',playerId:a.myId,text:'sigo aquí',id:'x1'}); return a.pendingSync.length; });
ok(q > 0, `juega en local (${q} en cola)`);

// 3) el anfitrión vuelve a levantar la sala con el MISMO código (mismo contexto, mismo localStorage)
const reopened = await host2.evaluate(async (room) => {
  const a = window.__risky;
  a.net = a.newNet();
  // mismos reintentos que usa la app
  const waits = [1200, 2000, 3000, 5000, 8000];
  for (let i = 0; i < waits.length; i++) {
    try {
      await a.net.host(room);
      return 'ok';
    } catch (e) {
      if (e.code !== 'taken') return 'err ' + e.message;
      await new Promise(r => setTimeout(r, waits[i]));
    }
  }
  return 'taken';
}, code);
console.log('anfitrión reabre:', reopened);
ok(reopened === 'ok', 'el anfitrión reabre la sala con el mismo código');

// 4) el invitado debería reconectar en su siguiente reintento (cada 8 s)
await g.waitForTimeout(26000);
const back = await g.evaluate(()=>({ online: window.__risky.hostOnline(), queued: window.__risky.pendingSync.length }));
console.log('invitado:', JSON.stringify(back));
ok(back.online, 'el invitado detecta al anfitrión');
ok(back.queued === 0, 'las jugadas pendientes se sincronizaron');

console.log(fails ? `${fails} FALLOS` : 'CICLO COMPLETO OK');
await b.close();
process.exit(fails?1:0);
