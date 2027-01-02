/* Banco de pruebas en NODE PURO: sin navegador, sin Pixi, sin DOM.
   Simula partidas enteras con los bots y valida invariantes en cada turno.
   Coste: ~40 MB de memoria y segundos, frente a ~1 GB por Chromium.
   Uso: node scripts/sim.mjs [partidas] [turnosMax] */
import { newState, applyAction, dealInitialState, PHASE, mulberry32, resolveBattle } from '../src/rules.js';
import { planReinforce, planTurn } from '../src/bot.js';
import { TERRITORY_IDS, neighbors, syncAdjacency, CLASSIC_EDGES } from '../src/board.js';
import { generateIsland, regionNeighbors } from '../src/island.js';

const GAMES = Number(process.argv[2] || 50);
const MAX_TURNS = Number(process.argv[3] || 1200);

/* ------------------------------------------------------------------ utilidades */
let failures = 0;
const fail = (game, turn, msg) => {
  failures += 1;
  console.log(`  ✗ partida ${game} turno ${turn}: ${msg}`);
};

/** Invariantes que NUNCA deben romperse. */
function checkInvariants(s, game, turn) {
  const problems = [];
  let owned = 0;
  for (const id of TERRITORY_IDS) {
    const t = s.territories[id];
    if (!t) {
      problems.push(`${id} no existe`);
      continue;
    }
    if (t.owner) {
      owned += 1;
      if (t.troops < 1) problems.push(`${id} con dueño y ${t.troops} tropas`);
      if (!s.players.some((p) => p.id === t.owner)) problems.push(`${id} con dueño inexistente ${t.owner}`);
    } else if (t.troops !== 0) {
      problems.push(`${id} sin dueño con ${t.troops} tropas`);
    }
  }
  if (owned !== 42 && s.phase !== PHASE.LOBBY) problems.push(`territorios con dueño ${owned}/42`);
  if (s.phase === PHASE.DRAFT && s.pending <= 0) problems.push('fase draft sin refuerzos');
  if (s.phase === PHASE.ATTACK && s.pending > 0) problems.push(`fase attack con ${s.pending} pendientes`);
  if (!s.players.length) problems.push('sin jugadores');
  if (s.cards) {
    const ids = [...s.cards.deck, ...s.cards.discard, ...s.players.flatMap((p) => p.hand.map((c) => c.id))];
    if (ids.length !== 43 || new Set(ids).size !== 43) problems.push('el mazo perdió o duplicó cartas');
  }
  if (s.turn < 0 || s.turn >= s.players.length) problems.push(`turno fuera de rango: ${s.turn}/${s.players.length}`);
  for (const p of problems) fail(game, turn, p);
  return problems.length === 0;
}

/* ------------------------------------------------------------------ una partida */
function playGame(game, { players = 3, level = 'normal' } = {}) {
  const seed = 1000 + game * 37;
  const random = mulberry32(seed);
  const s = newState('sim' + game);
  s.players = Array.from({ length: players }, (_, i) => ({ id: `p${i}`, name: `J${i}`, color: 'carmesi', hand: [] }));
  const deal = dealInitialState(s, seed, null, { conquestCards: process.env.CONQUEST_CARDS === '1' });
  const startErr = applyAction(s, { type: 'start', ...deal });
  if (startErr) return { error: `start: ${startErr.error}` };

  let turns = 0;
  let attacks = 0;
  while (s.phase !== PHASE.DONE && turns < MAX_TURNS) {
    const me = s.players[s.turn]?.id;
    if (!me) return { error: 'turno sin jugador', turns };

    // Cartas iniciales: canje antes de reforzar, igual que los bots de la app.
    const cards = s.players[s.turn].hand.slice(0, 3).map((c) => c.id);
    if (cards.length === 3 && cards.filter((c) => c === 'comodin').length <= 1) {
      const err = applyAction(s, { type: 'trade', cards, resumeDraft: true });
      if (err) fail(game, turns, `trade rechazado: ${err.error}`);
    }

    // refuerzos y ataques, aplicando como lo hace la app
    for (const a of planReinforce(s, me, level, random)) {
      const r = applyAction(s, a);
      if (r?.error) fail(game, turns, `reinforce rechazado: ${r.error}`);
    }
    for (const a of planTurn(s, me, level, random)) {
      if (a.type === 'attack') attacks += 1;
      const r = applyAction(s, a);
      // tras la conquista inmediata, un 'conquer' para mover tropas es válido; otros errores cuentan
      if (r?.error && !/No está vacío/.test(r.error)) fail(game, turns, `${a.type} rechazado: ${r.error}`);
    }

    // eliminación de jugadores sin territorios
    let eliminated = null;
    for (const p of s.players) {
      if (p.id !== me && TERRITORY_IDS.every((t) => s.territories[t].owner !== p.id)) eliminated = p.id;
    }
    const endErr = applyAction(s, { type: 'endTurn', eliminated });
    if (endErr?.error) fail(game, turns, `endTurn rechazado: ${endErr.error}`);

    turns += 1;
    if (!checkInvariants(s, game, turns)) return { error: 'invariantes', turns };
  }

  return {
    turns,
    attacks,
    phase: s.phase,
    winner: s.winner,
    done: s.phase === PHASE.DONE,
    playersLeft: s.players.length,
  };
}

