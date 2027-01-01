/* Rivales artificiales. La IA no recibe privilegios: juega con las MISMAS acciones que un
   humano (reinforce, attack, conquer, trade, fortify), así que si el bot puede, el humano
   también. Tres niveles: fácil, normal y difícil. */
import { applyAction, resolveBattle, neighbors as neighborsOf, ownedTerritories as ownedOf } from './rules.js';
import { TERRITORY_IDS, TERRITORIES, CONTINENTS, CONTINENT_OF } from './board.js';
import { dealInitialState } from './rules.js';

export const BOT_NAMES = ['Otto', 'Bruma', 'Kastor', 'Wanda', 'Boris', 'Lía', 'Vasco', 'Némesis'];
export const BOT_LEVELS = { facil: 'Fácil', normal: 'Normal', dificil: 'Difícil' };

const rand = (n) => Math.floor(Math.random() * n);
const pick = (arr) => arr[rand(arr.length)];

/** Agrupa territorios por dueño y calcula las piezas de decisión desde el estado actual. */
function boardView(state) {
  const owner = {};
  const troops = {};
  for (const t of TERRITORY_IDS) {
    owner[t] = state.territories[t].owner;
    troops[t] = state.territories[t].troops;
  }
  return { owner, troops };
}

/** Continentes a los que le falta menos para estar completos (para el reparto de refuerzos). */
function continentGoals(state, me) {
  const { owner } = boardView(state);
  const out = [];
  for (const c of Object.values(CONTINENTS)) {
    const ids = TERRITORIES.filter((t) => t.continent === c.id).map((t) => t.id);
    const mine = ids.filter((t) => owner[t] === me).length;
    if (mine > 0 && mine < ids.length) out.push({ id: c.id, missing: ids.length - mine, bonus: c.bonus, ids });
  }
  out.sort((a, b) => a.missing - b.missing || b.bonus - a.bonus);
  return out;
}

/** Frontera: territorios míos con algún vecino enemigo. */
function frontLine(state, me) {
  const { owner } = boardView(state);
  return TERRITORY_IDS.filter((t) => owner[t] === me && neighborsOf(t).some((n) => owner[n] !== me));
}

function uniq(arr) {
  return [...new Set(arr)];
}

/** Coloca los refuerzos pendientes. Devuelve array de acciones. */
const cloneState = (state) => ({
  ...state,
  players: state.players.map((p) => ({ ...p, hand: [...(p.hand ?? [])] })),
  territories: Object.fromEntries(Object.entries(state.territories).map(([k, v]) => [k, { ...v }])),
  chat: [...(state.chat ?? [])],
  log: [...(state.log ?? [])],
});

export function planReinforce(state0, me, level) {
  // Se planifica sobre una copia: el estado real lo cambia solo el reducer, al aplicar el log.
  const state = cloneState(state0);
  const actions = [];
  let guard = 0;
  const order = continentGoals(state, me);
  const goals = order.flatMap((g) => g.ids.filter((t) => state.territories[t].owner !== me && neighborsOf(t).some((n) => state.territories[n].owner === me)));
  while (state.pending > 0 && guard++ < 60) {
    const front = uniq(frontLine(state, me));
    // elegir destino: primero completar continentes, luego el frente más débil
    let target = null;
    if (goals.length && level !== 'facil') {
      // el territorio propio vecino a un territorio del continente objetivo
      const goalSet = new Set(goals);
      const cand = front.filter((t) => neighborsOf(t).some((n) => goalSet.has(n)));
      target = cand.length ? pick(cand.slice(0, 4)) : null;
    }
    if (!target) {
      const scored = front
        .map((t) => ({ t, score: (state.territories[t].troops ?? 0) - (countEnemyNeighbors(state, t, me) * 1.5) - rand(3) }))
        .sort((a, b) => a.score - b.score);
      target = scored[0]?.t ?? pick(ownedOf(state, me));
    }
    if (!target) break;
    const r = applyAction(state, { type: 'reinforce', territories: [target], armies: 1 });
    if (r?.error) break;
    actions.push({ type: 'reinforce', territories: [target], armies: 1 });
    if (level === 'facil' && Math.random() < 0.5) break;
  }
  return actions;
}

