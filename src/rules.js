/* Reglas del Risk clásico, en forma de reducer determinista.
   Todos los clientes aplican la misma lista de acciones y llegan al mismo estado.
   El azar (dados, cartas) lo resuelve el anfitrión y viaja dentro de la acción. */
import { mapRegions, mapRegionTerritories, mapTerritoryIds, neighbors, mapRegionOf, mapTerritoryById } from './board.js';
import { FACTIONS } from './visual-theme.js';

export { neighbors, mapRegionOf as CONTINENT_OF };

export const PHASE = {
  LOBBY: 'lobby',
  DRAFT: 'draft',
  ATTACK: 'attack',
  MOVE: 'move',
  DONE: 'done',
};

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
// Alias de compatibilidad: las reglas y la interfaz comparten la única paleta de visual-theme.js.
export const COLORS = FACTIONS;

const emoji = ['🦞', '🐙', '🦊', '🐻', '🦉', '🐸'];
export const AVATARS = emoji;

export const cardValue = (card) => (card === 'comodin' ? 0 : card.infantry === undefined ? 1 : card.infantry);

/* ---------------------------------------------------------------- recuentos */
export function ownedTerritories(state, playerId) {
  return mapTerritoryIds().filter((t) => state.territories[t]?.owner === playerId);
}

export function troopCount(state, playerId) {
  return ownedTerritories(state, playerId).reduce((n, t) => n + state.territories[t].troops, 0);
}

export function continentsHeld(state, playerId) {
  const held = [];
  for (const c of mapRegions()) {
    if (mapRegionTerritories(c.id).every((t) => state.territories[t]?.owner === playerId)) held.push(c.id);
  }
  return held;
}

/** Refuerzos por inicio de turno: territorios/3 (mín. 3) + bonus de continentes. */
export function reinforcementsFor(state, playerId) {
  const ter = ownedTerritories(state, playerId).length;
  const base = Math.max(3, Math.floor(ter / 3));
  const bonus = continentsHeld(state, playerId).reduce((n, c) => n + (mapRegions().find((r) => r.id === c)?.bonus ?? 0), 0);
  return base + bonus;
}

/** Bonus del cambio de cartas según cuántos cambios se hayan hecho ya. */
export function tradeValue(tradeCount) {
  return [4, 6, 8, 10, 12, 15, 20, 25, 30][Math.min(tradeCount, 8)];
}

export function playersAlive(state) {
  return state.players.filter((p) => ownedTerritories(state, p.id).length > 0);
}

export function nextAliveIndex(state, fromIndex) {
  const n = state.players.length;
  for (let k = 1; k <= n; k++) {
    const i = (fromIndex + k) % n;
    const p = state.players[i];
    if (ownedTerritories(state, p.id).length > 0) return i;
  }
  return fromIndex;
}

export function currentPlayer(state) {
  return state.players[state.turn] ?? null;
}

/** Usa una carta de territorio para el reparto inicial: marca el territorio con más tropas del jugador. */
function placeClaim(state, playerId) {
  let best = null;
  for (const t of ownedTerritories(state, playerId)) if (!best || state.territories[t].troops > state.territories[best].troops) best = t;
  if (best) state.territories[best].troops += 1;
}

/** Roba una carta por conquista. Las pilas se reemplazan para que el plan
 * de un bot no pueda mutar la partida real al simular sus ataques. */
function drawConquestCard(state, player) {
  if (!state.cards) return; // registros anteriores al mazo de conquista
  let { deck, discard } = state.cards;
  if (!deck.length) [deck, discard] = [discard, []];
  if (!deck.length) return;
  player.hand = [...player.hand, { id: deck[0] }];
  state.cards = { deck: deck.slice(1), discard };
}

function discardCards(state, ids) {
  if (state.cards && ids.length) {
    state.cards = { ...state.cards, discard: [...state.cards.discard, ...ids] };
  }
}

