/* Prueba de LÓGICA a gran velocidad (?fast=1): juega partidas enteras por intenciones y
   comprueba invariantes en cada turno. No sustituye a los clics reales: los complementa. */
import { chromium } from 'playwright-core';

const URL = process.env.URL || 'http://127.0.0.1:8097/?fast=1&test=1';
const GAMES = Number(process.env.GAMES || 3);
const b = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});

let fails = 0;
for (let g = 1; g <= GAMES; g++) {
  const p = await b.newPage({ viewport: { width: 420, height: 880 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 140)));
  p.on('console', (m) => m.type() === 'error' && errs.push(m.text().slice(0, 140)));
  await p.goto(URL, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(1800);

  const res = await p.evaluate(async () => {
    window.__risky.startSolo(1 + Math.floor(Math.random() * 3), 'normal');
    await new Promise((r) => setTimeout(r, 250));
    const log = [];
    let turns = 0;
    const t0 = Date.now();
    while (turns < 400 && Date.now() - t0 < 90000) {
      const st = await window.__test.waitMyTurn(15000);
      if (st === 'done') break;
      if (st !== 'mine') return { error: 'timeout esperando mi turno', turns, log };
      await window.__test.playTurn({ attacks: 8 });
      turns += 1;
      const probs = window.__test.check();
      if (probs.length) {
        log.push({ turn: turns, probs });
        break;
      }
    }
    const s = window.__test.state();
    return { turns, phase: s.phase, winner: s.winner, problems: window.__test.check(), log: log.slice(0, 3), ms: Date.now() - t0 };
  });

  const okEnd = res.phase === 'done' && !!res.winner;
  const onlyPerf = !okEnd && res.turns >= 400; // no termina: posible equilibrio infinito
  const label = okEnd ? 'termina con ganador' : onlyPerf ? 'NO TERMINA en 400 turnos' : 'estado incoherente';
  console.log(`partida ${g}: ${res.turns} turnos, ${res.ms} ms, fase ${res.phase}, ganador ${res.winner} → ${label}`);
  if (res.problems?.length) {
    console.log('  invariantes:', JSON.stringify(res.problems));
    fails++;
  }
  if (!okEnd && !onlyPerf) fails++;
  if (errs.length) {
    console.log('  errores JS:', errs.slice(0, 3).join(' | '));
    fails++;
  }
  await p.close();
}
await b.close();
console.log(fails ? `${fails} FALLOS` : 'LÓGICA OK');
process.exit(fails ? 1 : 0);