/* ------------------------------------------------------------------ adyacencia */
function checkAdjacency() {
  console.log('\n— adyacencia del mapa —');
  const world = generateIsland(1);
  const visual = regionNeighbors(world.territories);
  const pairs = [];
  world.territories.forEach((t, r) => {
    for (const n of visual[r] ?? []) pairs.push([t.id, world.territories[n].id]);
  });
  syncAdjacency(pairs);
  const deg = TERRITORY_IDS.map((id) => neighbors(id).length);
  const isolated = TERRITORY_IDS.filter((id) => neighbors(id).length === 0);
  console.log(`  vecinos: min ${Math.min(...deg)}, media ${(deg.reduce((a, b) => a + b, 0) / deg.length).toFixed(2)}, max ${Math.max(...deg)}`);
  if (isolated.length) {
    console.log(`  ✗ territorios aislados: ${isolated.join(', ')}`);
    failures += 1;
  }
  // simetría
  let asym = 0;
  for (const id of TERRITORY_IDS) for (const n of neighbors(id)) if (!neighbors(n).includes(id)) asym += 1;
  if (asym) {
    console.log(`  ✗ adyacencias asimétricas: ${asym}`);
    failures += 1;
  }
  console.log(`  ${isolated.length || asym ? '✗' : '✓'} grafo coherente`);
  // restaurar el grafo clásico para el resto de pruebas
  syncAdjacency(CLASSIC_EDGES.map(([a, b]) => [a, b]));
}

/* ------------------------------------------------------------------ batallas */
function checkBattles() {
  console.log('\n— resolución de batallas —');
  const random = mulberry32(42);
  const d6 = () => 1 + Math.floor(random() * 6);
  let wins = 0;
  const N = 20000;
  for (let i = 0; i < N; i++) if (resolveBattle(4, 1, d6).lostDef > 0) wins += 1;
  const pct = (wins / N) * 100;
  const okRange = pct > 60 && pct < 72;
  console.log(`  4 atacantes vs 1 defensor: gana ronda ${pct.toFixed(1)}% ${okRange ? '✓' : '✗'}`);
  if (!okRange) failures += 1;
  // el defensor nunca tira más de 2 ni el atacante más de 3
  const r = resolveBattle(10, 10, d6);
  const okDice = r.a === 3 && r.d === 2;
  console.log(`  dados: atacante ${r.a}, defensor ${r.d} ${okDice ? '✓' : '✗'}`);
  if (!okDice) failures += 1;
}

/* ------------------------------------------------------------------ principal */
console.log(`Simulando ${GAMES} partidas (máx ${MAX_TURNS} turnos)\n`);
checkAdjacency();
checkBattles();

console.log('\n— partidas completas —');
const stats = { done: 0, stuck: 0, errors: 0, turns: [], attacks: [], wins: {} };
const t0 = Date.now();
for (let g = 1; g <= GAMES; g++) {
  const players = 2 + (g % 3); // 2, 3, 4 jugadores
  const res = playGame(g, { players, level: ['normal', 'dificil', 'facil'][g % 3] });
  if (res.error) {
    stats.errors += 1;
    console.log(`  partida ${g}: ERROR ${res.error} (turno ${res.turns ?? '?'})`);
    continue;
  }
  stats.turns.push(res.turns);
  stats.attacks.push(res.attacks);
  if (res.done) {
    stats.done += 1;
    stats.wins[res.winner] = (stats.wins[res.winner] ?? 0) + 1;
    console.log(`  partida ${g}: ${players}j · ${res.turns} turnos · ${res.attacks} ataques · gana ${res.winner}`);
  } else {
    stats.stuck += 1;
    console.log(`  partida ${g}: NO TERMINA en ${res.turns} turnos (${players}j, ${res.attacks} ataques)`);
  }
}

const ms = Date.now() - t0;
const avg = (a) => (a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : '—');
console.log(`\n— resumen —
  terminadas: ${stats.done}/${GAMES}
  sin terminar: ${stats.stuck}
  errores: ${stats.errors}
  turnos medios: ${avg(stats.turns)} (min ${Math.min(...stats.turns, Infinity)}, max ${Math.max(...stats.turns, 0)})
  ataques medios: ${avg(stats.attacks)}
  tiempo total: ${ms} ms (${(ms / GAMES).toFixed(0)} ms/partida)
  reparto de victorias: ${JSON.stringify(stats.wins)}`);

const ok = failures === 0 && stats.errors === 0 && stats.done === GAMES;
console.log(ok ? '\n✓ TODO OK' : `\n✗ ${failures + stats.errors} ERRORES · ${stats.stuck} PARTIDAS SIN TERMINAR`);
process.exit(ok ? 0 : 1);