/* ---------------------------------------------------------------- reducer */
/**
 * Aplica una acción a un estado (mutándolo) y devuelve { error } o null.
 * Acciones:
 *  - 'join'      { player: {id,name,color,avatar} }
 *  - 'leave'     { playerId }
 *  - 'start'     { seed, order:[playerId], claims:[territorio|'comodin'], troops:{territorio:n}, hands:{playerId:[cartas]}, deck?:[id], turn }
 *  - 'reinforce' { territories:[ids], armies }         (fase draft)
 *  - 'trade'     { cards:[c1,c2,c3], resumeDraft?:true }
 *  - 'attack'    { from, to, dice:[tropasDefensorasPerdidas, tropasAtacantesPerdidas] }
 *  - 'conquer'   { from, to, move }                     (mover tropas tras conquistar)
 *  - 'fortify'   { from, to, troops }
 *  - 'endTurn'   { eliminated?: playerId }          (eliminación detectada por el anfitrión)
 *  - 'chat'      { playerId, text }
 */
export function applyAction(state, action) {
  // con la partida terminada, solo se admite chat: cualquier otra acción es un error explícito
  if (state.phase === PHASE.DONE && action.type !== 'chat') {
    return { error: 'La partida ha terminado' };
  }
  switch (action.type) {
    case 'spectate': {
      // Modo espectador: entra a ver, sin plaza, sin color y sin turno.
      const v = action.spectator;
      if (!v?.id) return { error: 'Espectador sin id' };
      state.spectators = state.spectators ?? [];
      const existing = state.spectators.find((x) => x.id === v.id);
      if (existing) existing.name = v.name ?? existing.name;
      else if (state.spectators.length < 8) state.spectators.push({ id: v.id, name: v.name || 'Espectador' });
      return null;
    }
    case 'unspectate': {
      state.spectators = (state.spectators ?? []).filter((x) => x.id !== action.id);
      return null;
    }
    case 'join': {
      const p = action.player;
      if (state.players.some((x) => x.id === p.id)) return null;
      // si estaba como espectador, deja de estarlo
      state.spectators = (state.spectators ?? []).filter((x) => x.id !== p.id);
      if (state.phase !== PHASE.LOBBY) return { error: 'La partida ya ha empezado' };
      if (state.players.length >= MAX_PLAYERS) return { error: 'La sala está llena' };
      // COLOR ÚNICO: nunca dos generales con el mismo color. Se respeta el elegido si está libre.
      const used = new Set(state.players.map((x) => x.color));
      let color = p.color;
      if (!color || used.has(color)) {
        color = COLORS.map((c) => c.id).find((id) => !used.has(id)) ?? COLORS[0].id;
      }
      state.players.push({ ...p, color, hand: [], stats: { losses: 0, kills: 0, conquered: 0, reinforced: 0, traded: 0 } });
      return null;
    }
    case 'leave': {
      if (state.phase !== PHASE.LOBBY) return { error: 'No puedes salir con la partida en marcha' };
      state.players = state.players.filter((p) => p.id !== action.playerId);
      return null;
    }
    case 'start': {
      if (state.phase !== PHASE.LOBBY) return { error: 'Ya empezó' };
      if (state.players.length < MIN_PLAYERS) return { error: 'Faltan jugadores' };
      const order = action.order.filter((id) => state.players.some((p) => p.id === id));
      state.players = order.map((id) => state.players.find((p) => p.id === id));
      for (const t of mapTerritoryIds()) state.territories[t] = { owner: null, troops: 0 };
      for (const [t, n] of Object.entries(action.troops)) {
        state.territories[t] = { owner: action.owner[t], troops: n };
      }
      for (const [pid, hand] of Object.entries(action.hands ?? {})) {
        const p = state.players.find((x) => x.id === pid);
        if (p) p.hand = hand.map((card) => ({ ...card }));
      }
      // Garantiza estadísticas en todos los jugadores, vengan de 'join' o de un 'start' directo
      for (const p of state.players) {
        p.hand = p.hand ?? [];
        p.stats = p.stats ?? { losses: 0, kills: 0, conquered: 0, reinforced: 0, traded: 0 };
      }
      state.turn = action.turn ?? 0;
      state.round = 1;
      state.phase = PHASE.DRAFT;
      state.pending = reinforcementsFor(state, state.players[state.turn].id);
      state.tradeCount = 0;
      state.cards = action.deck ? { deck: action.deck.slice(), discard: [] } : null;
      state.log = action.log ?? [];
      return null;
    }
    case 'reinforce': {
      if (state.phase !== PHASE.DRAFT) return { error: 'No toca reforzar' };
      const me = state.players[state.turn].id;
      const total = action.territories.length * (action.armies ?? 1);
      if (total > state.pending) return { error: 'Más tropas de las disponibles' };
      const counts = {};
      for (const t of action.territories) {
        if (state.territories[t].owner !== me) return { error: 'Territorio ajeno' };
        counts[t] = (counts[t] ?? 0) + 1;
      }
      for (const [t, n] of Object.entries(counts)) state.territories[t].troops += n;
      state.pending -= total;
      if (state.players[state.turn]?.stats) state.players[state.turn].stats.reinforced += total;
      if (state.pending === 0) state.phase = PHASE.ATTACK;
      return null;
    }
    case 'trade': {
      if (state.phase === PHASE.LOBBY) return { error: 'La partida no ha empezado' };
      const me = state.players[state.turn];
      if (action.cards.length !== 3) return { error: 'Tres cartas' };
      const hand = [...me.hand];
      const rest = [...hand];
      for (const c of action.cards) {
        const i = rest.findIndex((x) => x.id === c);
        if (i < 0) return { error: 'No tienes esa carta' };
        rest.splice(i, 1);
      }
      const ter = action.cards.filter((c) => c !== 'comodin');
      const wilds = action.cards.length - ter.length;
      if (wilds > 1 && ter.length < 2) return { error: 'Cómo mucho un comodín' };
      me.hand = rest;
      discardCards(state, action.cards);
      const bonus = tradeValue(state.tradeCount);
      // +2 tropas en cada territorio usado, siempre que sea tuyo
      for (const t of ter) if (state.territories[t]?.owner === me.id) state.territories[t].troops += 2;
      state.pending += bonus;
      // Conserva la reproducción de las acciones guardadas antes de este arreglo.
      if (action.resumeDraft) state.phase = PHASE.DRAFT;
      state.tradeCount += 1;
      if (me.stats) me.stats.traded += 1;
      return null;
    }
    case 'attack': {
      if (state.phase !== PHASE.ATTACK) return { error: 'No es fase de ataque' };
      const me = state.players[state.turn].id;
      if (state.territories[action.from].owner !== me) return { error: 'No es tuyo' };
      if (!neighbors(action.from).includes(action.to)) return { error: 'No son vecinos' };
      if (state.territories[action.to].owner === me) return { error: 'Es tuyo' };
      const st = state.players[state.turn]?.stats;
      if (st) {
        st.losses += action.dice[1];
        st.kills += action.dice[0];
      }
      state.territories[action.from].troops -= action.dice[1];
      state.territories[action.to].troops -= action.dice[0];
      if (state.territories[action.to].troops <= 0) {
        if (st) st.conquered += 1;
        // Conquista inmediata: nunca se deja un territorio neutral a 0 (rompía el flujo y el color).
        // Ocupa 1 tropa como mínimo; el atacante puede reforzar la guarnición después.
        state.territories[action.to] = { owner: me, troops: 1 };
        state.territories[action.from].troops = Math.max(1, state.territories[action.from].troops);
        state.lastConquest = action.to;
        drawConquestCard(state, state.players[state.turn]);
      }
      return null;
    }
    case 'conquer': {
      // Mueve refuerzos del origen al territorio recién conquistado.
      const me = state.players[state.turn].id;
      if (state.territories[action.from].owner !== me) return { error: 'No es tuyo' };
      if (state.territories[action.to].owner !== me) return { error: 'No es tuyo el destino' };
      if (!neighbors(action.from).includes(action.to)) return { error: 'No son vecinos' };
      const move = Math.min(action.move, state.territories[action.from].troops - 1);
      if (move < 1) return { error: 'Falta una tropa en el origen' };
      state.territories[action.from].troops -= move;
      state.territories[action.to].troops += move;
      return null;
    }
    case 'fortify': {
      // Una sola maniobra por turno, permitida tras los ataques (como el Risk de mesa).
      if (state.phase === PHASE.DRAFT) return { error: 'Reparte antes de mover' };
      if (state.phase === PHASE.DONE) return { error: 'La partida ha terminado' };
      if (state.fortifiedThisTurn) return { error: 'Ya has movido este turno' };
      const me = state.players[state.turn].id;
      if (state.territories[action.from].owner !== me || state.territories[action.to].owner !== me) return { error: 'No es tuyo' };
      if (!connectedMine(state, action.from, action.to)) return { error: 'Sin camino propio' };
      const n = Math.min(action.troops, state.territories[action.from].troops - 1);
      if (n < 1) return { error: 'No queda tropa' };
      state.territories[action.from].troops -= n;
      state.territories[action.to].troops += n;
      state.fortifiedThisTurn = true;
      return null;
    }
    case 'endTurn': {
      state.pending = 0;
      state.fortifiedThisTurn = false; // la maniobra se recupera en el turno siguiente
      // ELIMINACIÓN AUTOMÁTICA: cualquier jugador sin territorios sale de la partida.
      // Antes dependía de que el cliente lo indicara; si no lo hacía, la partida no terminaba nunca.
      const sinTierra = new Set(
        state.players.filter((p) => ownedTerritories(state, p.id).length === 0).map((p) => p.id)
      );
      if (action.eliminated) sinTierra.add(action.eliminated);
      if (sinTierra.size) {
        let keep = state.turn;
        state.players = state.players.filter((p, i) => {
          if (!sinTierra.has(p.id)) return true;
          discardCards(state, p.hand.map(({ id }) => id));
          if (i <= keep) keep -= 1;
          return false;
        });
        state.turn = Math.max(0, Math.min(keep, state.players.length - 1));
      }
      const alive = playersAlive(state);
      if (alive.length <= 1) {
        state.phase = PHASE.DONE;
        state.winner = alive[0]?.id ?? null;
        return null;
      }
      // Se avanza por la lista actual; la eliminación se resuelve antes de volver a mirar el índice.
      state.turn = nextAliveIndex(state, state.turn);
      if (state.turn === 0) state.round += 1;
      const nxt = state.players[state.turn];
      state.pending = reinforcementsFor(state, nxt.id);
      state.phase = PHASE.DRAFT;
      return null;
    }
    case 'chat': {
      state.chat.push({ id: action.id ?? Math.random().toString(36).slice(2), playerId: action.playerId, text: String(action.text).slice(0, 240), at: Date.now() });
      state.chat = state.chat.slice(-80);
      return null;
    }
    default:
      return { error: `Acción desconocida ${action.type}` };
  }
}

