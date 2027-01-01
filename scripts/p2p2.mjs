/* P2P ampliado: colores únicos, presencia y reutilización de sala. */
import { chromium } from 'playwright-core';
const URL = process.env.URL || 'http://127.0.0.1:8097/';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
let fails=0; const ok=(c,m)=>{console.log(c?'  OK  '+m:'FALLA  '+m); if(!c) fails++;};

const mk = async (name, color) => {
  const ctx = await b.newContext({ viewport: { width: 420, height: 880 } });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('  ERR', e.message.slice(0,100)));
  await p.goto(URL, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(2000);
  await p.evaluate(([n,c]) => localStorage.setItem('risky:prefs', JSON.stringify({ name: n, color: c })), [name, color]);
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(2000);
  return p;
};

// los dos eligen EL MISMO color: debe corregirse
const host = await mk('Anfitrion', 'carmesi');
await host.click('#scene-root .card .btn.primary.big');
await host.waitForTimeout(7000);
const code = await host.evaluate(() => window.__risky.state.room);
console.log('sala', code);

const guest = await mk('Invitado', 'carmesi');
await guest.goto(`${URL}?s=${code}`, { waitUntil: 'domcontentloaded' });
await guest.waitForTimeout(9000);

const colors = await host.evaluate(() => window.__risky.state.players.map(p => p.name + ':' + p.color));
console.log('colores:', JSON.stringify(colors));
const uniq = new Set(colors.map(c => c.split(':')[1]));
ok(colors.length === 2 && uniq.size === 2, 'los dos jugadores tienen colores distintos');

// presencia
const pres = await host.evaluate(() => {
  const s = window.__risky.state;
  const mod = window.__presenceProbe?.() ?? null;
  return { players: s.players.length, room: s.room };
});
ok(pres.players === 2, 'el anfitrión ve 2 jugadores');

// estado de presencia en localStorage
const presState = await host.evaluate((room) => {
  const raw = localStorage.getItem('risky:presence:' + room);
  return raw ? Object.keys(JSON.parse(raw)) : [];
}, code);
ok(presState.length >= 1, `presencia registrada (${presState.length} jugadores)`);

// reutilizar sala: el invitado recarga y vuelve a entrar por el mismo enlace
await guest.reload({ waitUntil: 'domcontentloaded' });
await guest.waitForTimeout(7000);
const again = await guest.evaluate(() => ({ room: window.__risky.state.room, players: window.__risky.state.players.length }));
console.log('invitado tras recargar:', JSON.stringify(again));
ok(again.room === code, 'el invitado vuelve a la misma sala');
ok(again.players >= 2, 'el invitado recupera a los jugadores');

await host.screenshot({ path: '/tmp/p2p2-host.png' });
console.log(fails ? `${fails} FALLOS` : 'P2P AMPLIADO OK');
await b.close();
process.exit(fails?1:0);
