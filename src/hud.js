/* HUD estilo Chesstopia: barra superior oscura y bandeja inferior con acciones grandes. */
import { h, ico, colorOf, dieFace } from './ui.js';
import { COLORS, reinforcementsFor, continentsHeld, ownedTerritories } from './rules.js';
import { territoryName, CONTINENTS } from './board.js';
import { LOGO_SVG } from './icons.js';

export class Hud {
  constructor(root, actions) {
    this.root = root;
    this.a = actions;
    this.mode = 'attack';
    this.build();
  }

  build() {
    this.root.innerHTML = '';
    const top = h('div', { class: 'hud-top' });
    this.btnMenu = h('button', { class: 'icon-disc', 'aria-label': 'Menú', title: 'Menú' }, '☰');
    this.btnMenu.onclick = () => this.a.onMenu();
    this.turnStat = stat('Turno', '—');
    this.pendingStat = stat('Refuerzos', '0');
    this.scoreStat = stat('Territorio', '0');
    this.roundStat = stat('Ronda', '1');
    this.btnDay = h('button', { class: 'icon-disc', 'aria-label': 'Diálogo', html: ico('chat') });
    this.btnDay.onclick = () => this.a.onChat();
    top.append(this.btnMenu, h('div', { class: 'stats' }, this.turnStat.el, this.pendingStat.el, this.scoreStat.el, this.roundStat.el), this.btnDay);
    this.top = top;

    // bandeja inferior
    this.hint = h('div', { class: 'tray-hint' }, '');
    this.bReinforce = trayBtn('flags', 'Repartir', () => this.a.onReinforce());
    this.bAttack = trayBtn('sword', 'Atacar', () => this.a.onAttack());
    this.bMove = trayBtn('hand', 'Mover', () => this.a.onMove());
    this.bEnd = trayBtn('dieAtk', 'Terminar', () => this.a.onEnd(), 'primary');
    this.bEnd.classList.remove('primary');
    this.bEnd.classList.add('good');
    this.actions = h('div', { class: 'tray-actions' }, this.bReinforce, this.bAttack, this.bMove, this.bEnd);
    this.tray = h('div', { class: 'tray', style: 'display:none' }, this.hint, this.actions);

    this.btnCards = roundBtn('cards', 'Cartas', () => this.a.onCards());
    this.btnBadge = h('b', { style: 'position:absolute;top:-4px;right:-6px;background:#e53e3e;color:#fff;border-radius:999px;font-size:11px;padding:0 5px;display:none' }, '0');
    this.btnCards.querySelector('.disc').style.position = 'relative';
    this.btnCards.querySelector('.disc').append(this.btnBadge);
    this.btnPlayers = roundBtn('flag', 'Jugadores', () => this.a.onPlayers());
    this.btnFit = roundBtn('globe', 'Ver todo', () => this.a.onFit());
    this.bottom = h('div', { class: 'hud-bottom' }, this.btnCards, this.tray, this.btnPlayers);
    this.btnFit.style.display = 'none';
    this.hudHost = document.getElementById('hud');
    this.hudHost.append(this.top, this.bottom);
  }

  setMode(mode) {
    this.mode = mode;
    for (const [k, b] of [['reinforce', this.bReinforce], ['attack', this.bAttack], ['move', this.bMove]]) b.classList.toggle('active', k === mode);
  }

  showGame() {
    this.top.style.display = 'flex';
    this.bottom.style.display = 'flex';
  }

  showLobby() {
    this.top.style.display = 'none';
    this.bottom.style.display = 'none';
  }

  update(state, meId, hint) {
    const me = state.players.find((p) => p.id === meId);
    const cur = state.players[state.turn];
    const myTurn = cur?.id === meId;
    this.turnStat.set(cur ? `${cur.name}${myTurn ? ' (tú)' : ''}` : '—', cur ? colorOf(COLORS, cur.color).fill : '#fff');
    const reinf = myTurn ? state.pending : 0;
    this.pendingStat.set(String(reinf), reinf > 0 ? 'urgent' : '');
    const mine = ownedTerritories(state, meId).length;
    this.scoreStat.set(`${mine}/42`);
    this.roundStat.set(String(state.round));
    if (hint !== undefined) this.hint.textContent = hint ?? '';
    const phase = state.phase;
    this.bReinforce.disabled = !(myTurn && phase === 'draft');
    this.bAttack.disabled = !(myTurn && (phase === 'attack' || phase === 'draft'));
    this.bMove.disabled = !(myTurn && (phase === 'move' || phase === 'attack'));
    this.bEnd.disabled = !myTurn || phase === 'done';
    this.bEnd.querySelector('span').textContent = phase === 'draft' && state.pending > 0 ? 'Siguiente' : 'Terminar';
    this.bEnd.disabled = !myTurn;
    if (me) {
      this.btnBadge.textContent = String(me.hand.length);
      this.btnBadge.style.display = me.hand.length ? 'block' : 'none';
    }
    this.setMode(this.mode);
  }
}