/** ¿Hay camino entre `from` y `to` usando solo territorios del jugador? (rama-para-fortificar) */
export function connectedMine(state, from, to) {
  const owner = state.territories[from].owner;
  const seen = new Set([from]);
  const queue = [from];
  while (queue.length) {
    const t = queue.shift();
    if (t === to) return true;
    for (const n of neighbors(t)) {
      if (!seen.has(n) && state.territories[n].owner === owner) {
        seen.add(n);
        queue.push(n);
      }
    }
  }
  return false;
}

export function newState(roomCode, settings = {}) {
  const territories = {};
  for (const t of mapTerritoryIds()) territories[t] = { owner: null, troops: 0 };
  return {
    room: roomCode,
    settings: { fog: false, ...settings },
    phase: PHASE.LOBBY,
    players: [],
    spectators: [],
    territories,
    turn: 0,
    round: 1,
    pending: 0,
    tradeCount: 0,
    winner: null,
    chat: [],
    log: [],
    createdAt: Date.now(),
  };
}

/**
 * Reparto inicial (solo en el anfitrión): reparte los 42 territorios al azar entre jugadores
 * con 1 tropa y reparte las tropas de inicio clásicas (20/25/30/35/40 según jugadores) en ronda.
 * Devuelve los datos que viaja dentro de la acción 'start'.
 */
