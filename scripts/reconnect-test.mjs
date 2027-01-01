/* Reconexión realista: el anfitrión REABRE la sala (mismo código) y el invitado vuelve solo. */
import { chromium } from 'playwright-core';
const URL = 'http://127.0.0.1:8097/?fast=1&test=1';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
let fails=0; const ok=(c,m)=>{console.log(c?'  OK  '+m:'FALLA  '+m); if(!c) fails++;};

// el anfitrión usa un contexto que conservamos vivo: solo se "desconecta" cerrando su peer
const hc = await b.newContext({ viewport: { width: 330, height: 620 } });
const host = await hc.newPage();
await host.goto(URL, { waitUntil: 'domcontentloaded' }); await host.waitForTimeout(1900);
await host.fill('#scene-root .card input.input','H'); await host.click('#scene-root .card .btn.primary.big');
await host.waitForTimeout(6000);
const code = await host.evaluate(()=>window.__risky.state.room);
console.log('sala', code);
await host.evaluate(() => {
  const a = window.__risky;
  a.act({ type: 'join', player: { id: 'inv0', name: 'Rival', color: 'cobalto', avatar: '🦊' } });
});
await host.waitForTimeout(700);
const startBtn = host.locator('#scene-root .card .btn.primary.big');
if ((await startBtn.count()) && (await startBtn.isEnabled())) { await startBtn.click(); await host.waitForTimeout(2500); }

const gc = await b.newContext({ viewport: { width: 330, height: 620 } });
const g = await gc.newPage();
await g.goto(`${URL}&s=${code}`, { waitUntil:'domcontentloaded' }); await g.waitForTimeout(6000);
ok(await g.evaluate(()=>window.__risky.hostOnline()), 'invitado conectado al inicio');

// el anfitrión "cae": destruimos su peer
await host.evaluate(()=>{ try { window.__risky.net.peer.destroy(); } catch(e) {} });
await g.waitForTimeout(1500);
await g.evaluate(()=>{ try{window.__risky.net?.hostConn?.close();}catch{} });
await g.waitForTimeout(1200);
ok(!(await g.evaluate(()=>window.__risky.hostOnline())), 'el invitado detecta la caída');

// el invitado juega mientras no hay anfitrión
const q = await g.evaluate(() => {
  const a = window.__risky;
  // acción siempre válida: un mensaje de chat (no depende de territorios)
  a.act({ type: 'chat', playerId: a.myId, text: 'juego sin anfitrión', id: 'off1' });
  return { queued: a.pendingSync.length };
});
ok(q.queued > 0, `juega sin anfitrión (${q.queued} en cola)`);

// el anfitrión vuelve a levantar la sala con el mismo código
const reopened = await host.evaluate(async (room) => {
  const a = window.__risky;
  try {
    await a.resumeGame(room);
    // resumeGame abre en segundo plano: esperar a que el peer del anfitrión esté listo
    for (let i = 0; i < 30; i++) {
      if (a.net?.isHost && a.net?.peer?.open) return true;
      await new Promise(r => setTimeout(r, 500));
    }
    return 'sin peer abierto: ' + (a.net?.isHost ? 'peer no open' : 'no es host');
  } catch (e) {
    return 'error: ' + e.message;
  }
}, code);
console.log('anfitrión reabre:', reopened);
ok(reopened === true, 'el anfitrión reabre la misma sala');

// esperar a que el invitado lo detecte (reintenta cada 8 s)
await g.waitForTimeout(30000);
const back = await g.evaluate(()=>({ online: window.__risky.hostOnline(), queued: window.__risky.pendingSync.length }));
console.log('invitado:', JSON.stringify(back));
ok(back.online, 'el invitado detecta al anfitrión de nuevo');
ok(back.queued === 0, 'las jugadas pendientes se sincronizaron');

console.log(fails ? `${fails} FALLOS` : 'RECONEXIÓN OK');
await b.close();
process.exit(fails?1:0);
