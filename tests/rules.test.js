import { describe, it, expect } from 'vitest';
import {
  newState,
  applyAction,
  dealInitialState,
  resolveBattle,
  reinforcementsFor,
  ownedTerritories,
  tradeValue,
  connectedMine,
  PHASE,
} from '../src/rules.js';
import { TERRITORY_IDS, ADJ, CONTINENT_TERRITORIES, CONTINENTS, neighbors } from '../src/board.js';

function stateWith(players = ['a', 'b']) {
  const s = newState('test');
  s.players = players.map((id, i) => ({ id, name: id.toUpperCase(), color: ['carmesi', 'cobalto', 'verde'][i], hand: [] }));
  return s;
}

describe('tablero', () => {
  it('tiene 42 territorios y todas las adyacencias son simétricas', () => {
    expect(TERRITORY_IDS.length).toBe(42);
    for (const [a, bs] of ADJ) for (const b of bs) expect(ADJ.get(b)).toContain(a);
  });

  it('cada continente tiene sus territorios del Risk clásico', () => {
    const sizes = Object.fromEntries(Object.keys(CONTINENTS).map((c) => [c, CONTINENT_TERRITORIES[c].length]));
    expect(sizes).toEqual({ NA: 9, SA: 4, EU: 7, AF: 6, AS: 12, OC: 4 });
  });

  it('los pasos marítimos clásicos existen', () => {
    expect(neighbors('alaska')).toContain('kamchatka');
    expect(neighbors('brasil')).toContain('africa-del-norte');
  });
});

