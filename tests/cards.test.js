import { describe, expect, it } from 'vitest';
import { dealInitialState, applyAction, newState, neighbors, mulberry32 } from '../src/rules.js';
import { planTurn } from '../src/bot.js';

const start = (legacy = false) => {
  const s = newState('test');
  const log = ['a', 'b'].map((id) => ({ type: 'join', player: { id, name: id } }));
  for (const action of log) applyAction(s, action);
  const a = { type: 'start', ...dealInitialState(s, 42, ['a', 'b'], { conquestCards: !legacy }) };
  log.push(a);
  expect(applyAction(s, a)).toBeNull();
  const from = Object.keys(a.owner).find((id) => a.owner[id] === 'a' && neighbors(id).some((n) => a.owner[n] === 'b'));
  const to = neighbors(from).find((id) => a.owner[id] === 'b');
  const reinforce = { type: 'reinforce', territories: Array(s.pending).fill(from) };
  log.push(reinforce);
  expect(applyAction(s, reinforce)).toBeNull();
  return { s, log, from, to };
};

describe('cartas por conquista', () => {
  it('solo roba al cambiar de dueño, no al perder dados ni al ocupar; el historial reproduce el orden', () => {
    const { s, log, from, to } = start();
    expect(s.territories[to].owner).toBe('b');
    const [next] = s.cards.deck;
    const before = s.cards.deck.length;
    const run = (action) => {
      log.push(action);
      expect(applyAction(s, action)).toBeNull();
    };
    run({ type: 'attack', from, to, dice: [0, 1] });
    expect(s.cards.deck.length).toBe(before);
    run({ type: 'attack', from, to, dice: [1, 0] });
    expect(s.cards.deck.length).toBe(before - 1);
    expect(s.players[0].hand.at(-1)).toEqual({ id: next });
    run({ type: 'conquer', from, to, move: 1 });
    expect(s.cards.deck.length).toBe(before - 1);
    const replay = newState(s.room);
    for (const action of log) expect(applyAction(replay, action)).toBeNull();
    expect(replay.players).toEqual(s.players);
    expect(replay.cards).toEqual(s.cards);
    expect(s.players[0].hand.length).toBe(4);
  });

  it('recicla las cartas canjeadas al agotar el mazo', () => {
    const { s, from, to } = start();
    s.cards = { deck: [], discard: [] };
    const cards = s.players[0].hand.map(({ id }) => id);
    expect(applyAction(s, { type: 'trade', cards, resumeDraft: true })).toBeNull();
    expect(s.cards.discard).toEqual(cards);
    expect(applyAction(s, { type: 'reinforce', territories: Array(s.pending).fill(from) })).toBeNull();
    expect(applyAction(s, { type: 'attack', from, to, dice: [1, 0] })).toBeNull();
    expect(s.players[0].hand).toEqual([{ id: cards[0] }]);
    expect(s.cards).toEqual({ deck: cards.slice(1), discard: [] });
  });

  it('la simulación de ataques no consume el mazo real', () => {
    const { s } = start();
    const before = structuredClone(s);
    const plan = planTurn(s, 'a', 'normal', mulberry32(42));
    expect(s).toEqual(before);
    for (const a of plan) expect(applyAction(s, a)).toBeNull();
    expect(s.players[0].hand.length).toBeGreaterThan(3);
  });

  it('no concede cartas retroactivas en partidas antiguas', () => {
    const { s, from, to } = start(true);
    expect(applyAction(s, { type: 'attack', from, to, dice: [1, 0] })).toBeNull();
    expect(s.territories[to].owner).toBe('a');
    expect(s.players[0].hand.length).toBe(3);
    expect(s.cards).toBeNull();
  });
});