function stat(label, init) {
  const b = h('b', {}, init);
  const el = h('div', { class: 'stat' }, h('small', {}, label), b);
  return { el, set: (v, color) => ((b.textContent = v), (b.style.color = color || '#fff')) };
}

function trayBtn(iconName, label, onclick, cls = '') {
  const b = h('button', { class: `btn ${cls}`, html: `<span style="display:grid">${ico(iconName)}</span><span>${label}</span>` });
  b.onclick = onclick;
  return b;
}

function roundBtn(iconName, label, onclick, cls = '') {
  const b = h('button', { class: `round-btn ${cls}` }, h('span', { class: 'disc' }, h('span', { html: ico(iconName), style: 'display:grid' })), h('span', { class: 'lbl' }, label));
  b.onclick = onclick;
  return b;
}

/* ------------------------------------------------------------ combate */
export function openBattle({ from, to, attackers, defenders, onRoll, onDone, playerName, defenderName }) {
  return new Promise((resolve) => {
    const atkDice = h('div', { class: 'dice-side' });
    const defDice = h('div', { class: 'dice-side' });
    const result = h('div', { class: 'fight-result' }, `${territoryName(from)} → ${territoryName(to)}`);
    const btn = h('button', { class: 'btn primary big', style: 'width:100%' }, '¡Lanzar dados!');
    const retreat = h('button', { class: 'btn ghost', style: 'width:100%' }, 'Dejar de atacar');
    const card = h(
      'div',
      { class: 'card' },
      h('div', { class: 'dlg-head' }, h('div', { class: 'bust', style: 'background:#e53e3e' }, '⚔'), h('div', {}, h('div', { class: 'dlg-title' }, 'Ataque'), h('div', { class: 'dlg-sub' }, `${playerName} ataca a ${defenderName}`))),
      h('div', { class: 'dice-row' }, atkDice, defDice),
      result,
      h('p', { class: 'muted center small', style: 'margin:4px 0 12px' }, 'Hasta 3 dados atacan, 2 defienden. Empate → pierde el atacante.'),
      btn,
      h('div', { style: 'height:8px' }),
      retreat,
    );
    const host = h('div', { class: 'scene' }, card);
    document.getElementById('scene-root').appendChild(host);

    let rolling = false;
    const show = (rolls) => {
      atkDice.innerHTML = '';
      defDice.innerHTML = '';
      atkDice.append(h('div', { class: 'dlg-sub' }, 'Atacante'), h('div', { style: 'display:flex;gap:6px' }, ...rolls.a.map((v) => h('div', { class: `die atk ${v === Math.max(...rolls.a) && !rolls.aWin ? 'lost' : ''}`, html: dieFace(v) }))));
      defDice.append(h('div', { class: 'dlg-sub' }, 'Defensor'), h('div', { style: 'display:flex;gap:6px' }, ...rolls.d.map((v) => h('div', { class: `die def ${v === Math.min(...rolls.d) ? 'lost' : ''}`, html: dieFace(v) }))));
    };
    btn.onclick = async () => {
      if (rolling) return;
      rolling = true;
      btn.disabled = true;
      const r = await onRoll();
      show(r.rolls);
      result.textContent = r.lostDef + r.lostAtk === 0 ? 'Sin bajas' : `−${r.lostDef} defensor · −${r.lostAtk} atacante`;
      rolling = false;
      btn.disabled = false;
      if (r.attackerTroops <= 1) {
        result.textContent = 'Te queda una sola tropa: no puedes seguir atacando.';
        btn.disabled = true;
        btn.textContent = 'Cerrar';
        btn.onclick = () => done(r);
        retreat.style.display = 'none';
      } else if (r.defenderTroops <= 0) {
        btn.textContent = '¡Conquistado! Elegir tropas';
        btn.onclick = () => {
          host.remove();
          onDone(r);
        };
        retreat.style.display = 'none';
      }
    };
    const done = (r) => {
      host.remove();
      resolve(r);
    };
    retreat.onclick = () => done(null);
  });
}
