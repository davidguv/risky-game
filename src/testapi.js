/* API de pruebas dentro del juego: permite jugar por INTENCIONES (no por píxeles) y consultar el
   estado. Sirve para dos cosas distintas, y conviene no mezclarlas:
     1. Comprobar la lógica y el flujo completo a gran velocidad (`?fast=1`), cientos de turnos.
     2. Comprobar que los toques reales llegan al sitio: eso sigue haciéndose con clics de verdad.
   La API no da privilegios: usa las mismas acciones que un jugador y pasa por el mismo reducer. */

export const TEST_MODE = (() => {
  if (typeof window === 'undefined') return false;
  const q = new URLSearchParams(location.search);
  return q.has('test') || q.has('fast');
})();

export function installTestApi(app) {
  if (!TEST_MODE) return;
  const api = {
    /** Estado resumido, sin objetos de Pixi. */
    state() {
      const s = app.state;
      return {
        phase: s.phase,
        round: s.round,
        turn: s.turn,
        turnPlayer: s.players[s.turn]?.id,
        myId: app.myId,
        mine: app.myTurn,
        pending: s.pending,
        winner: s.winner,
        players: s.players.map((p) => ({ id: p.id, name: p.name, hand: p.hand.length, territories: Object.values(s.territories).filter((t) => t.owner === p.id).length })),
        territories: Object.fromEntries(Object.entries(s.territories).map(([k, v]) => [k, { o: v.owner, t: v.troops }])),
        overlays: document.querySelectorAll('#scene-root > *').length,
        attacking: !!app.attacking,
        choice: !!document.querySelector('#hud .choice-bar'),
      };
    },

    /** Juega el turno completo del humano sin animaciones ni clics (lógica pura). */
    async playTurn({ reinforce = true, attacks = 6 } = {}) {
      const s = app.state;
      if (!app.myTurn) return { skipped: 'no es mi turno' };
      if (reinforce && s.pending > 0) app.autoReinforce();
      let made = 0;
      for (let i = 0; i < attacks; i++) {
        const plan = api.bestAttack();
        if (!plan) break;
        app.tapTerritory(plan.from);
        if (app.selected !== plan.from) app.tapTerritory(plan.from);
        if (app.selected !== plan.from) break;
        app.tapTerritory(plan.to);
        // con ?fast=1 no hay animación: el estado ya cambió
        made += 1;
        if (app.state.territories[plan.to].owner === app.myId) {
          // conquista: ocupar con lo máximo
          const max = app.state.territories[plan.from].troops - 1;
          if (max > 0) app.act({ type: 'conquer', from: plan.from, to: plan.to, move: max });
          app.selected = null;
        }
        app.selected = null;
        app.render();
      }
      app.endTurn();
      return { attacks: made };
    },

    /** Mejor par de ataque según tropas. */
    bestAttack() {
      const s = app.state;
      let best = null;
      for (const [id, t] of Object.entries(s.territories)) {
        if (t.owner !== app.myId || t.troops < 2) continue;
        for (const n of app.legalTargetsFor(id)) {
          const d = s.territories[n];
          if (!d.owner) continue;
          const score = t.troops - d.troops * 1.6;
          if (!best || score > best.score) best = { from: id, to: n, score, atk: t.troops, def: d.troops };
        }
      }
      return best;
    },

    /** Avanza hasta que vuelva a tocar al humano, jugando los turnos de los bots. */
    async waitMyTurn(maxMs = 20000) {
      const t0 = Date.now();
      while (Date.now() - t0 < maxMs) {
        if (app.state.phase === 'done') return 'done';
        if (app.myTurn) return 'mine';
        await new Promise((r) => setTimeout(r, 120));
      }
      return 'timeout';
    },

    /** Juega N turnos propios (y deja que los bots respondan). */
    async playTurns(n = 10, { maxMs = 120000 } = {}) {
      const t0 = Date.now();
      let played = 0;
      while (played < n && Date.now() - t0 < maxMs) {
        const st = await api.waitMyTurn(20000);
        if (st === 'done') return { played, done: true, winner: app.state.winner };
        if (st !== 'mine') return { played, timeout: true };
        await api.playTurn();
        played += 1;
      }
      return { played, phase: app.state.phase, winner: app.state.winner };
    },

    /** Invariantes del juego: si algo se rompe, se sabe en qué turno. */
    check() {
      const s = app.state;
      const problems = [];
      if (s.phase === 'done') return problems;
      for (const [id, t] of Object.entries(s.territories)) {
        if (t.owner && t.troops < 1) problems.push(`${id} con ${t.troops} tropas y dueño`);
        if (!t.owner && t.troops !== 0) problems.push(`${id} sin dueño pero con ${t.troops} tropas`);
      }
      const owned = Object.values(s.territories).filter((t) => t.owner).length;
      if (owned !== 42) problems.push(`territorios con dueño: ${owned}/42`);
      if (s.phase === 'attack' && s.pending > 0) problems.push(`fase attack con ${s.pending} refuerzos pendientes`);
      if (s.phase === 'draft' && s.pending <= 0) problems.push('fase draft sin refuerzos pendientes');
      if (!s.players.length) problems.push('sin jugadores');
      return problems;
    },

    /** Cierra cualquier ventana abierta. */
    closeAll() {
      let n = 0;
      while (document.querySelector('#scene-root > *')) {
        document.querySelector('#global-close')?.click();
        const top = [...document.querySelectorAll('#scene-root > *')].pop();
        top?.remove();
        n += 1;
        if (n > 20) break;
      }
      return n;
    },

    fast(on = true) {
      window.__riskyFast = !!on;
    },
  };
  app.test = api;
  window.__test = api;
  return api;
}
