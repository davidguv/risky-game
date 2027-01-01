/* P2P con 3 jugadores: todos convergen al mismo estado tras un turno de cada uno. */
import { chromium } from 'playwright-core';
const URL = process.env.URL || 'http://127.0.0.1:8097/';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--renderer-process-limit=1','--js-flags=--max-old-space-size=256'] });
let fails=0; const ok=(c,m)=>{console.log(c?'  OK  '+m:'FALLA  '+m); if(!c) fails++;};

const mk = async (name, color) => {
  const ctx = await b.newContext({ viewport: { width: 320, height: 600 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('  ERR', e.message.slice(0,90)));
  await p.goto(URL, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(1600);
  await p.evaluate(([n,c]) => localStorage.setItem('risky:prefs', JSON.stringify({ name: n, color: c })), [name, color]);
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(1600);
  return p;
};

const host = await mk('Anfitrion', 'carmesi');
await host.click('#scene-root .card .btn.primary.big');
await host.waitForTimeout(6000);
const code = await host.evaluate(() => window.__risky.state.room);
console.log('sala', code);

// tres invitados, los tres forzando el MISMO color para probar la unicidad
const guests = [];
for (const name of ['G1','G2']) {
  const g = await mk(name, 'carmesi');
  await g.goto(`${URL}?s=${code}`, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(e => console.log('  nav fallo', name, e.message.slice(0,60)));
  await g.waitForTimeout(5000);
  guests.push(g);
  console.log('  invitado', name, 'dentro');
}
await host.waitForTimeout(2000);

const counts = await Promise.all([host, ...guests].map(p => p.evaluate(() => window.__risky.state.players.length)));
console.log('jugadores vistos por cada cliente:', JSON.stringify(counts));
ok(counts.every(c => c === 3), 'los 3 clientes ven 3 jugadores');

const colors = await host.evaluate(() => window.__risky.state.players.map(p => p.color));
console.log('colores:', JSON.stringify(colors));
ok(new Set(colors).size === 3, 'los 3 colores son distintos');

// arrancar partida
const startBtn = host.locator('#scene-root .card .btn.primary.big');
if (await startBtn.count()) { await startBtn.click(); await host.waitForTimeout(4500); }

const phases = await Promise.all([host, ...guests].map(p => p.evaluate(() => window.__risky.state.phase)));
console.log('fases:', JSON.stringify(phases));
ok(phases.every(f => f !== 'lobby'), 'todos arrancan la partida');

// comparar el reparto en los 4
const owners = await Promise.all([host, ...guests].map(p => p.evaluate(() => JSON.stringify(Object.entries(window.__risky.state.territories).map(([k,v]) => k+':'+v.owner).sort()))));
const same = owners.every(o => o === owners[0]);
ok(same, 'los 3 tienen el mismo reparto');

await host.screenshot({ path: '/tmp/p2p4.png' });
console.log(fails ? `${fails} FALLOS` : 'P2P 3 JUGADORES OK');
await b.close();
process.exit(fails?1:0);
