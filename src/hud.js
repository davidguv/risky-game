/* HUD estilo Chesstopia: barra superior oscura y bandeja inferior con acciones grandes. */
import { h, ico, colorOf } from './ui.js';
import { COLORS, reinforcementsFor, continentsHeld, ownedTerritories } from './rules.js';
import { territoryName, CONTINENTS } from './board.js';
import { LOGO_SVG } from './icons.js';
import { UI } from './visual-theme.js';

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
    // Rótulos CORTOS: en un móvil de 390 px los cuatro datos ocupan 209 px y el hueco útil es
    // menor, así que «Refuerzos» y «Territorio» se pegaban uno a otro. Con 4 letras caben
    // holgados y se entienden igual (el título largo queda en el tooltip).
    this.turnStat = stat('Turno', '—');
    this.pendingStat = stat('Refuer.', '0');
    this.scoreStat = stat('Terr.', '0');
    this.roundStat = stat('Ronda', '1');
    this.pendingStat.title = 'Refuerzos sin colocar';
    this.scoreStat.title = 'Territorios que controlas';
    this.btnDay = h('button', { class: 'icon-disc', 'aria-label': 'Diálogo', html: ico('chat') });
    this.btnDay.onclick = () => this.a.onChat();
    top.append(this.btnMenu, h('div', { class: 'stats' }, this.turnStat.el, this.pendingStat.el, this.scoreStat.el, this.roundStat.el), this.btnDay);
    this.top = top;

    // bandeja inferior
    this.hint = h('div', { class: 'tray-hint' }, '');
    this.bReinforce = trayBtn('flags', 'Repartir', () => this.a.onReinforce());
    this.bAttack = trayBtn('sword', 'Atacar', () => this.a.onAttack());
    this.bMove = trayBtn('hand', 'Mover', () => this.a.onMove());
    this.bEnd = trayBtn('flag', 'Terminar', () => this.a.onEnd());
    this.bEnd.classList.remove('primary');
    this.bEnd.classList.add('good');
    this.actions = h('div', { class: 'tray-actions' }, this.bReinforce, this.bAttack, this.bMove, this.bEnd);
    this.tray = h('div', { class: 'tray' }, this.hint, this.actions);

    this.btnCards = roundBtn('cards', 'Cartas', () => this.a.onCards());
    this.btnBadge = h('b', { style: `position:absolute;top:-4px;right:-6px;background:${UI.bad};color:#fff;border-radius:999px;font-size:11px;padding:0 5px;display:none` }, '0');
    this.btnCards.querySelector('.disc').style.position = 'relative';
    this.btnCards.querySelector('.disc').append(this.btnBadge);
    this.btnPlayers = roundBtn('flag', 'Jugadores', () => this.a.onPlayers());
    this.btnFit = roundBtn('globe', 'Ver todo', () => this.a.onFit());
    this.btnFit.classList.add('fit-btn');
    this.bottom = h('div', { class: 'hud-bottom' }, this.btnCards, this.tray, this.btnPlayers);
    this.hudHost = document.getElementById('hud');
    this.hudHost.append(this.top, this.bottom);
    // Control de cámara flotante: no compite por el ancho de las cuatro acciones ni de Cartas/Jugadores.
    this.hudHost.append(this.btnFit);
  }

  setOverview(overview) {
    const label = this.btnFit.querySelector('.lbl');
    if (label) label.textContent = overview ? 'Mi imperio' : 'Ver todo';
    this.btnFit.setAttribute('aria-label', overview ? 'Volver a mi imperio' : 'Ver todo el mapa');
    this.btnFit.setAttribute('aria-pressed', String(!!overview));
    this.btnFit.title = overview ? 'Volver a la vista de juego' : 'Ver todo el mapa';
  }

  setMode(mode) {
    this.mode = mode;
    for (const [k, b] of [['reinforce', this.bReinforce], ['attack', this.bAttack], ['move', this.bMove]]) b.classList.toggle('active', k === mode);
  }

  /** Aviso de que estás en modo espectador. */
  setSpectator(on) {
    if (on === this._spectator) return;
    this._spectator = on;
    if (on) {
      if (!this.spectatorBadge) {
        this.spectatorBadge = h('div', { class: 'spectator-badge' }, '👁 Modo espectador');
        this.top.appendChild(this.spectatorBadge);
      }
      this.spectatorBadge.style.display = 'block';
      // sin bandeja de acciones: no juegas
      if (this.tray) this.tray.style.display = 'none';
    } else {
      if (this.spectatorBadge) this.spectatorBadge.style.display = 'none';
      if (this.tray) this.tray.style.display = '';
    }
  }

  /** Aviso de que estás jugando en local sin el anfitrión (se sincronizará al volver). */
  setOffline(off) {
    if (off === this._offline) return;
    this._offline = off;
    if (off) {
      if (!this.offlineBadge) {
        this.offlineBadge = h('div', { class: 'offline-badge' }, 'Sin anfitrión · jugando en local');
        this.top.appendChild(this.offlineBadge);
      }
      this.offlineBadge.style.display = 'block';
    } else if (this.offlineBadge) {
      this.offlineBadge.style.display = 'none';
    }
  }

  /** Texto de ayuda sobre el mapa. */
  setHint(text) {
    if (this.hint && text !== undefined) this.hint.textContent = text;
  }

  /** Opciones temporales ancladas a la bandeja (sin modales), devuelve promesa con el valor. */
  showChoice(title, options) {
    this.clearChoice();
    return new Promise((resolve) => {
      const bar = h('div', { class: 'choice-bar' });
      for (const o of options) {
        const b = h('button', { class: `btn ${o.kind ?? ''}` }, o.label);
        b.onclick = () => {
          o.onClick?.();
          if (!o.stay) resolve(o.value);
          else if (o.value !== undefined) resolve(o.value);
        };
        bar.appendChild(b);
      }
      this.choiceEl = h('div', { class: 'choice-wrap' }, h('div', { class: 'choice-title' }, title), bar);
      this.tray.appendChild(this.choiceEl);
    });
  }

  clearChoice() {
    this.choiceEl?.remove();
    this.choiceEl = null;
  }

  showGame() {
    this.top.style.display = 'flex';
    this.bottom.style.display = 'flex';
  }

  showLobby() {
    this.top.style.display = 'none';
    this.bottom.style.display = 'none';
  }

  /**
   * Indicador de red permanente: conectado o no, cuántos participantes hay en línea y por dónde
   * va la conexión (red local, IP pública o relé).
   */
  setNetwork(info) {
    if (!this.netEl) {
      this.netEl = h('div', { class: 'net-badge' });
      this.top.appendChild(this.netEl);
    }
    const { online = 0, total = 0, onlinePlayers = 0, routeLabel = null, label = '' } = info;
    const connected = online > 1 || onlinePlayers > 1;
    this.netEl.classList.toggle('on', connected);
    this.netEl.classList.toggle('solo', !!info.solo);
    const dot = connected || info.solo ? '●' : '○';
    // Texto corto: el marcador ya ocupa toda la fila. La ruta y el estado completo, en el
    // tooltip, para no robar ancho a los datos de la partida.
    const people = info.solo ? '1' : `${Math.max(onlinePlayers, online)}/${total}`;
    this.netEl.innerHTML = `<b>${dot}</b>${people}`;
    this.netEl.title = `${label}${routeLabel ? ' · ' + routeLabel : ''}`;
  }

  update(state, meId, hint) {
    const me = state.players.find((p) => p.id === meId);
    const cur = state.players[state.turn];
    const myTurn = cur?.id === meId;
    // El nombre se recorta: «General (tú)» ocupaba 94 px y empujaba el resto del marcador.
    // Quién juega se ve por el color y por el propio nombre; «tú» va al tooltip.
    const nombre = cur ? String(cur.name ?? '').slice(0, 9) : '';
    this.turnStat.set(cur ? (myTurn ? `${nombre} ▸` : nombre) : '—', cur ? colorOf(COLORS, cur.color).fill : '#fff');
    this.turnStat.el.title = myTurn ? 'Es tu turno' : `Turno de ${cur?.name ?? '—'}`;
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
    const endLabel = phase === 'draft' && state.pending > 0 ? 'Pasar' : 'Terminar';
    const lbl = this.bEnd.querySelectorAll('span')[1];
    if (lbl && lbl.textContent !== endLabel) lbl.textContent = endLabel;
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
    const troopLine = h('div', { class: 'muted center small', style: 'margin:6px 0 10px' }, `${attackers} tropas atacan · ${defenders} defienden`);

    const rollBtn = h('button', { class: 'btn primary big', style: 'width:100%' }, '¡Lanzar dados!');
    const stopBtn = h('button', { class: 'btn ghost', style: 'width:100%;margin-top:8px' }, 'Dejar de atacar');

    // ✕ propio del diálogo: siempre cierra, pase lo que pase
    const xBtn = h('button', { class: 'btn icon', 'aria-label': 'Cerrar combate', style: 'margin-left:auto;flex:none;background:#edf2f7' }, '✕');
    const card = h(
      'div',
      { class: 'card' },
      h('div', { class: 'dlg-head' }, h('div', { class: 'bust', style: `background:${UI.bad}` }, '⚔'), h('div', { style: 'flex:1' }, h('div', { class: 'dlg-title' }, 'Ataque'), h('div', { class: 'dlg-sub' }, `${playerName} ataca a ${defenderName}`)), xBtn),
      h('div', { class: 'dice-row' }, atkDice, defDice),
      result,
      troopLine,
      rollBtn,
      stopBtn,
    );
    const host = h('div', { class: 'scene' }, card);
    document.getElementById('scene-root').appendChild(host);

    let rolling = false;
    let finished = false;
    let last = null;

    const close = (payload) => {
      if (finished) return;
      finished = true;
      host.remove();
      resolve(payload);
    };
    xBtn.onclick = () => {
      if (last && last.defenderTroops <= 0) {
        host.remove();
        finished = true;
        onDone(last);
        resolve(last);
        return;
      }
      close(last);
    };
    stopBtn.onclick = () => close(last);

    const show = (rolls) => {
      atkDice.innerHTML = '';
      defDice.innerHTML = '';
      const bestA = Math.max(...rolls.a);
      const worstD = Math.min(...rolls.d);
      atkDice.append(
        h('div', { class: 'dlg-sub' }, 'Atacante'),
        h('div', { style: 'display:flex;gap:6px;justify-content:center' }, ...rolls.a.map((v) => h('div', { class: `die atk ${v === bestA ? '' : 'lost'}`, html: dieFace(v) }))),
      );
      defDice.append(
        h('div', { class: 'dlg-sub' }, 'Defensor'),
        h('div', { style: 'display:flex;gap:6px;justify-content:center' }, ...rolls.d.map((v) => h('div', { class: `die def ${v === worstD ? 'lost' : ''}`, html: dieFace(v) }))),
      );
    };

    rollBtn.onclick = async () => {
      if (rolling || finished) return;
      rolling = true;
      rollBtn.disabled = true;
      try {
        const r = await onRoll();
        last = r;
        show(r.rolls);
        result.textContent = r.lostDef + r.lostAtk === 0 ? 'Sin bajas' : `−${r.lostDef} defensor · −${r.lostAtk} atacante`;
        troopLine.textContent = `${r.attackerTroops} tropas atacan · ${r.defenderTroops} defienden`;

        if (r.defenderTroops <= 0) {
          // conquista: cerrar y pedir tropas de ocupación
          result.textContent = '¡Territorio conquistado!';
          rollBtn.textContent = 'Ocupar territorio';
          rollBtn.disabled = false;
          rollBtn.onclick = () => {
            close(r);
            onDone?.(r);
          };
          stopBtn.style.display = 'none';
        } else if (r.attackerTroops <= 1) {
          result.textContent = 'Te queda una sola tropa: fin del ataque';
          rollBtn.textContent = 'Cerrar';
          rollBtn.disabled = false;
          rollBtn.onclick = () => close(r);
          stopBtn.style.display = 'none';
        } else {
          rollBtn.textContent = 'Volver a tirar';
          rollBtn.disabled = false;
        }
      } catch (err) {
        result.textContent = 'No se pudo resolver la tirada';
        rollBtn.textContent = 'Cerrar';
        rollBtn.disabled = false;
        rollBtn.onclick = () => close(last);
      } finally {
        rolling = false;
      }
    };
  });
}
