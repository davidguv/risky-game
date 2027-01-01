/* Modo espectador: entra a mirar, no juega, y ve la partida. */
import { chromium } from 'playwright-core';
const URL = process.env.URL || 'http://127.0.0.1:8097/';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--renderer-process-limit=1'] });
let fails=0; const ok=(c,m)=>{console.log(c?'  OK  '+m:'FALLA  '+m); if(!c) fails++;};

const hostCtx = await b.newContext({ viewport: { width: 330, height: 620 } });
const host = await hostCtx.newPage();
await host.goto(URL, { waitUntil: 'domcontentloaded' });
await host.waitForTimeout(1900);
await host.fill('#scene-root .card input.input', 'Anfitrion');
await host.click('#scene-root .card .btn.primary.big');
await host.waitForTimeout(6000);
const code = await host.evaluate(() => window.__risky.state.room);
console.log('sala', code);

const guestCtx = await b.newContext({ viewport: { width: 330, height: 620 } });
const guest = await guestCtx.newPage();
await guest.goto(`${URL}?s=${code}`, { waitUntil: 'domcontentloaded' });
await guest.waitForTimeout(5500);

// espectador: entra con el botón "Solo mirar"
const specCtx = await b.newContext({ viewport: { width: 330, height: 620 } });
const spec = await specCtx.newPage();
spec.on('pageerror', e => console.log('  ERR', e.message.slice(0,90)));
await spec.goto(URL, { waitUntil: 'domcontentloaded' });
await spec.waitForTimeout(1900);
await spec.fill('#scene-root .card input.input', 'Mirón');
await spec.fill('#scene-root .card input[placeholder="CÓDIGO"]', code.toUpperCase());
await spec.locator('#scene-root .card .btn', { hasText: 'Solo mirar' }).first().click();
await spec.waitForTimeout(7000);

const state = await spec.evaluate(() => ({
  spectating: !!window.__risky.spectating,
  players: window.__risky.state.players.length,
  spectators: (window.__risky.state.spectators ?? []).length,
  badge: !!document.querySelector('.spectator-badge'),
  trayHidden: (() => { const t = document.querySelector('#hud .tray'); return t ? getComputedStyle(t).display === 'none' : false; })(),
}));
console.log('espectador:', JSON.stringify(state));
ok(state.players === 2, 'entra sin ocupar plaza (siguen siendo 2 jugadores)');
ok(state.spectators >= 1, 'aparece registrado como espectador');
ok(state.spectating, 'el cliente sabe que está mirando');
ok(state.badge, 'se muestra el aviso de modo espectador');
ok(state.trayHidden, 'no tiene bandeja de acciones');

// intentar jugar: debe rechazarse
const played = await spec.evaluate(() => {
  const a = window.__risky;
  const before = a.log.length;
  a.act({ type: 'reinforce', territories: [Object.keys(a.state.territories)[0]], armies: 1 });
  return { added: a.log.length - before };
});
ok(played.added === 0, 'el espectador no puede jugar acciones');

// el anfitrión lo ve en la lista
const hostSees = await host.evaluate(() => (window.__risky.state.spectators ?? []).length);
ok(hostSees >= 1, 'el anfitrión ve al espectador');

await spec.screenshot({ path: '/tmp/spectator.png' });
console.log(fails ? `${fails} FALLOS` : 'ESPECTADOR OK');
await b.close();
process.exit(fails?1:0);