export function dealInitialState(state, seed, order0 = null, { conquestCards = false } = {}) {
  const rnd = mulberry32(seed);
  const order = order0 ? [...order0] : shuffle([...state.players.map((p) => p.id)], rnd);
  const pool = shuffle([...mapTerritoryIds()], rnd);
  const owner = {};
  pool.forEach((t, i) => {
    owner[t] = order[i % order.length];
  });
  // Reparto inicial clásico: un número de tropas por jugador, contando las que ya quedan en sus territorios.
  // Clásico por jugador (40/35/30/25/20). Con 2 jugadores no cuadra con 42 territorios (38 + 2), así que
  // se usan 21 tropas por jugador (42/2) para que el reparto sea exacto y justo.
  const startTroops = { 2: 21, 3: 35, 4: 30, 5: 25, 6: 20 }[order.length] ?? 20;
  const troops = {};
  for (const t of mapTerritoryIds()) troops[t] = 1;
  let left = startTroops * order.length - mapTerritoryIds().length;
  left = Math.max(0, left);
  const perPlayer = Math.floor(left / order.length);
  left -= perPlayer * order.length;
  for (const pid of order) {
    const mine = mapTerritoryIds().filter((t) => owner[t] === pid);
    let n = perPlayer;
    while (n > 0) {
      for (const t of mine) {
        if (n <= 0) break;
        troops[t] += 1;
        n -= 1;
      }
    }
  }
  for (let i = 0; i < left; i++) {
    const pid = order[i % order.length];
    const mine = mapTerritoryIds().filter((t) => owner[t] === pid);
    troops[mine[Math.floor(i / order.length) % mine.length]] += 1;
  }
  // Manos iniciales: 5 cartas clásicas de reparto (dominio de territorios) → aquí 3 cartas
  const hands = {};
  for (const pid of order) {
    const mine = shuffle(mapTerritoryIds().filter((t) => owner[t] === pid), rnd);
    hands[pid] = mine.slice(0, 3).map((t) => ({ id: t }));
  }
  const deal = { order, owner, troops, hands, turn: 0 };
  if (!conquestCards) return deal;
  // El emisor del start baraja una vez y comparte el orden con toda la sala.
  // Una copia por territorio y un comodín, acorde con el identificador de carta.
  const dealt = new Set(Object.values(hands).flatMap((hand) => hand.map(({ id }) => id)));
  const deck = shuffle([...mapTerritoryIds().filter((id) => !dealt.has(id)), 'comodin'], rnd);
  return { ...deal, deck };
}

export function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(arr, rnd) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Resolución de una batalla clásica: hasta 3 dados atacan, 2 defienden. Devuelve pérdidas [defensor, atacante]. */
export function resolveBattle(attackers, defenders, d6) {
  const a = Math.min(3, attackers - 1);
  const d = Math.min(2, defenders);
  const rolls = { a: [], d: [] };
  // la secuencia de dados se consume en bloque: primero todos los del atacante, luego los del defensor
  for (let i = 0; i < a; i++) rolls.a.push(d6());
  for (let i = 0; i < d; i++) rolls.d.push(d6());
  rolls.a.sort((x, y) => y - x);
  rolls.d.sort((x, y) => y - x);
  let lostDef = 0;
  let lostAtk = 0;
  for (let i = 0; i < Math.min(a, d); i++) {
    if (rolls.a[i] > rolls.d[i]) lostDef += 1;
    else lostAtk += 1;
  }
  return { lostDef, lostAtk, rolls, a, d };
}
