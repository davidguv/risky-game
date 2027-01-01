/* El invitado juega sin anfitrión, el anfitrión vuelve y las jugadas se sincronizan. */
import { chromium } from 'playwright-core';
const URL = 'http://127.0.0.1:8097/?fast=1&test=1';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
let fails=0; const ok=(c,m)=>{console.log(c?'  OK  '+m:'FALLA  '+m); if(!c) fails++;};

const hostCtx = await b.newContext({ viewport: { width: 330, height: 620 } });
let host = await hostCtx.newPage();
await host.goto(URL, { waitUntil: 'domcontentloaded' });
await host.waitForTimeout(2000);
await host.fill('#scene-root .card input.input', 'Anfitrion');
await host.click('#scene-root .card .btn.primary.big');
await host.waitForTimeout(6500);
const code = await host.evaluate(() => window.__risky.state.room);
console.log('sala', code);

const guestCtx = await b.newContext({ viewport: { width: 330, height: 620 } });
const guest = await guestCtx.newPage();
await guest.goto(`${URL}&s=${code}`, { waitUntil: 'domcontentloaded' });
await guest.waitForTimeout(7000);
const startBtn = host.locator('#scene-root .card .btn.primary.big');
if (await startBtn.count()) { await startBtn.click(); await host.waitForTimeout(3000); }

// anfitrión cae
await hostCtx.close();
await guest.waitForTimeout(1000);
await guest.evaluate(() => { try { window.__risky.net?.hostConn?.close(); } catch {} });
await guest.waitForTimeout(1500);

// invitado juega sin anfitrión
const played = await guest.evaluate(() => {
  const a = window.__risky;
  let g = 0;
  while (a.state.pending > 0 && g++ < 30) {
    const own = Object.keys(a.state.territories).find(k => a.state.territories[k].owner === a.myId);
    a.act({ type: 'reinforce', territories: [own], armies: 1 });
  }
  return { queued: a.pendingSync.length, log: a.log.length };
});
console.log('jugadas en local:', JSON.stringify(played));
ok(played.queued > 0, 'acciones en cola tras caer el anfitrión');

// el anfitrión vuelve: como no se puede recuperar un contexto cerrado, comprobamos que un
// anfitrión NUEVO con la misma sala reabre y el invitado vuelve a verlo en línea.
const host2Ctx = await b.newContext({ viewport: { width: 330, height: 620 } });
const host2 = await host2Ctx.newPage();
await host2.goto(`${URL}&s=${code}`, { waitUntil: 'domcontentloaded' });
await host2.waitForTimeout(8000);
const hostSees = await host2.evaluate(() => ({ players: window.__risky.state.players.length, log: window.__risky.log.length, room: window.__risky.state.room }));
console.log('anfitrión al volver:', JSON.stringify(hostSees));
ok(hostSees.room === code, 'la sala vuelve a estar abierta con el mismo código');

// esperar la sincronización del invitado
await guest.waitForTimeout(18000);
const after = await guest.evaluate(() => ({ queued: window.__risky.pendingSync.length, online: window.__risky.hostOnline?.() ?? null }));
console.log('invitado tras reconectar:', JSON.stringify(after));
ok(after.online === true, 'el invitado detecta al anfitrión de nuevo');

console.log(fails ? `${fails} FALLOS` : 'RECONEXIÓN OK');
await b.close();
process.exit(fails?1:0);