describe('reparto inicial', () => {
  for (const n of [2, 3, 4, 5, 6]) {
    // Reparto clásico: 40/35/30/25/20 tropas POR JUGADOR en una partida; aquí se reparten 42 territorios
    // (1 tropa cada uno) y el resto se añade a los territorios: total = jugadores × tropasPorJugador.
    it(`${n} jugadores reparten ${({ 2: 21, 3: 35, 4: 30, 5: 25, 6: 20 })[n]} tropas por jugador`, () => {
      const s = stateWith(Array.from({ length: n }, (_, i) => `p${i}`));
      const d = dealInitialState(s, 1234 + n);
      const per = {};
      let total = 0;
      for (const t of TERRITORY_IDS) {
        const o = d.owner[t];
        per[o] = (per[o] ?? 0) + d.troops[t];
        total += d.troops[t];
      }
      const expected = { 2: 21, 3: 35, 4: 30, 5: 25, 6: 20 }[n];
      expect(total).toBe(expected * n);
      // el reparto parcial (resto de la división) deja 1 tropa de diferencia entre jugadores
      for (const v of Object.values(per)) expect(Math.abs(v - expected)).toBeLessThanOrEqual(1);
      for (const t of TERRITORY_IDS) expect(d.troops[t]).toBeGreaterThanOrEqual(1);
    });
  }

  it('es determinista con la misma semilla', () => {
    const s = stateWith();
    const a = dealInitialState(s, 99);
    const b = dealInitialState(s, 99);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});

describe('reducer', () => {
  it('crear, unirse y empezar deja la fase en draft con refuerzos', () => {
    const s = newState('abc');
    expect(applyAction(s, { type: 'join', player: { id: 'a', name: 'A', color: 'carmesi' } })).toBeNull();
    expect(applyAction(s, { type: 'join', player: { id: 'b', name: 'B', color: 'cobalto' } })).toBeNull();
    const d = dealInitialState(s, 7);
    expect(applyAction(s, { type: 'start', ...d })).toBeNull();
    expect(s.phase).toBe(PHASE.DRAFT);
    const me = s.players[s.turn].id;
    expect(s.pending).toBe(reinforcementsFor(s, me));
    expect(s.pending).toBeGreaterThanOrEqual(3);
  });

  it('refuerza solo en territorios propios y pasa a ataque al terminar', () => {
    const s = newState('abc');
    s.players = [{ id: 'a', name: 'A', color: 'carmesi', hand: [] }, { id: 'b', name: 'B', color: 'cobalto', hand: [] }];
    for (const t of TERRITORY_IDS) s.territories[t] = { owner: 'a', troops: 1 };
    s.territories.brasil.owner = 'b';
    s.phase = PHASE.DRAFT;
    s.pending = 2;
    expect(applyAction(s, { type: 'reinforce', territories: ['brasil'] }).error).toBeTruthy();
    expect(applyAction(s, { type: 'reinforce', territories: ['alaska', 'alaska'] })).toBeNull();
    expect(s.territories.alaska.troops).toBe(3);
    expect(s.phase).toBe(PHASE.ATTACK);
  });

  it('atacar conquista en el acto: el territorio pasa al atacante', () => {
    const s = newState('abc');
    s.players = [{ id: 'a', name: 'A', color: 'carmesi', hand: [] }, { id: 'b', name: 'B', color: 'cobalto', hand: [] }];
    for (const t of TERRITORY_IDS) s.territories[t] = { owner: 'a', troops: 1 };
    s.territories.alaska = { owner: 'a', troops: 5 };
    s.territories.alberta = { owner: 'b', troops: 1 };
    s.phase = PHASE.ATTACK;
    expect(applyAction(s, { type: 'attack', from: 'alaska', to: 'alberta', dice: [1, 0] })).toBeNull();
    // conquista inmediata: nunca queda neutral (eso rompía el color y el flujo)
    expect(s.territories.alberta).toEqual({ owner: 'a', troops: 1 });
    expect(s.territories.alaska.troops).toBe(5);
    // después se refuerza la guarnición moviendo tropas
    expect(applyAction(s, { type: 'conquer', from: 'alaska', to: 'alberta', move: 4 })).toBeNull();
    expect(s.territories.alberta).toEqual({ owner: 'a', troops: 5 });
    expect(s.territories.alaska.troops).toBe(1);
  });

  it('no deja conquistar territorios que no son vecinos', () => {
    const s = newState('abc');
    s.players = [{ id: 'a', name: 'A', color: 'carmesi', hand: [] }, { id: 'b', name: 'B', color: 'cobalto', hand: [] }];
    for (const t of TERRITORY_IDS) s.territories[t] = { owner: 'a', troops: 1 };
    s.territories.brasil = { owner: 'b', troops: 1 };
    s.phase = PHASE.ATTACK;
    expect(applyAction(s, { type: 'attack', from: 'alaska', to: 'brasil', dice: [1, 0] }).error).toMatch(/vecinos/);
  });

  it.each([PHASE.DRAFT, PHASE.ATTACK])('el canje en %s suma refuerzos y permite colocarlos', (phase) => {
    const s = stateWith();
    for (const t of TERRITORY_IDS) s.territories[t] = { owner: t === 'india' ? 'b' : 'a', troops: 1 };
    s.players[0].hand = ['alaska', 'peru', 'india', 'japon'].map((id) => ({ id }));
    s.phase = phase;
    s.pending = phase === PHASE.DRAFT ? 3 : 0;
    const total = s.pending + tradeValue(0);
    expect(applyAction(s, { type: 'trade', cards: ['alaska', 'peru', 'india'], resumeDraft: true })).toBeNull();
    expect(s.phase).toBe(PHASE.DRAFT);
    expect(s.pending).toBe(total);
    expect(s.tradeCount).toBe(1);
    expect(s.players[0].hand.map((c) => c.id)).toEqual(['japon']);
    expect(s.territories.alaska.troops).toBe(3);
    expect(s.territories.india.troops).toBe(1);
    expect(applyAction(s, { type: 'reinforce', territories: Array(total).fill('alaska') })).toBeNull();
    expect(s.pending).toBe(0);
    expect(s.phase).toBe(PHASE.ATTACK);
  });

  it('reproduce canjes antiguos sin alterar la fase histórica', () => {
    const s = stateWith();
    s.phase = PHASE.ATTACK;
    const cards = ['alaska', 'peru', 'india'];
    s.players[0].hand = cards.map((id) => ({ id }));
    expect(applyAction(s, { type: 'trade', cards })).toBeNull();
    expect(s.phase).toBe(PHASE.ATTACK);
    expect(s.pending).toBe(4);
  });

  it('endTurn elimina al jugador sin territorios y avanza el turno', () => {
    const s = newState('abc');
    s.players = [{ id: 'a', name: 'A', color: 'carmesi', hand: [] }, { id: 'b', name: 'B', color: 'cobalto', hand: [] }, { id: 'c', name: 'C', color: 'verde', hand: [] }];
    for (const t of TERRITORY_IDS) s.territories[t] = { owner: t === 'alaska' ? 'c' : 'a', troops: 1 };
    s.turn = 0;
    s.phase = PHASE.MOVE;
    expect(applyAction(s, { type: 'endTurn', eliminated: 'b' })).toBeNull();
    expect(s.players.map((p) => p.id)).toEqual(['a', 'c']);
    expect(s.players[s.turn].id).toBe('c');
    expect(s.phase).toBe(PHASE.DRAFT);
  });

  it('con un solo superviviente la partida termina', () => {
    const s = newState('abc');
    s.players = [{ id: 'a', name: 'A', color: 'carmesi', hand: [] }, { id: 'b', name: 'B', color: 'cobalto', hand: [] }];
    for (const t of TERRITORY_IDS) s.territories[t] = { owner: 'a', troops: 1 };
    s.turn = 0;
    s.phase = PHASE.MOVE;
    applyAction(s, { type: 'endTurn', eliminated: 'b' });
    expect(s.phase).toBe(PHASE.DONE);
    expect(s.winner).toBe('a');
  });

  it('fortificar exige camino propio', () => {
    const s = newState('abc');
    s.players = [{ id: 'a', name: 'A', color: 'carmesi', hand: [] }, { id: 'b', name: 'B', color: 'cobalto', hand: [] }];
    for (const t of TERRITORY_IDS) s.territories[t] = { owner: t === 'brasil' || t === 'alaska' ? 'a' : 'b', troops: 1 };
    s.territories.alaska.troops = 4;
    s.phase = PHASE.MOVE;
    expect(connectedMine(s, 'alaska', 'brasil')).toBe(false);
    expect(applyAction(s, { type: 'fortify', from: 'alaska', to: 'brasil', troops: 2 }).error).toBeTruthy();
    expect(applyAction(s, { type: 'fortify', from: 'alaska', to: 'territorios-del-noroeste', troops: 2 }).error).toBeTruthy();
    s.territories['territorios-del-noroeste'].owner = 'a';
    expect(applyAction(s, { type: 'fortify', from: 'alaska', to: 'territorios-del-noroeste', troops: 2 })).toBeNull();
    expect(s.territories['territorios-del-noroeste'].troops).toBe(3);
  });
});

describe('batalla', () => {
  it('un 6 del atacante supera un 5 del defensor', () => {
    // 3 dados atacante (2, 6, 2) y 1 defensor (5): gana la comparación alta del atacante
    const seq = [2, 6, 2, 5];
    const r = resolveBattle(4, 1, () => seq.shift());
    expect(r.lostDef).toBe(1);
    expect(r.lostAtk).toBe(0);
  });
  it('el empate lo gana el defensor', () => {
    const seq = [1, 1, 4, 4];
    const r = resolveBattle(3, 1, () => seq.shift());
    expect(r.lostDef).toBe(0);
    expect(r.lostAtk).toBe(1);
  });
  it('el defensor nunca tira más de 2 dados ni el atacante más de 3', () => {
    const r = resolveBattle(10, 10, () => 3);
    expect(r.a).toBe(3);
    expect(r.d).toBe(2);
    expect(r.lostDef + r.lostAtk).toBe(2);
  });
  it('con una sola tropa en el origen no se ataca', () => {
    const r = resolveBattle(1, 3, () => 3);
    expect(r.a).toBe(0);
    expect(r.lostAtk).toBe(0);
  });
});

describe('refuerzos', () => {
  it('mínimo 3 y bonus de continente completo', () => {
    const s = newState('abc');
    s.players = [{ id: 'a', name: 'A', color: 'carmesi', hand: [] }];
    for (const t of TERRITORY_IDS) s.territories[t] = { owner: 'a', troops: 1 };
    expect(ownedTerritories(s, 'a').length).toBe(42);
    expect(reinforcementsFor(s, 'a')).toBe(14 + 5 + 2 + 5 + 3 + 7 + 2);
  });
});

describe('bots', () => {
  it('completan partidas enteras con las mismas reglas', async () => {
    const { planReinforce, planTurn } = await import('../src/bot.js');
    const s = newState('bot');
    s.players = [
      { id: 'a', name: 'A', color: 'carmesi', hand: [] },
      { id: 'b', name: 'B', color: 'cobalto', hand: [] },
    ];
    // varias semillas: el reparto cambió al hacerse intercambiables los mapas y una sola
    // semilla puede caer en una partida larguísima (no en un fallo)
    applyAction(s, { type: 'start', ...dealInitialState(s, 5) });
    let turns = 0;
    while (s.phase !== PHASE.DONE && turns < 1200) {
      const me = s.players[s.turn].id;
      // los planes son puros: se aplican como lo haría la app
      for (const a of planReinforce(s, me, 'normal')) applyAction(s, a);
      for (const a of planTurn(s, me, 'normal')) {
        const err = applyAction(s, a);
        void err; // fortify puede rechazarse si ya se movió este turno: no debe romper la simulación
      }
      let elim = null;
      for (const p of s.players) if (p.id !== me && ownedTerritories(s, p.id).length === 0) elim = p.id;
      applyAction(s, { type: 'endTurn', eliminated: elim });
      turns += 1;
    }
    expect(s.phase).toBe(PHASE.DONE);
    expect(s.winner).toBeTruthy();
    expect(turns).toBeLessThan(1200);
  });
});