function countEnemyNeighbors(state, t, me) {
  return neighborsOf(t).filter((n) => state.territories[n].owner !== me && state.territories[n].owner).length;
}

/** Una piña: atacar mientras la cuenta local sea buena. Devuelve acciones de ataque ya resueltas. */
export function planTurn(state0, me, level) {
  const state = cloneState(state0);
  const actions = [];
  const { troops, owner } = boardView(state);
  const maxAttacks = { facil: 4, normal: 10, dificil: 16 }[level] ?? 10;
  let attacks = 0;
  let guard = 0;
  while (attacks < maxAttacks && guard++ < 60) {
    // cuarteles: mis territorios con 2+ tropas y algún vecino enemigo
    const bases = TERRITORY_IDS.filter((t) => owner[t] === me && state.territories[t].troops >= 2 && neighborsOf(t).some((n) => state.territories[n].owner !== me));
    if (!bases.length) break;
    // prioriza debilidades y continentes que casi tiene
    const goal = continentGoals(state, me)[0];
    const scored = bases
      .map((b) => {
        const targets = neighborsOf(b).filter((n) => state.territories[n].owner !== me);
        const best = targets
          .map((t) => ({ t, d: state.territories[t].troops, bonus: goal && CONTINENT_OF(t) === goal.id ? 2 : 0 }))
          .sort((a, z) => a.d - a.bonus * 0.9 - (z.d - z.bonus * 0.9))[0];
        const ratio = state.territories[b].troops / (best ? Math.max(1, best.d) : 99);
        const autoWin = best && state.territories[b].troops >= best.d * 3;
        return { b, targets, ratio, best: best?.t, autoWin, score: ratio + (autoWin ? 2 : 0) - rand(2) * 0.3 };
      })
      .sort((a, z) => z.score - a.score);
    const base = scored[0];
    if (!base) break;
    const target = base.best ?? (base.autoWin ? base.targets.find((t) => !state.territories[t].owner) : null);
    if (!target) {
      // sin objetivo claro, marcar y dejar de atacar (evita bucles)
      break;
    }
    const targetTroops = state.territories[target].troops;
    const atk = state.territories[base.b].troops;
    if (level === 'dificil' && atk <= targetTroops && !base.autoWin) continue;
    if (level === 'normal' && atk <= targetTroops) continue;
    // ASALTO COMPLETO: se insiste hasta conquistar o quedarse sin tropas (no una ronda suelta)
    let rounds = 0;
    let conquered = false;
    while (rounds++ < 30) {
      const a = state.territories[base.b].troops;
      const d = state.territories[target].troops;
      if (a < 2 || d < 1) break;
      const r = resolveBattle(a, d, () => 1 + rand(6));
      const err = applyAction(state, { type: 'attack', from: base.b, to: target, dice: [r.lostDef, r.lostAtk] });
      if (err?.error) break;
      actions.push({ type: 'attack', from: base.b, to: target, dice: [r.lostDef, r.lostAtk] });
      if (state.territories[target].owner === me) {
        // conquistado: mover el grueso de las tropas
        const move = Math.max(1, state.territories[base.b].troops - 1);
        const c = applyAction(state, { type: 'conquer', from: base.b, to: target, move });
        if (!c?.error) actions.push({ type: 'conquer', from: base.b, to: target, move });
        conquered = true;
        break;
      }
    }
    attacks += 1;
    if (!conquered && state.territories[base.b].troops < 2) continue;
  }
  // maniobra final: juntar tropas de retaguardia hacia el frente
  const spread = uniq(frontLine(state, me));
  if (spread.length) {
    for (const t of TERRITORY_IDS) {
      if (state.territories[t].owner !== me || state.territories[t].troops < 2) continue;
      const near = neighborsOf(t).filter((n) => state.territories[n].owner === me && spread.includes(n) && !neighborsOf(n).every((x) => state.territories[x].owner === me));
      if (near.length) {
        const to = near[0];
        const move = state.territories[t].troops - 1;
        const f = applyAction(state, { type: 'fortify', from: t, to, troops: move });
        if (!f?.error) {
          actions.push({ type: 'fortify', from: t, to, troops: move });
          break;
        }
      }
    }
  }
  return actions;
}


