/* Prueba de persistencia: juega, recarga la página y comprueba que el estado vuelve. */
import { chromium } from 'playwright-core';
const URL = process.env.URL || 'http://127.0.0.1:8097/?fast=1&test=1';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const ctx = await b.newContext({ viewport: { width: 420, height: 880 } });
const p = await ctx.newPage();
const errs=[]; p.on('pageerror', e=>errs.push(e.message.slice(0,140)));
let fails=0; const ok=(c,m)=>{console.log(c?'  OK  '+m:'FALLA  '+m); if(!c) fails++;};

await p.goto(URL, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2200);
// partida en red (no solitario: es la que persiste)
await p.fill('#scene-root .card input.input', 'Persist');
await p.click('#scene-root .card .btn.primary.big');
await p.waitForTimeout(7000);
const code = await p.evaluate(() => window.__risky.state.room);
ok(!!code, 'sala creada: ' + code);

// añade un segundo jugador ficticio para poder arrancar y juega unos turnos
await p.evaluate(() => {
  const a = window.__risky;
  a.act({ type: 'join', player: { id: 'invitado1', name: 'Rival', color: 'cobalto', avatar: '🦊' } });
});
await p.waitForTimeout(600);
const startBtn = p.locator('#scene-root .card .btn.primary.big');
if (await startBtn.count()) { await startBtn.click(); await p.waitForTimeout(2500); }
const phase1 = await p.evaluate(() => window.__risky.state.phase);
ok(phase1 !== 'lobby', 'partida arrancada en red (fase ' + phase1 + ')');

// guarda el estado y recarga
const before = await p.evaluate(() => ({
  room: window.__risky.state.room,
  phase: window.__risky.state.phase,
  round: window.__risky.state.round,
  players: window.__risky.state.players.length,
  owners: Object.values(window.__risky.state.territories).map(t => t.owner).join(','),
  stored: !!localStorage.getItem('risky:game:' + window.__risky.state.room),
}));
ok(before.stored, 'la partida se guardó en localStorage');

await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2500);
const hasResume = await p.evaluate(() => !!document.querySelector('#scene-root .card button.btn'));
ok(hasResume, 'la portada se carga tras recargar');

// volver a entrar por el enlace de la sala
await p.goto(`${URL}&s=${code}`, { waitUntil: 'domcontentloaded' }).catch(()=>{});
await p.waitForTimeout(3000);
await p.goto(URL, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2500);

const stored = await p.evaluate((room) => {
  const raw = localStorage.getItem('risky:game:' + room);
  if (!raw) return null;
  const g = JSON.parse(raw);
  return { log: g.log?.length ?? 0, round: g.meta?.round, phase: g.meta?.phase, players: g.meta?.players };
}, code);
ok(!!stored && stored.log > 0, `el estado persiste (${stored?.log ?? 0} acciones, ronda ${stored?.round})`);

// reanudar desde la portada
const resumeBtn = p.locator('#scene-root .card button', { hasText: new RegExp(code.toUpperCase(), 'i') }).first();
if (await resumeBtn.count()) {
  await resumeBtn.click();
  await p.waitForTimeout(4000);
  const after = await p.evaluate(() => ({
    room: window.__risky.state.room,
    players: window.__risky.state.players.length,
    round: window.__risky.state.round,
  }));
  console.log('tras reanudar:', JSON.stringify(after));
  ok(after.room === code, 'se reanuda la misma sala');
  ok(after.players === before.players, `se recuperan los jugadores (${after.players})`);
} else {
  ok(false, 'no aparece el botón de continuar partida');
}

console.log(errs.length ? 'ERRORES: ' + errs.slice(0,3).join(' | ') : 'sin errores JS');
console.log(fails ? `${fails} FALLOS` : 'PERSISTENCIA OK');
await b.close();
process.exit(fails?1:0);
