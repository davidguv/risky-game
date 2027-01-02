import { expect, it, vi } from 'vitest';
import { planReinforce } from '../src/bot.js';
import { applyAction, dealInitialState, newState, PHASE } from '../src/rules.js';

it.each([['facil', 3], ['normal', 65], ['dificil', 65]])(
  'el bot %s coloca sus %i refuerzos sin alterar el estado al planificar',
  (level, pending) => {
    const state = newState('bot-test');
    state.players = [{ id: 'a' }, { id: 'b' }];
    expect(applyAction(state, { type: 'start', ...dealInitialState(state, 42) })).toBeNull();
    state.pending = pending;
    const player = state.players[state.turn];
    const before = structuredClone(state);
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    let actions;
    try {
      actions = planReinforce(state, player.id, level);
    } finally {
      random.mockRestore();
    }
    expect(actions.flatMap(a => a.territories)).toHaveLength(pending);
    expect(state).toEqual(before);
    for (const action of actions) expect(applyAction(state, action)).toBeNull();
    expect(state.pending).toBe(0);
    expect(state.phase).toBe(PHASE.ATTACK);
    expect(player.stats.reinforced).toBe(pending);
  }
);
