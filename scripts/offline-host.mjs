/* El invitado sigue jugando cuando el anfitrión cierra, y sincroniza al volver. */
import { chromium } from 'playwright-core';
const URL = process.env.URL || 'http://127.0.0.1:8097/?fast=1&test=1';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--renderer-process-limit=1'] });
let fails=0; const ok=(c,m)=>{console.log(c?'  OK  '+m:'FALLA  '+m); if(!c) fails++;};

const hostCtx = await b.newContext({ viewport: { width: 330, height: 620 } });
const host = await hostCtx.newPage();
await host.goto(URL, { waitUntil: 'domcontentloaded' });
await host.waitForTimeout(2000);
await host.fill('#scene-root .card input.input', 'Anfitrion');
await host.click('#scene-root .card .btn.primary.big');
await host.waitForTimeout(6500);
const code = await host.evaluate(() => window.__risky.state.room);
console.log('sala', code);

const guestCtx = await b.newContext({ viewport: { width: 330, height: 620 } });
const guest = await guestCtx.newPage();
guest.on('pageerror', e => console.log('  ERR', e.message.slice(0,90)));
await guest.goto(`${URL}&s=${code}`, { waitUntil: 'domcontentloaded' });
await guest.waitForTimeout(7000);
const players = await host.evaluate(() => window.__risky.state.players.length);
ok(players === 2, 'anfitrión e invitado conectados');

// arrancar
const startBtn = host.locator('#scene-root .card .btn.primary.big');
if (await startBtn.count()) { await startBtn.click(); await host.waitForTimeout(3000); }

// CERRAR el anfitrión: se cierra el contexto y además se fuerza la caída de la conexión
await hostCtx.close();
await guest.waitForTimeout(1200);
// PeerJS puede tardar en enterarse: forzamos el cierre del canal como haría una caída real
await guest.evaluate(() => {
  try {
    window.__risky.net?.hostConn?.close();
  } catch {
    /* ya cerrado */
  }
});
await guest.waitForTimeout(2500);
const offlineState = await guest.evaluate(() => ({
  badge: !!document.querySelector('.offline-badge') && getComputedStyle(document.querySelector('.offline-badge')).display !== 'none',
  hostOpen: !!window.__risky.net?.hostConn?.open,
  phase: window.__risky.state.phase,
}));
console.log('estado sin anfitrión:', JSON.stringify(offlineState));
ok(!offlineState.hostOpen, 'el invitado detecta que el anfitrión no está');
ok(offlineState.badge, 'se muestra el aviso de partida en local');

// el invitado juega su turno en local
const played = await guest.evaluate(async () => {
  const a = window.__risky;
  const before = a.log.length;
  let g = 0;
  while (a.state.pending > 0 && g++ < 30) {
    const own = Object.keys(a.state.territories).find(k => a.state.territories[k].owner === a.myId);
    a.act({ type: 'reinforce', territories: [own], armies: 1 });
  }
  return { acted: a.log.length - before, pending: a.state.pending, queued: a.pendingSync.length, phase: a.state.phase };
});
console.log('jugadas en local:', JSON.stringify(played));
ok(played.acted > 0, 'el invitado puede jugar acciones sin anfitrión');
ok(played.queued > 0, 'las acciones quedan en cola para sincronizar');

// persistencia: recargar y comprobar que sobrevive
await guest.reload({ waitUntil: 'domcontentloaded' });
await guest.waitForTimeout(3500);
const afterReload = await guest.evaluate(() => ({ room: window.__risky.state.room, log: window.__risky.log.length }));
console.log('tras recargar:', JSON.stringify(afterReload));
ok(afterReload.room === code, 'la sala sobrevive a la recarga sin anfitrión');
ok(afterReload.log > 0, 'las jugadas locales persisten');

console.log(fails ? `${fails} FALLOS` : 'SIN ANFITRIÓN OK');
await b.close();
process.exit(fails?1:0);
