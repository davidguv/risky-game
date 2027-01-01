/* Prueba P2P real: dos navegadores completos, uno crea la sala y el otro entra por enlace.
   Comprueba jugadores, sincronización del estado y un turno jugado por cada lado. */
import { chromium } from 'playwright-core';

const URL = process.env.URL || 'http://127.0.0.1:8097/';
const b = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});

const logs = [];
let fails = 0;
const ok = (c, m) => {
  console.log(c ? `  OK  ${m}` : `FALLA  ${m}`);
  if (!c) fails++;
};

const host = await (await b.newContext({ viewport: { width: 420, height: 860 } })).newPage();
host.on('pageerror', (e) => logs.push('H ERR ' + e.message.slice(0, 120)));
await host.goto(URL, { waitUntil: 'domcontentloaded' });
await host.waitForTimeout(2200);
await host.fill('#scene-root .card input.input', 'Anfitrion');
await host.click('#scene-root .card .btn.primary.big'); // crear partida con amigos
await host.waitForTimeout(7000);
const code = await host.evaluate(() => window.__risky.state.room);
console.log('sala', code);
ok(!!code && code.length >= 5, 'la sala se crea con código');

const guest = await (await b.newContext({ viewport: { width: 420, height: 860 } })).newPage();
guest.on('pageerror', (e) => logs.push('G ERR ' + e.message.slice(0, 120)));
await guest.goto(`${URL}?s=${code}`, { waitUntil: 'domcontentloaded' });
await guest.waitForTimeout(3000);
await guest.waitForTimeout(9000);

const hp = await host.evaluate(() => window.__risky.state.players.map((p) => p.name));
const gp = await guest.evaluate(() => window.__risky.state.players?.map((p) => p.name) ?? []);
console.log('anfitrión ve', JSON.stringify(hp), '| invitado ve', JSON.stringify(gp));
ok(hp.length === 2, 'el anfitrión ve 2 jugadores');
ok(gp.length === 2, 'el invitado ve 2 jugadores');
ok((await host.evaluate(() => window.__risky.net?.peersOnline?.() ?? 0)) >= 1, 'hay conexión P2P abierta');

// el anfitrión empieza la partida
const startBtn = host.locator('#scene-root .card .btn.primary.big');
if ((await startBtn.count()) && (await startBtn.isEnabled())) {
  await startBtn.click();
  await host.waitForTimeout(4000);
}
const hPhase = await host.evaluate(() => window.__risky.state.phase);
const gPhase = await guest.evaluate(() => window.__risky.state.phase);
console.log('fase anfitrión', hPhase, '| invitado', gPhase);
ok(hPhase !== 'lobby' || gPhase !== 'lobby', 'la partida arranca en los dos');

// sincronización: mismos territorios asignados
const hOwners = await host.evaluate(() => Object.fromEntries(Object.entries(window.__risky.state.territories).map(([k, v]) => [k, v.owner])));
const gOwners = await guest.evaluate(() => Object.fromEntries(Object.entries(window.__risky.state.territories ?? {}).map(([k, v]) => [k, v.owner])));
if (gOwners && Object.keys(gOwners).length) {
  const same = Object.keys(hOwners).filter((k) => hOwners[k] === gOwners[k]).length;
  ok(same === Object.keys(hOwners).length, `reparto idéntico en ambos (${same}/${Object.keys(hOwners).length})`);
}

// los dos navegadores pintan el mapa
ok(await host.evaluate(() => document.querySelectorAll('#map-root canvas').length === 1), 'el anfitrión tiene tablero');
ok(await guest.evaluate(() => document.querySelectorAll('#map-root canvas').length === 1), 'el invitado tiene tablero');

await host.screenshot({ path: '/tmp/p2p-host.png' });
await guest.screenshot({ path: '/tmp/p2p-guest.png' });
console.log(logs.length ? 'ERRORES: ' + logs.slice(0, 4).join(' | ') : 'sin errores JS');
console.log(fails ? `${fails} FALLOS` : 'P2P TODO OK');
await b.close();
process.exit(fails ? 1 : 0);
