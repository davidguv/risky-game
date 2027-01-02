/* Risky — Risk clásico, isométrico y P2P, con las dinámicas de interfaz de Chesstopia.
   Sin servidor de juego: solo hay un broker de señalización público; el estado de la partida
   viaja por WebRTC y el anfitrión es la única fuente de verdad. */
import { Board } from './board-render.js';
import { planReinforce, planTurn, BOT_NAMES, BOT_LEVELS } from './bot.js';
import { Net, APP_VERSION, randomCode, randomId, wrap } from './net.js';
import { Hud, openBattle } from './hud.js';
import {
  PHASE,
  COLORS,
  AVATARS,
  MIN_PLAYERS,
  MAX_PLAYERS,
  newState,
  applyAction,
  dealInitialState,
  resolveBattle,
  ownedTerritories,
  continentsHeld,
  tradeValue,
} from './rules.js';
import { CONTINENTS, CONTINENT_TERRITORIES, neighbors, territoryName, TERRITORY_IDS } from './board.js';
import { FAVICON, icon } from './icons.js';
import { installTestApi, TEST_MODE } from './testapi.js';
import { sfx, initSound, setSound, isSoundOn, unlockAudio } from './sound.js';
import { saveGame, loadGame, listGames, lastRoom, markPresent, presenceStatus, isOnline, readPresence } from './save.js';
import { MAPS, MAP_IDS, MAP_NAMES, getMap, DEFAULT_MAP } from './maps.js';
import { generateThematicMap } from './mapgen-thematic.js';
import { generateThematicLand } from './mapgen-land.js';
import { activateMap, resetMap } from './board.js';
import { h, ico, toast, sheet, dialog, colorOf, dieFace, closeTop, hasOverlay } from './ui.js';

// Solo QA hasta validar el equilibrio de partidas completas con el mazo.
const conquestCards = TEST_MODE && new URLSearchParams(location.search).get('conquest-cards') === '1';

document.getElementById('favicon').href = FAVICON;
initSound();
// WebAudio necesita un gesto del usuario
window.addEventListener('pointerdown', () => unlockAudio(), { once: true });

// Cerrar cualquier ventana: ✕ fijo arriba a la derecha y Escape. Siempre hay salida.
(function installCloseButton() {
  document.getElementById('global-close')?.remove();
  const btn = document.createElement('button');
  btn.id = 'global-close';
  btn.setAttribute('aria-label', 'Cerrar ventana');
  btn.textContent = '×';
  btn.style.cssText =
    'position:fixed;top:calc(8px + env(safe-area-inset-top));right:10px;width:44px;height:44px;border-radius:50%;border:0;background:rgba(14,26,42,.85);color:#fff;font-size:20px;font-weight:800;display:none;place-items:center;z-index:9999;cursor:pointer;box-shadow:0 4px 12px #0005';
  btn.onclick = () => closeTop();
  document.body.appendChild(btn);
  const sync = () => {
    if (!btn.isConnected) return null;
    // la portada y la sala de espera tienen sus propios botones: el ✕ es solo para hojas/modales
    const overlay = [...document.querySelectorAll('#scene-root > .sheet-scrim, #scene-root > .scene')].some(
      (el) => !el.classList.contains('home-scene') && !el.querySelector('.code-big'),
    );
    btn.style.display = overlay ? 'grid' : 'none';
  };
  window.__riskyCloseObserver?.disconnect();
  window.__riskyCloseObserver = new MutationObserver(sync);
  window.__riskyCloseObserver.observe(document.getElementById('scene-root'), { childList: true });
  window.addEventListener('keydown', (e) => e.key === 'Escape' && closeTop());
  sync();
})();

// Cerrar cualquier ventana: ✕ fijo arriba a la derecha y Escape. Siempre hay salida.
function installCloseButton() {
  const btn = document.createElement('button');
  btn.id = 'global-close';
  btn.setAttribute('aria-label', 'Cerrar ventana');
  btn.textContent = '×';
  btn.style.cssText =
    'position:fixed;top:calc(8px + env(safe-area-inset-top));right:10px;width:44px;height:44px;border-radius:50%;border:0;background:rgba(14,26,42,.85);color:#fff;font-size:20px;font-weight:800;display:none;place-items:center;z-index:9999;cursor:pointer;box-shadow:0 4px 12px #0005';
  btn.onclick = () => closeTop();
  document.body.appendChild(btn);
  const sync = () => {
    if (!btn.isConnected) return null;
    // la portada y la sala de espera tienen sus propios botones: el ✕ es solo para hojas/modales
    const overlay = [...document.querySelectorAll('#scene-root > .sheet-scrim, #scene-root > .scene')].some(
      (el) => !el.classList.contains('home-scene') && !el.querySelector('.code-big'),
    );
    btn.style.display = overlay ? 'grid' : 'none';
  };
  window.__riskyCloseObserver?.disconnect();
  window.__riskyCloseObserver = new MutationObserver(sync);
  window.__riskyCloseObserver.observe(document.getElementById('scene-root'), { childList: true });
  window.addEventListener('keydown', (e) => e.key === 'Escape' && closeTop());
  sync();
}
installCloseButton();
// gancho de depuración: resuelve cuando PeerJS está disponible
window.PeerJsReady = import('./net.js').then((m) => m.loadPeerJS()).catch(() => null);

/* ---------------------------------------------------------------- preferencias locales */
const LS = {
  key: 'risky:prefs',
  read() {
    try {
      return JSON.parse(localStorage.getItem(this.key) || '{}');
    } catch {
      return {};
    }
  },
  write(patch) {
    localStorage.setItem(this.key, JSON.stringify({ ...this.read(), ...patch }));
  },
};
const PREFS = LS.read();
const UID = localStorage.getItem('risky:uid') || randomId(10);
localStorage.setItem('risky:uid', UID);

const dice = () => 1 + Math.floor(Math.random() * 6);
const terContinent = (id) => Object.keys(CONTINENT_TERRITORIES).find((c) => CONTINENT_TERRITORIES[c].includes(id)) ?? 'NA';

/* ---------------------------------------------------------------- app */
class App {
  constructor() {
    this.state = newState(null);
    this.state.id = 0;
    this.net = null;
    this.board = null;
    this.log = []; // acciones reproducidas (envueltas)
    this.seen = 0;
    this.mode = 'attack';
    this.selected = null;
    this.shownWinner = false;
    this.askNameDone = false;
    this.pendingSync = []; // acciones jugadas sin anfitrión, a enviar al reconectar
    this.hostSeenAt = Date.now(); // última señal de vida del anfitrión
    this.solo = null; // { bots:[{id,level}], timer }
    this.botTick = null;
  }

  /** Id del jugador humano: siempre el de este navegador, también en las partidas en solitario. */
  get myId() {
    return UID;
  }

  get me() {
    return this.state.players.find((p) => p.id === this.myId) ?? null;
  }
  get isHost() {
    return !!this.net?.isHost;
  }
  get myTurn() {
    if (this.spectating) return false;
    return this.state.players[this.state.turn]?.id === this.myId;
  }

  async boot() {
    this.hud = new Hud(document.getElementById('hud'), {
      onMenu: () => this.openMenu(),
      onChat: () => this.openChat(),
      onCards: () => this.openCards(),
      onPlayers: () => this.openPlayers(),
      onReinforce: () => this.autoReinforce(),
      onAttack: () => this.setMode('attack'),
      onMove: () => this.setMode('move'),
      onEnd: () => this.endTurn(),
      onFit: () => this.toggleOverview(),
    });
    this.hud.showLobby();

    const params = new URLSearchParams(location.search);
    const code = (params.get('s') || params.get('g') || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8);
    if (code) history.replaceState(null, '', location.pathname);

    this.board = await new Board(document.getElementById('map-root')).mount();
    // El tablero genera zonas (0..41); la lógica usa los 42 territorios del Risk en el orden del mapa.
    // Traducimos en los dos sentidos para que UI y reglas hablen el mismo idioma.
    this.territoryIds = TERRITORY_IDS;
    this.regionToTerritory = (r) => TERRITORY_IDS[r] ?? null;
    this.territoryToRegion = (id) => TERRITORY_IDS.indexOf(id);
    this.board.regionToTerritory = this.regionToTerritory;
    // el tablero dibuja por región: le pasamos su id de territorio
    const terraces = this.board.territories;
    terraces.forEach((t, r) => (t.id = TERRITORY_IDS[r]));
    this.board.onTerritoryTap = (id) => this.tapTerritory(id);
    this.board.onBackgroundTap = () => this.clearSelection();
    this.board.onOverviewChange = (overview) => this.hud.setOverview(overview);
    this.board.setState(this.state, this.myId);

    // Volver a una sala: si tengo esa partida guardada, la reanudo (con su estado)
    const savedRoom = code || lastRoom();
    const savedGame = savedRoom ? loadGame(savedRoom) : null;
    if (savedGame && (savedGame.log?.length ?? 0) > 0) {
      this.resumeGame(savedRoom);
    } else if (code) {
      this.joinRoom(code);
    } else {
      this.openHome();
    }

    // API de pruebas (solo con ?test / ?fast): jugar por intenciones y comprobar invariantes
    if (TEST_MODE) installTestApi(this);

    // El canal reabierto recibe el historial antes de enviar jugadas en cola.
    setInterval(() => {
      if (!this.solo && !this.isHost && !this.hostOnline()) void this.net?.reconnectToHost();
    }, 8000);

    // guardado periódico: la partida nunca se pierde por cerrar el navegador
    setInterval(() => {
      if (this.state?.room && !this.solo) this.persist();
    }, 8000);

    // presencia: late cada 12 s para que los demás sepan que sigo aquí
    setInterval(() => {
      const s = this.state;
      if (!s?.room || s.phase === PHASE.LOBBY) return;
      markPresent(s.room, this.myId, { name: this.me?.name });
      if (this.net) this.net.publishPresence?.(this.myId, this.me?.name);
      if (this.playersSheetOpen) this.renderPlayersSheet?.();
    }, 12000);
  }

  /* ------------------------------------------------------------ reproducción de acciones */
  /** Aplica todas las acciones nuevas desde this.seen y repinta. */
  flush({ replay = false } = {}) {
    let changed = false;
    while (this.seen < this.log.length) {
      const item = this.log[this.seen++];
      const action = item?.action ?? item;
      const err = applyAction(this.state, action);
      if (err && PHASE.LOBBY !== action.type) console.warn('acción rechazada', action.type, err.error);
      if (!replay && action.type === 'trade' && item?.from === this.myId) {
        if (err) toast(err.error, 'bad');
        else {
          this.selected = null;
          this.lastPlaced = null;
          this.mode = 'reinforce';
          this.hud.setMode(this.mode);
          toast(`+${tradeValue(this.state.tradeCount - 1)} tropas para repartir`, 'good');
        }
      }
      changed = true;
      if (action.type === 'start') this.onStarted();
    }
    if (changed) this.render();
  }

  /** Publica una acción como mía. El anfitrión la añade a su log; el invitado la manda al anfitrión. */
  act(action) {
    // espectador: solo puede hablar, no jugar
    if (this.spectating && !['chat', 'spectate', 'unspectate'].includes(action.type)) {
      toast('Estás mirando: no juegas esta partida', '', 1600);
      return;
    }
    if (action.type === 'reinforce') {
      sfx.reinforce();
      const arrivals = new Map();
      for (const id of action.territories ?? []) arrivals.set(id, (arrivals.get(id) ?? 0) + 1);
      for (const [id, count] of arrivals) this.board?.soldierArrives(id, this.myId, count);
    }
    if (action.type === 'endTurn') sfx.click();
    if (this.solo && !this.myTurn && action.type !== 'chat' && action.type !== 'start') {
      return toast('Espera tu turno', '', 1400);
    }
    markPresent(this.state.room, this.myId, { name: this.me?.name });
    if (this.solo) {
      // partida en solitario: el mismo log y el mismo reducer, sin red
      this.log.push(wrap(this.myId, action));
      this.flush();
      this.planBots();
      return;
    }
    // Sin anfitrión conectado el invitado NO se queda bloqueado: juega su copia en local y
    // guarda la acción como pendiente de reconciliar (ver flushPending al reconectar).
    if (!this.isHost && !this.hostOnline()) {
      const item = wrap(this.myId, action);
      item.offline = true;
      item.ts = Date.now();
      this.log.push(item);
      this.flush();
      this.pendingSync.push(item);
      this.persist();
      toast('Sin anfitrión: jugada guardada, se sincronizará al volver', '', 2200);
      return;
    }
    const ok = this.net.publish(wrap(this.myId, action));
    if (!ok) return;
  }

  onStarted() {
    this.clearLobby();
    this.clearHome();
    this.hud.showGame();
    this.shownWinner = false;
    this.lastRound = 1;
    this.planBots();
  }

  toggleOverview() {
    if (!this.board) return;
    const overview = this.board.fit();
    this.hud.setOverview(overview);
  }

  /* ------------------------------------------------------------ modo en solitario */
  startSolo(botCount = 2, level = 'normal', settings = {}) {
    // aplicar el mapa elegido antes de repartir
    if (settings.mapId) this.applyMap(settings.mapId, Math.floor(Math.random() * 9999));
    this.clearHome();
    this.clearLobby();
    this.clearHome();
    this.clearLobby();
    this.solo = { bots: [], level };
    this.state = newState('solo' + randomCode(3), { fog: !!settings.fog });
    this.state.id = 0;
    this.log = [];
    this.seen = 0;
    const me = this.playerPayload();
    const names = [...BOT_NAMES];
    const colors = COLORS.map((c) => c.id).filter((c) => c !== me.color);
    for (let i = 0; i < botCount; i++) {
      this.solo.bots.push({ id: 'bot' + i, name: names[i % names.length], level });
      this.state.players.push({ id: 'bot' + i, name: names[i % names.length], color: colors[i % colors.length], avatar: AVATARS[(i + 2) % AVATARS.length], hand: [] });
    }
    this.state.players.unshift({ id: UID, name: me.name, color: me.color, avatar: me.avatar, hand: [] });
    // el humano abre siempre la partida en solitario: nada de mirar jugar al bot antes de tocar
    const order = this.state.players.map((p) => p.id);
    this.act({ type: 'start', ...dealInitialState(this.state, Math.floor(Math.random() * 2 ** 31), order, { conquestCards }) });
    this.onStarted();
    this.hud.showGame();
    this.lastTurn = null;
    this.render();
    // el tutorial solo tiene sentido cuando es TU turno; si empieza el bot, espera
    if (this.state.players[this.state.turn]?.id === this.myId) this.maybeTutorial();
    // la vista puede venir de la portada: reencuadrar al empezar
    this.board?.refit();
    this.hud.setOverview(false);
    // Al arrancar en el móvil se enfoca mi territorio... salvo en los mapas temáticos, que se
    // generan para verse enteros: el zoom sobre una casilla los parte y parece que faltan trozos.
    const mine = this.state.players.find((p) => p.id === this.myId);
    if (mine && !this.board?.thematic) {
      const first = ownedTerritories(this.state, mine.id)[0];
      // El mapa del MUNDO no se acerca al arrancar: en un Risk lo primero que necesitas es ver
      // el reparto completo. Se enfoca el territorio solo si el jugador quiere, tocándolo.
      // Con el mapa cerca (vertical), centrar en mi territorio: si no, se ve una esquina al azar.
      // OJO: focusTerritory recalcula el zoom como fitZoom * factor, así que un factor 1.0
      // devolvía el zoom al encuadre completo y anulaba el arranque cómodo. Se pasa el factor
      // que corresponde al zoom actual para CONSERVARLO y solo centrar la vista.
      if (first) setTimeout(() => {
        this.board?.focusEmpire(this.myId);
        this.board?.updateTroopLabelScale();
      }, 320);
    }
    toast(`Partida en solitario contra ${botCount} ${botCount === 1 ? 'rival' : 'rivales'} (${BOT_LEVELS[level]})`, 'good', 3200);
  }

  botIds() {
    return new Set((this.solo?.bots ?? []).map((b) => b.id));
  }

  /** Si el turno es de un bot, juega su fase y pasa. Sin bloquear la UI más de un tick. */
  planBots() {
    if (!this.solo || this.state.phase === PHASE.LOBBY || this.state.phase === PHASE.DONE) return;
    if (this.botTick) return;
    const cur = this.state.players[this.state.turn];
    if (!cur || !this.botIds().has(cur.id)) return;
    this.botTick = setTimeout(() => {
      this.botTick = null;
      this.playBot(cur.id);
    }, 620);
  }

  playBot(botId) {
    if (!this.solo || this.state.phase === PHASE.DONE) return;
    const cur = this.state.players[this.state.turn];
    if (cur?.id !== botId) return;
    const level = this.solo.bots.find((b) => b.id === botId)?.level ?? 'normal';
    const push = (a) => this.log.push(wrap(botId, a));

    const bot = this.state.players.find((p) => p.id === botId);
    if (bot && bot.hand.length >= 3) {
      const cards = bot.hand.slice(0, 3).map((c) => c.id);
      if (cards.filter((c) => c === 'comodin').length <= 1) {
        push({ type: 'trade', cards, resumeDraft: true });
        this.flush();
      }
    }

    // Los planes se calculan sobre una copia y se aplican UNA sola vez a través del log.
    for (const a of planReinforce(this.state, botId, level)) push(a);
    this.flush();

    for (const a of planTurn(this.state, botId, level)) push(a);
    this.flush();

    let eliminated = null;
    for (const p of this.state.players) {
      if (p.id !== botId && ownedTerritories(this.state, p.id).length === 0) eliminated = p.id;
    }
    push({ type: 'endTurn', eliminated });
    this.flush();
    toast(`Turno de ${cur.name}`, '', 1100);
    this.planBots();
  }

  /* ------------------------------------------------------------ render */
  /** Guarda la partida en localStorage (como a-pachas: cada navegador su copia). */
  /** Guarda en el siguiente tick (evita escribir en mitad de un render). */
  persistSoon() {
    clearTimeout(this._persistTimer);
    this._persistTimer = setTimeout(() => this.persist(), 250);
  }

  roomHostId() {
    // El sorteo inicial cambia el orden y las eliminaciones pueden sacar al
    // anfitrión de players. El primer jugador del historial es quien creó la sala.
    return this.log.map((item) => item?.action ?? item)
      .find((action) => action?.type === 'join')?.player?.id ?? null;
  }

  persist() {
    const s = this.state;
    if (!s?.room || this.solo) return;
    // se guarda también en la sala de espera: así se puede retomar la partida otro día
    saveGame(s.room, {
      log: this.log,
      myId: this.myId,
      hostId: this.roomHostId(),
      spectating: !!this.spectating,
      meta: { players: s.players.length, round: s.round, phase: s.phase },
    });
  }

  render() {
    this.isSolo = !!this.solo;
    this.persist();
    this.board?.setState(this.state, this.myId);
    // en solitario no hay menú de red: el botón de jugadores sigue, pero sin estado de conexión
    if (this.solo) this.hud.setStatus?.(null);
    this.board && (this.board.selector = this.selected);
    this.board?.setTargets(this.legalTargets());
    this.board?.paintTerritories();
    this.hud.update(this.state, this.myId, this.hintText());
    this.board?.setCursor(this.selected);
    this.board?.setTargets(this.legalTargets());
    // aviso permanente si estoy jugando en local sin anfitrión
    this.hud.setOffline?.(!this.isHost && !this.solo && !this.hostOnline());
    this.updateP2PBadge();
    if (this.spectating) this.hud.setSpectator?.(true);
    if (this.lobbyEl) this.renderLobby();
    if (this.state.phase === PHASE.DONE && !this.shownWinner) {
      this.shownWinner = true;
      this.showWinner();
    }
    if (this.board) {
      const cur = this.state.players[this.state.turn];
      if (cur && cur.id !== this.lastTurn && this.state.phase !== PHASE.LOBBY) {
        this.lastTurn = cur.id;
        // aviso breve de turno, sin robar la vista: el mapa se queda donde está
        if (this.myTurn) {
          toast('Tu turno', 'good', 1600);
          sfx.turn();
          // asegurarse de que puedo tocar mis territorios y sus vecinos
          // centrar en una frontera propia: es donde voy a atacar o reforzar
          const mineIds = Object.keys(this.state.territories).filter((k) => this.state.territories[k].owner === this.myId);
          const front = mineIds.find((k) => neighbors(k).some((n) => this.state.territories[n].owner !== this.myId));
          const target = front ?? mineIds[0];
          if (target) this.board?.focusTerritory(target, 1.0);
        }
      }
    }
  }

  hintText() {
    const s = this.state;
    if (s.phase === PHASE.LOBBY) return 'Sala de guerra';
    if (s.phase === PHASE.DONE) return 'Mundo conquistado';
    if (!this.myTurn) return `Turno de ${s.players[s.turn]?.name ?? '—'} · ${s.round > 1 ? `ronda ${s.round}` : 'primera ronda'}`;
    if (this.mode === 'reinforce') {
      if (!s.pending) return 'Sin tropas pendientes: pasa a atacar';
      return `Toca tus territorios para colocar tropas · quedan ${s.pending}`;
    }
    if (this.mode === 'move') {
      if (!this.selected) return 'Toca un territorio tuyo con 2+ tropas';
      return `Mover desde ${territoryName(this.selected)}: toca un destino conectado`;
    }
    if (this.selected) return `${territoryName(this.selected)} · ${s.territories[this.selected].troops} tropas · toca un vecino enemigo`;
    if (s.pending > 0) return `${s.pending} tropas sin colocar (usa «Repartir» o toca un territorio)`;
    return 'Toca un territorio tuyo con 2+ tropas y luego un vecino enemigo';
  }

  setMode(mode) {
    this.mode = mode;
    this.selected = null;
    this.hud.setMode(mode);
    this.render();
  }

  /** Territorios sobre los que puedo actuar ahora mismo con lo seleccionado. */
  legalTargets() {
    const s = this.state;
    if (!this.selected || !this.myTurn) return [];
    if (this.mode === 'move') {
      return neighbors(this.selected).filter((n) => s.territories[n].owner === this.myId);
    }
    return neighbors(this.selected).filter((n) => s.territories[n].owner && s.territories[n].owner !== this.myId && s.territories[this.selected].troops > 1);
  }

  /** Objetivos legales de un territorio concreto (para UI y pruebas). */
  legalTargetsFor(id) {
    const s = this.state;
    if (!s.territories?.[id] || s.territories[id].owner !== this.myId) return [];
    return neighbors(id).filter((n) => s.territories[n].owner && s.territories[n].owner !== this.myId);
  }

  clearSelection() {
    this.selected = null;
    if (this.board) {
      this.board.selector = null;
      this.board.setCursor(null);
    }
    this.render();
  }

  /* ------------------------------------------------------------ portada */
  openHome() {
    this.clearHome();
    const prefs = LS.read();
    const nameInput = h('input', { class: 'input', maxlength: 16, autocomplete: 'nickname', placeholder: 'Tu general', value: prefs.name || '' });
    const codeInput = h('input', { class: 'input', maxlength: 8, placeholder: 'CÓDIGO', autocapitalize: 'characters', spellcheck: 'false', style: 'text-transform:uppercase;letter-spacing:.18em;text-align:center;font-weight:800' });
    let color = prefs.color || COLORS[0].id;
    let avatar = prefs.avatar || AVATARS[0];
    const swatches = h('div', { style: 'display:flex;gap:8px;justify-content:center;margin:6px 0 12px;flex-wrap:wrap' });
    const avatars = h('div', { style: 'display:flex;gap:6px;justify-content:center;margin:4px 0 2px;flex-wrap:wrap' });
    const paintColors = () => {
      swatches.innerHTML = '';
      for (const c of COLORS) {
        const b = h('button', { 'aria-label': c.name, style: `width:38px;height:26px;border-radius:6px;border:3px solid ${color === c.id ? '#fff' : 'transparent'};background:${c.fill};box-shadow:0 3px 0 ${c.dark};${color === c.id ? `outline:3px solid ${c.fill}` : ''}` });
        b.onclick = () => ((color = c.id), paintColors());
        swatches.append(b);
      }
    };
    const paintAvatars = () => {
      avatars.innerHTML = '';
      for (const a of AVATARS) {
        const b = h('button', { class: 'btn small', style: avatar === a ? 'background:#fffbea;box-shadow:0 2px 0 #f6e05e' : '' }, a);
        b.onclick = () => ((avatar = a), paintAvatars());
        avatars.append(b);
      }
    };
    paintColors();
    paintAvatars();
    const save = () => LS.write({ name: nameInput.value.trim() || 'General', color, avatar });

    const create = h('button', { class: 'btn primary big', style: 'width:100%', html: `${ico('globe')} Crear partida con amigos` });
    const solo = h('button', { class: 'btn good big', style: 'width:100%', html: `${ico('skull')} Jugar solo contra la máquina` });
    const join = h('button', { class: 'btn' }, 'Entrar');
    const watch = h('button', { class: 'btn ghost', style: 'width:100%;margin-top:8px' }, '👁 Solo mirar');
    solo.onclick = () => {
      save();
      this.openSoloSetup();
    };
    create.onclick = () => {
      save();
      this.hostRoom();
    };
    watch.onclick = () => {
      const c = codeInput.value.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (c.length < 4) return toast('Escribe el código de la sala', 'bad');
      save();
      this.joinRoom(c, { spectate: true });
    };
    join.onclick = () => {
      const c = codeInput.value.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (c.length < 4) return toast('Escribe el código de la sala', 'bad');
      save();
      this.joinRoom(c);
    };
    nameInput.addEventListener('keydown', (e) => e.key === 'Enter' && create.click());
    codeInput.addEventListener('keydown', (e) => e.key === 'Enter' && join.click());

    const logo = h('div', { style: 'width:78px;height:78px;margin:0 auto 4px;filter:drop-shadow(0 6px 0 rgba(0,0,0,.16))' });
    logo.innerHTML = icon('globe').replace('width="1em" height="1em"', 'width="78" height="78"');
    const card = h(
      'div',
      { class: 'card', style: 'text-align:center' },
      logo,
      h('h1', { style: 'font-size:36px;font-weight:800;margin:0;letter-spacing:-.02em' }, 'Risky'),
      h('p', { class: 'muted', style: 'margin:2px 0 16px;font-weight:700' }, 'Conquista el mundo con amigos. Sin servidores.'),
      h('div', { class: 'dlg-sub', style: 'text-align:left;margin:0 4px 4px' }, 'TU GENERAL'),
      nameInput,
      h('div', { class: 'dlg-sub', style: 'text-align:left;margin:12px 4px 0' }, 'COLOR'),
      swatches,
      avatars,
      h('div', { style: 'height:8px' }),
      solo,
      h('div', { style: 'height:8px' }),
      create,
      h('div', { class: 'muted small', style: 'display:flex;align-items:center;gap:10px;margin:14px 0' }, h('div', { style: 'flex:1;height:2px;background:#e2e8f0' }), 'o entra en una', h('div', { style: 'flex:1;height:2px;background:#e2e8f0' })),
      h('div', { style: 'display:flex;gap:8px' }, codeInput, join),
      watch,
      this.savedGamesBlock(),
      h('p', { class: 'muted small', style: 'margin-top:14px' }, 'La partida viaja cifrada (DTLS) entre los navegadores.'),
      h('p', { class: 'small muted', style: 'opacity:.55;margin:2px 0 0' }, `v${APP_VERSION}`),
    );
    const host = h('div', { class: 'scene home-scene' }, card);
    document.getElementById('scene-root').appendChild(host);
    this.homeEl = host;
    setTimeout(() => nameInput.focus(), 150);
  }

  /** Activa un mapa temático y regenera el tablero con sus territorios. */
  applyMap(mapId, seed = 1) {
    const def = getMap(mapId);
    if (!def.generated) {
      resetMap();
      this.board?.buildWorld(seed);
      this.render();
      return true;
    }
    const defFull = { ...def, namesFrom: MAP_NAMES[mapId] ?? [] };
    for (let attempt = 0; attempt < 20; attempt++) {
      const m = generateThematicLand(defFull, seed + attempt * 13);
      if (m.error) continue;
      // nombres del catálogo, repartidos por el mapa
      const nombres = defFull.namesFrom ?? [];
      m.territories.forEach((t, i) => {
        t.name = nombres[i] ?? `Sector ${i + 1}`;
        t.continentName = def.regions.find((r) => r.id === t.continent)?.name ?? '';
      });
      const pairs = [];
      m.territories.forEach((t, i) => {
        for (const j of m.adjacency[i]) pairs.push([t.id, m.territories[j].id]);
      });
      activateMap({
        id: mapId,
        regions: def.regions,
        territories: m.territories.map((t) => ({ id: t.id, name: t.name, continent: t.continent })),
        adjacency: pairs,
      });
      this.board?.buildThematicWorld(m, def);
      this.render();
      return true;
    }
    toast('No se pudo generar ese mapa', 'bad');
    return false;
  }

  /** Configuración de la partida en solitario: rivales y nivel. */
  openSoloSetup() {
    let bots = 2;
    let level = 'normal';
    let fog = false;
    let mapId = DEFAULT_MAP;
    const botRow = h('div', { style: 'display:flex;gap:8px;justify-content:center;margin:6px 0 14px' });
    const lvlRow = h('div', { style: 'display:flex;gap:8px;justify-content:center;margin:6px 0 14px' });
    const paint = () => {
      botRow.innerHTML = '';
      for (const n of [1, 2, 3, 4, 5]) {
        const b = h('button', { class: 'btn', style: bots === n ? 'background:#fffbea;box-shadow:0 3px 0 #f6e05e' : '' }, String(n));
        b.onclick = () => ((bots = n), paint());
        botRow.append(b);
      }
      lvlRow.innerHTML = '';
      for (const [k, label] of Object.entries(BOT_LEVELS)) {
        const b = h('button', { class: 'btn', style: level === k ? 'background:#e6fffa;box-shadow:0 3px 0 #38b2ac' : '' }, label);
        b.onclick = () => ((level = k), paint());
        lvlRow.append(b);
      }
    };
    paint();
    const mapRow = h('div', { style: 'display:flex;gap:6px;justify-content:center;margin:6px 0 4px;flex-wrap:wrap' });
    const paintMaps = () => {
      mapRow.innerHTML = '';
      for (const id of MAP_IDS) {
        const m = MAPS[id];
        const b = h('button', { class: 'btn' + (mapId === id ? '' : ' ghost'), style: mapId === id ? 'background:#e6fffa;box-shadow:0 3px 0 #38b2ac;font-size:14px' : 'font-size:14px' }, `${m.emoji} ${m.name}`);
        b.onclick = () => {
          mapId = id;
          paintMaps();
        };
        mapRow.append(b);
      }
    };
    paintMaps();
    const fogRow = h('div', { style: 'display:flex;gap:8px;justify-content:center;margin:6px 0 4px' });
    const paintFog = () => {
      fogRow.innerHTML = '';
      for (const [v, label] of [[false, 'Mapa abierto'], [true, 'Con niebla']]) {
        const b = h('button', { class: 'btn' + (fog === v ? '' : ' ghost'), style: fog === v ? 'background:#e6fffa;box-shadow:0 3px 0 #38b2ac' : '' }, label);
        b.onclick = () => {
          fog = v;
          paintFog();
        };
        fogRow.append(b);
      }
    };
    paintFog();
    const go = h('button', { class: 'btn primary big', style: 'width:100%' }, '¡A conquistar el mundo!');
    const sh = sheet('Partida en solitario', [
      h('p', { class: 'muted small' }, 'Rivales con IA que juegan con las mismas reglas y los mismos dados que tú. Sirve para practicar sin gente delante.'),
      h('div', { class: 'dlg-sub' }, 'RIVALES'),
      botRow,
      h('div', { class: 'dlg-sub' }, 'NIVEL'),
      lvlRow,
      h('div', { class: 'dlg-sub' }, 'MUNDO'),
      mapRow,
      h('div', { class: 'dlg-sub' }, 'VISIBILIDAD'),
      fogRow,
      h('div', { class: 'note' }, 'Nada sale de tu teléfono: no hay red ni sala. El mundo se reparte en tu propio navegador.'),
      h('div', { style: 'height:10px' }),
      go,
    ]);
    go.onclick = () => {
      sh.close();
      this.clearHome();
      this.startSolo(bots, level, { fog, mapId });
    };
  }

  /** Lista de partidas guardadas en este navegador: continuar donde lo dejaste. */
  savedGamesBlock() {
    const games = listGames();
    if (!games.length) return null;
    const rows = games.slice(0, 3).map((g) => {
      const when = new Date(g.updatedAt);
      const label = `${g.room.toUpperCase()} · ${g.players ?? '?'} generales · ronda ${g.round ?? 1}`;
      const b = h('button', { class: 'btn', style: 'width:100%;justify-content:space-between;margin-bottom:6px' },
        h('span', {}, label),
        h('span', { class: 'small muted' }, when.toLocaleDateString()),
      );
      b.onclick = () => this.resumeGame(g.room);
      return b;
    });
    return h('div', { style: 'margin-top:14px' },
      h('div', { class: 'dlg-sub', style: 'text-align:left;margin:0 4px 6px' }, 'CONTINUAR PARTIDA'),
      ...rows,
    );
  }

  /** Reabre una sala guardada: recupera el log y se reconecta como anfitrión o invitado. */
  async resumeGame(room) {
    const saved = loadGame(room);
    if (!saved) return toast('No encuentro esa partida en este navegador', 'bad');
    this.clearHome();
    this.solo = null;
    this.state = newState(room);
    this.log = saved.log ?? [];
    this.seen = 0;
    this.spectating = !!saved.spectating;
    for (const item of this.log) {
      const action = item?.action ?? item;
      if (action?.type === 'spectate' && action.spectator?.id === this.myId) this.spectating = true;
      if (action?.type === 'unspectate' && action.id === this.myId) this.spectating = false;
    }
    this.flush({ replay: true });
    // si yo era el anfitrión, reabro la sala; si no, me reconecto a ella
    const wasHost = (this.roomHostId() ?? saved.hostId) === this.myId;
    this.net = this.newNet();
    if (wasHost) {
      this.net.actions = this.log.slice();
      // Si el broker conserva el id (caída brusca), se reintenta antes de degradar a invitado.
      let opened = false;
      // Reintentos cortos e insistentes con el MISMO id (medido: el broker lo libera en ~2 s)
      const waits = [1200, 2000, 3000, 5000, 8000, 8000];
      for (let attempt = 0; attempt < waits.length && !opened; attempt++) {
        try {
          await this.net.host(room);
          opened = true;
        } catch (e) {
          if (e.code === 'taken') {
            await new Promise((r) => setTimeout(r, waits[attempt]));
            continue;
          }
          break;
        }
      }
      if (opened) {
        toast('Sala reabierta. Comparte el enlace cuando quieras.', 'good', 3000);
      } else {
        toast('Sin red: sigues jugando en local', '', 2600);
      }
    } else {
      try { await this.net.join(room); } catch (err) {
        if (err.code === 'room-protocol') toast(err.message, 'bad', 6500);
        else toast('Sin red: sigues jugando en local', '', 2600);
      }
    }
    this.hud.showGame();
    this.lastTurn = null;
    this.render();
    // el tutorial solo tiene sentido cuando es TU turno; si empieza el bot, espera
    if (this.state.players[this.state.turn]?.id === this.myId) this.maybeTutorial();
    // la vista puede venir de la portada: reencuadrar al empezar
    this.board?.refit();
    // Al arrancar en el móvil se enfoca mi territorio... salvo en los mapas temáticos, que se
    // generan para verse enteros: el zoom sobre una casilla los parte y parece que faltan trozos.
    const mine = this.state.players.find((p) => p.id === this.myId);
    if (mine && !this.board?.thematic) {
      const first = ownedTerritories(this.state, mine.id)[0];
      // El mapa del MUNDO no se acerca al arrancar: en un Risk lo primero que necesitas es ver
      // el reparto completo. Se enfoca el territorio solo si el jugador quiere, tocándolo.
      // Con el mapa cerca (vertical), centrar en mi territorio: si no, se ve una esquina al azar.
      if (first && !this.board?.thematic) setTimeout(() => this.board.focusTerritory(first, 1.0), 320);
    }
    markPresent(room, this.myId, { name: this.me?.name });
    if (this.state.phase === PHASE.LOBBY) this.openLobby();
  }

  clearHome() {
    this.homeEl?.remove();
    this.homeEl = null;
  }

  clearLobby() {
    this.lobbyEl?.remove();
    this.lobbyEl = null;
  }

  /* ------------------------------------------------------------ red */
  newNet() {
    const net = new Net({
      onOpen: () => {
        if (this.lobbyEl) this.renderLobby();
      },
      onClose: () => {
        this.hostSeenAt = 0; // ausente de inmediato
        if (this.lobbyEl) this.renderLobby();
        if (!this.isHost && !this.homeEl && !this.net?.incompatible) toast('Anfitrión desconectado: sigues jugando en local', '', 4200);
        this.render();
      },
      onSync: (actions) => {
        this.hostSeenAt = Date.now();
        this.persistSoon();
        // estado completo al entrar: se reemplaza el log local y se reproduce
        this.log = actions.slice();
        this.seen = 0;
        this.state = newState(this.state.room);
        this.flush({ replay: true });
        this.flushPendingSync();
        if (this.state.phase === PHASE.LOBBY) this.openLobby();
        else if (!this.hud.tray.parentElement.isConnected) this.hud.showGame();
        // El invitado se une en cuanto recibe el estado: el nombre se puede cambiar luego.
        if (this.spectating) {
          if (!this.state.spectators.some((p) => p.id === this.myId)) {
            this.act({ type: 'spectate', spectator: { id: this.myId, name: this.playerPayload().name } });
          }
        } else if (!this.state.players.some((p) => p.id === this.myId) && this.state.phase === PHASE.LOBBY) {
          this.act({ type: 'join', player: this.playerPayload() });
          setTimeout(() => {
            if (!this.state.players.some((p) => p.id === this.myId)) this.act({ type: 'join', player: this.playerPayload() });
          }, 1200);
        }
      },
      onAction: (item) => {
        this.hostSeenAt = Date.now();
        // toda acción (propia, del anfitrión o rebotada) entra por el log y se aplica en el mismo orden
        this.log.push(item);
        this.flush();
        if (item?.action?.type === 'join' && this.state.phase === PHASE.LOBBY) this.renderLobby();
      },
      onStatus: (s) => this.setConnBadge(s),
      onIncompatible: (message) => toast(message, 'bad', 6500),
      onPresence: (pid, name) => {
        this.hostSeenAt = Date.now();
        if (this.state.room && pid) markPresent(this.state.room, pid, { name });
        if (this.playersSheetOpen) this.renderPlayersSheet?.();
      },
    });
    return net;
  }

  /** ¿Hay anfitrión disponible ahora mismo? (conexión abierta y latido reciente) */
  hostOnline() {
    if (this.isHost) return true;
    const conn = this.net?.hostConn;
    if (!conn?.open || !this.net.synced) return false;
    return Date.now() - this.hostSeenAt < 15000;
  }

  /** Actualiza el indicador de red: conectado sí/no, participantes en línea y ruta. */
  async updateP2PBadge() {
    if (this.solo) {
      this.hud.setNetwork?.({ solo: true, online: 1, total: 1, label: 'Partida local' });
      return;
    }
    const net = this.net;
    if (!net) {
      this.hud.setNetwork?.({ online: 0, total: this.state.players.length, label: 'Sin sala' });
      return;
    }
    const presence = presenceStatus(this.state.room, this.state.players, this.myId);
    const onlinePlayers = presence.filter((p) => p.online).length;
    const peers = net.peersOnline?.() ?? 0;
    const online = this.isHost ? 1 + peers : this.hostOnline() ? 2 : 1;
    let route = this.route;
    if (!route) {
      route = await net.detectRoute?.();
      this.route = route;
    }
    const routeLabel = route === 'relay' ? 'Vía relé' : route === 'wan' ? 'IP pública' : route === 'lan' ? 'Red local' : null;
    this.hud.setNetwork?.({
      online,
      total: this.state.players.length,
      onlinePlayers,
      route,
      routeLabel,
      label: this.isHost ? 'Anfitrión' : this.hostOnline() ? 'Conectado' : 'Sin anfitrión',
    });
  }

  /** Reenvía al anfitrión las acciones jugadas mientras no estaba. */
  flushPendingSync() {
    if (!this.pendingSync.length || !this.net) return;
    let n = 0;
    while (this.pendingSync.length) {
      const { from, action } = this.pendingSync[0];
      try {
        if (!this.net.publish({ from, action })) break;
      } catch {
        break;
      }
      this.pendingSync.shift();
      n++;
    }
    if (n) toast(`${n} ${n === 1 ? 'jugada enviada' : 'jugadas enviadas'} al anfitrión`, '', 2600);
  }

  setConnBadge(status) {
    this.connStatus = status;
    this.hud.setStatus?.(status);
    if (this.lobbyEl) this.renderLobby();
  }

  async hostRoom() {
    this.clearHome();
    this.state.room = randomCode(5);
    this.state.players = [];
    this.log = [];
    this.seen = 0;
    this.net = this.newNet();
    const loading = dialog([h('div', { class: 'dlg-head' }, h('div', { class: 'dlg-title' }, 'Abriendo la sala…')), h('p', { class: 'muted' }, 'Contactando con el servidor de emparejamiento.')]);
    try {
      await this.net.host(this.state.room);
      loading.close();
      this.act({ type: 'join', player: this.playerPayload() });
      this.openLobby();
    } catch (err) {
      loading.close();
      if (err.code === 'taken') {
        this.state.room = randomCode(6);
        return this.hostRoom();
      }
      toast(err.message || 'No se pudo crear la sala', 'bad', 5200);
      this.openHome();
    }
  }

  async joinRoom(code, { spectate = false } = {}) {
    this.clearHome();
    this.state.room = code;
    // guarda en cuanto se conoce la sala, sin esperar a que haya estado que pintar
    this.persistSoon();
    this.state.players = [];
    this.log = [];
    this.seen = 0;
    this.spectating = !!spectate;
    this.net = this.newNet();
    const loading = dialog([
      h('div', { class: 'dlg-head' }, h('div', { class: 'dlg-title' }, spectate ? 'Entrando a mirar…' : 'Entrando…')),
      h('p', { class: 'muted' }, `Sala ${code.toUpperCase()}. Si tu rival aún está abriendo la sala, dale unos segundos.`),
    ]);
    try {
      await this.net.join(code);
      loading.close();
      if (this.state.phase === PHASE.LOBBY) this.openLobby();
      if (!this.spectating && !LS.read().name) setTimeout(() => this.askName(), 400);
    } catch (err) {
      loading.close();
      this.net.destroy();
      this.net = null;
      clearTimeout(this._persistTimer);
      this.state = newState(null);
      this.spectating = false;
      toast(err.message || 'No se pudo entrar en la sala', 'bad', 5200);
      this.openHome();
    }
  }

  /** El invitado que entra por enlace sin nombre elegido lo pregunta en la propia sala. */
  askName() {
    const saved = LS.read().name;
    if (this.state.phase !== PHASE.LOBBY || this.spectating) return;
    // primero, entrar; el nombre es cosmético y se puede cambiar después
    if (!this.me) this.act({ type: 'join', player: this.playerPayload() });
    if (saved) return;
    const input = h('input', { class: 'input', maxlength: 16, placeholder: 'Tu nombre de general' });
    const ok = h('button', { class: 'btn primary big', style: 'width:100%;margin-top:10px' }, 'Entrar en la mesa');
    const sh = sheet('¿Cómo te llamas?', [input, ok], { onClose: () => this.act({ type: 'join', player: this.playerPayload() }) });
    const send = () => {
      LS.write({ name: input.value.trim() || 'General' });
      this.act({ type: 'join', player: this.playerPayload() });
      sh.close();
    };
    ok.onclick = send;
    input.addEventListener('keydown', (e) => e.key === 'Enter' && send());
    setTimeout(() => input.focus(), 200);
  }

  playerPayload() {
    const p = LS.read();
    return { id: UID, name: p.name || 'General', color: p.color || COLORS[0].id, avatar: p.avatar || AVATARS[0] };
  }

  /* ------------------------------------------------------------ sala de espera */
  openLobby() {
    this.hud.showLobby();
    // se guarda al entrar en la sala, aunque aún no haya empezado
    this.persistSoon();
    this.lobbyEl?.remove();
    const code = h('div', { class: 'code-big' }, this.state.room.toUpperCase());
    const link = h('input', { class: 'input', readonly: true, value: this.shareUrl() });
    const copy = h('button', { class: 'btn', style: 'flex:none' }, 'Copiar');
    copy.onclick = () => this.copyLink(copy);
    this.lobbyPlayers = h('div', { class: 'players-list' });
    this.lobbyStart = h('button', { class: 'btn primary big', style: 'width:100%', disabled: true }, 'Comenzar conquista');
    this.lobbyStart.onclick = () => this.startGame();
    const leave = h('button', { class: 'btn ghost', style: 'width:100%;margin-top:8px' }, 'Salir');
    leave.onclick = () => location.reload();
    this.lobbyNote = h('p', { class: 'note', style: 'margin-top:10px' });
    const card = h(
      'div',
      { class: 'card', style: 'max-width:460px' },
      h('div', { class: 'dlg-head' }, h('div', { class: 'bust', style: 'background:#2f6f8f' }, '⚑'), h('div', {}, h('div', { class: 'dlg-title' }, 'Sala de guerra'), h('div', { class: 'dlg-sub' }, 'Comparte el enlace con tus rivales'))),
      code,
      h('div', { class: 'link-row' }, link, copy),
      this.lobbyPlayers,
      this.lobbyStart,
      leave,
      this.lobbyNote,
    );
    const host = h('div', { class: 'scene' }, card);
    document.getElementById('scene-root').appendChild(host);
    this.lobbyEl = host;
    this.renderLobby();
    // el invitado entró por enlace: pide nombre una sola vez y avisa al anfitrión
    // sin hoja bloqueante: si no hay nombre guardado, se entra como «General»
    if (!this.me && !this.askNameDone) {
      this.askNameDone = true;
      if (!LS.read().name) LS.write({ name: 'General' });
      setTimeout(() => {
        if (!this.me) this.act({ type: 'join', player: this.playerPayload() });
      }, 400);
    }
  }

  shareUrl() {
    return `${location.origin}${location.pathname}?s=${this.state.room}`;
  }

  copyLink(btn) {
    const url = this.shareUrl();
    const done = () => {
      btn.textContent = '¡Copiado!';
      setTimeout(() => (btn.textContent = 'Copiar'), 1400);
      toast('Enlace copiado. Pásaselo a quien quieras.', 'good');
    };
    const fallback = () => {
      const i = document.createElement('textarea');
      i.value = url;
      i.style.position = 'fixed';
      i.style.opacity = '0';
      document.body.appendChild(i);
      i.select();
      try {
        document.execCommand('copy');
      } catch {
        /* nada */
      }
      i.remove();
      done();
    };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(url).then(done).catch(fallback);
    else fallback();
  }

  renderLobby() {
    if (!this.lobbyPlayers || !this.lobbyEl?.isConnected) return;
    this.lobbyPlayers.innerHTML = '';
    const s = this.state;
    for (const p of s.players) {
      const c = colorOf(COLORS, p.color);
      const isMe = p.id === this.myId;
      this.lobbyPlayers.append(
        h(
          'div',
          { class: 'pline' + (isMe ? ' me' : '') },
          h('span', { class: 'dot', style: `background:${c.fill}` }),
          h('span', { class: 'nm' }, `${p.avatar ?? ''} ${p.name}`),
          h('span', { class: 'tag' }, isMe ? 'Tú' : s.players[0]?.id === p.id ? 'Anfitrión' : ''),
        ),
      );
    }
    if (s.players.length < MIN_PLAYERS) this.lobbyPlayers.append(h('p', { class: 'muted small center' }, 'Falta al menos un rival más.'));
    const canStart = this.isHost && s.players.length >= MIN_PLAYERS && s.players.length <= MAX_PLAYERS;
    this.lobbyStart.disabled = !canStart;
    this.lobbyStart.textContent = this.isHost ? (s.players.length < MIN_PLAYERS ? 'Esperando rivales…' : 'Comenzar conquista') : 'Esperando al anfitrión…';
    this.lobbyNote.textContent = this.isHost
      ? 'Tú repartes el mundo y resuelves los dados. Pasa el enlace a quien quieras: hasta 6 generales.'
      : 'El reparto y los dados los resuelve el anfitrión. Si se cae su pestaña, la mesa se para.';
  }

  startGame() {
    if (!this.isHost) return toast('Solo el anfitrión puede empezar');
    if (this.state.players.length < MIN_PLAYERS) return toast('Falta un rival');
    this.act({ type: 'start', ...dealInitialState(this.state, Math.floor(Math.random() * 2 ** 31), null, { conquestCards }) });
    toast('¡A conquistar el mundo!', 'good');
  }

  /** Tutorial de 3 pasos, solo la primera vez (se recuerda en localStorage). */
  maybeTutorial() {
    try {
      if (localStorage.getItem('risky:tutorial') === 'done') return;
    } catch {
      return;
    }
    this.tutorialStep = 0;
    this.showTutorialStep();
  }

  showTutorialStep() {
    const steps = [
      ['Reparte tus tropas', 'Pulsa «Repartir» y se colocarán en tus fronteras. Cada turno recibes más.'],
      ['Ataca a un vecino', 'Toca uno de tus territorios con 2+ tropas y luego un vecino enemigo. El asalto se resuelve solo.'],
      ['Termina el turno', 'Cuando acabes, pulsa «Terminar». Los demás generales jugarán su turno.'],
    ];
    if (this.tutorialStep >= steps.length) {
      try {
        localStorage.setItem('risky:tutorial', 'done');
      } catch {
        /* nada */
      }
      this.tutorialEl?.remove();
      this.tutorialEl = null;
      return;
    }
    const [title, text] = steps[this.tutorialStep];
    this.tutorialEl?.remove();
    const next = h('button', { class: 'btn primary small' }, this.tutorialStep === steps.length - 1 ? '¡Entendido!' : 'Siguiente');
    next.onclick = () => {
      this.tutorialStep += 1;
      this.showTutorialStep();
    };
    this.tutorialEl = h(
      'div',
      { class: 'tutorial' },
      h('div', { class: 'tut-step' }, `Paso ${this.tutorialStep + 1} de ${steps.length}`),
      h('div', { class: 'tut-title' }, title),
      h('div', { class: 'tut-text' }, text),
      next,
    );
    document.getElementById('hud').appendChild(this.tutorialEl);
    // se va solo: un aviso que hay que cerrar a mano acaba tapando el juego
    clearTimeout(this._tutTimer);
    this._tutTimer = setTimeout(() => this.dismissTutorial(), 9000);
  }

  /** Cierra el tutorial y lo recuerda para no volver a mostrarlo. */
  dismissTutorial() {
    try {
      localStorage.setItem('risky:tutorial', 'done');
    } catch {
      /* nada */
    }
    clearTimeout(this._tutTimer);
    this.tutorialEl?.remove();
    this.tutorialEl = null;
  }

  /** Reparte los refuerzos pendientes entre las fronteras con menos tropas, de uno en uno. */
  autoReinforce() {
    const s = this.state;
    if (s.pending <= 0) {
      toast('No quedan refuerzos', '', 1500);
      return;
    }
    const mine = Object.keys(s.territories).filter((id) => s.territories[id].owner === this.myId);
    if (!mine.length) return;
    const front = mine.filter((id) => neighbors(id).some((n) => s.territories[n].owner !== this.myId));
    const pool = front.length ? front : mine;
    // reparte por rondas entre las 3 fronteras peor defendidas: se forman ejércitos de verdad
    const order = pool.sort((a, b) => s.territories[a].troops - s.territories[b].troops).slice(0, 3);
    // El invitado recibe el estado por eco P2P, no dentro de act(). Una única
    // acción coloca todo el saldo, sin depender de una mutación síncrona.
    const territories = Array.from({ length: s.pending }, (_, i) => order[i % order.length]);
    this.act({ type: 'reinforce', territories, armies: 1 });
    this.mode = 'attack';
    this.hud.setMode(this.mode);
    this.selected = null;
    this.render();
  }

  /* ------------------------------------------------------------ interacción con el mapa */
  tapTerritory(id) {
    const s = this.state;
    if (!s.territories?.[id]) return;
    // asegurar que lo tocado está en pantalla (evita toques "al vacío")
    this.board?.ensureVisible?.(id);
    if (hasOverlay()) {
      closeTop();
      return;
    }
    if (s.phase === PHASE.LOBBY) return;
    if (s.phase === PHASE.DONE) return this.inspect(id);
    const t = s.territories[id];
    if (!this.myTurn) return this.inspect(id);
    const me = this.myId;

    // 1) Con tropas pendientes, el primer toque en un territorio propio reparte; si se toca
    //    OTRA VEZ el mismo territorio, se selecciona para atacar (nadie se queda bloqueado).
    if (s.pending > 0 && t.owner === me && this.mode !== 'move') {
      if (this.lastPlaced !== id) {
        this.lastPlaced = id;
        this.act({ type: 'reinforce', territories: [id], armies: 1 });
        return;
      }
      this.lastPlaced = null;
      // sigue abajo: seleccionar
    } else {
      this.lastPlaced = null;
    }
    if (this.mode === 'move') {
      if (!this.selected) {
        if (t.owner === me && t.troops > 1) {
          this.selected = id;
          this.render();
        } else this.inspect(id);
        return;
      }
      if (id === this.selected) return this.clearSelection();
      if (t.owner === me) {
        const n = s.territories[this.selected].troops - 1;
        this.act({ type: 'fortify', from: this.selected, to: id, troops: n });
        this.selected = null;
        this.mode = 'attack';
        this.hud.setMode('attack');
        this.render();
      } else toast('Solo puedes mover entre territorios tuyos', 'bad', 1600);
      return;
    }
    if (this.selected) {
      if (id === this.selected) return this.clearSelection();
      if (t.owner !== me && neighbors(this.selected).includes(id)) return this.openAttack(this.selected, id);
      if (t.owner !== me) return toast(`${territoryName(id)} no es vecino de ${territoryName(this.selected)}`, 'bad', 1800);
      if (t.owner === me && t.troops > 1) {
        this.selected = id;
        this.render();
      } else this.inspect(id);
      return;
    }
    if (t.owner === me) {
      if (t.troops < 2) {
        // explicar siempre el motivo: con 1 tropa no hay ni ataque ni maniobra
        this.inspect(id);
        return toast('Con 1 tropa no puedes atacar ni mover: refuerza este territorio', '', 2200);
      }
      this.selected = id;
      this.mode = 'attack';
      this.hud.setMode('attack');
      sfx.select();
      this.render();
      return;
    }
    this.inspect(id);
  }

  inspect(id) {
    const s = this.state;
    const t = s.territories?.[id];
    if (!t) return;
    const cont = CONTINENTS[terContinent(id)];
    const owner = s.players.find((p) => p.id === t.owner);
    const c = owner ? colorOf(COLORS, owner.color) : null;
    const sh = sheet(territoryName(id), [
      h('div', { class: 'kv' }, h('span', {}, 'Continente'), h('span', {}, `${cont.name} · +${cont.bonus}`)),
      h('div', { class: 'kv' }, h('span', {}, 'Dueño'), h('b', { style: c ? `color:${c.dark}` : '' }, owner ? owner.name : 'Nadie')),
      h('div', { class: 'kv' }, h('span', {}, 'Tropas'), h('b', {}, String(t.troops))),
      h('div', { class: 'kv' }, h('span', {}, 'Fronteras'), h('span', { class: 'small', style: 'max-width:60%;text-align:right' }, neighbors(id).map(territoryName).join(', '))),
      h('div', { style: 'height:10px' }),
      h('button', { class: 'btn primary', style: 'width:100%', onclick: () => sh.close() }, 'Cerrar'),
    ]);
  }

  /**
   * Ataque sin dados: se resuelve una ronda, se representa en el mapa con las tropas moviéndose
   * y se pregunta si seguir. En móvil todo ocurre sobre el tablero, sin ventanas de dados.
   */
  /**
   * Asalto continuo: se lanzan rondas seguidas con animación corta hasta conquistar, quedarse
   * sin tropas o pulsar «Retirarse». Nada de preguntar en cada ronda: el juego no se detiene.
   */
  openAttack(from, to) {
    // cerrojo estricto: ni dos asaltos a la vez ni uno sobre otro ya terminado
    if (this.attacking) return;
    if (this.state.territories[to]?.owner === this.myId) {
      this.selected = null;
      this.render();
      return;
    }
    this.attacking = true;
    this.retreat = false;
    let curFrom = this.state.territories[from].troops;
    let curTo = this.state.territories[to].troops;
    let rounds = 0;
    let lostAtk = 0;
    let lostDef = 0;
    let conquered = false;

    // barra de asalto persistente durante todo el combate
    this.hud.showChoice(`Asalto a ${territoryName(to)}`, [
      { label: 'Retirarse', kind: 'ghost', value: 'stop', stay: true },
    ]).then((v) => {
      if (v === 'stop') this.retreat = true;
    });

    const deadline = Date.now() + 9000; // ningún asalto debe durar más de 9 s
    const tick = async () => {
      while (!this.retreat && Date.now() < deadline) {
        if (this.state.phase === PHASE.DONE) break;
        const mine = this.state.territories[from];
        const theirs = this.state.territories[to];
        // condiciones de parada reales, leídas del estado en cada vuelta
        if (!mine || mine.owner !== this.myId) break;      // perdí el origen
        if (!theirs || theirs.owner === this.myId) break;   // ya conquisté
        if (mine.troops < 2 || theirs.troops < 1) break;    // sin tropas para seguir
        if (!neighbors(from).includes(to)) break;           // ya no son vecinos

        const r = resolveBattle(mine.troops, theirs.troops, () => 1 + Math.floor(Math.random() * 6));
        lostAtk += r.lostAtk;
        lostDef += r.lostDef;
        rounds += 1;
        this.hud.setHint(`${territoryName(from)} ${mine.troops} ⚔ ${territoryName(to)} ${theirs.troops}`);
        // animación corta: es una ronda de un asalto, no un combate suelto
        await this.board.animateClash(from, to, {
          lostAtk: r.lostAtk,
          lostDef: r.lostDef,
          conquer: r.lostDef >= theirs.troops,
        }, { quick: true });

        this.act({ type: 'attack', from, to, dice: [r.lostDef, r.lostAtk] });
        this.render();

        // ¿conquistado? se comprueba contra el estado, y se CORTA de inmediato:
        // marcar `conquered` y salir evita que la siguiente vuelta vuelva a tirar dados.
        if (this.state.territories[to]?.owner === this.myId) {
          conquered = true;
          this.retreat = true; // cualquier otra vuelta pendiente también para
          sfx.conquer();
          this.board.celebrateConquest(to, this.myId);
          break;
        }
        sfx.clash();
        if (!window.__riskyFast) await new Promise((res) => setTimeout(res, 40));
      }

      this.hud.clearChoice();
      this.hud.setHint('');
      if (conquered || this.state.territories[to]?.owner === this.myId) {
        this.selected = null;
        this.render();
        // sólo ofrecer ocupar si de verdad puedo mover tropas
        if ((this.state.territories[from]?.troops ?? 0) > 1) this.chooseSpoils(from, to);
      } else {
        toast(`${rounds} asaltos · −${lostDef} rivales · −${lostAtk} tuyas`, 'good', 2600);
      }
      this.selected = null;
      this.attacking = false;
      this.render();
    };

    tick().catch((err) => {
      console.error(err);
      this.hud.clearChoice();
      this.attacking = false;
      this.render();
    });
  }

  /** Pregunta en el propio HUD si seguir atacando (sin modales). */
  askContinue(from, to, atk, def) {
    return new Promise((resolve) => {
      if (atk < 2) return resolve(false);
      this.hud.setHint(`${territoryName(from)} ${atk} ⚔ ${territoryName(to)} ${def}`);
      this.hud.showChoice(
        `¿Seguir atacando?
${territoryName(from)}: ${atk} · ${territoryName(to)}: ${def}`,
        [
          { label: 'Seguir', kind: 'primary', value: true },
          { label: 'Parar', kind: 'ghost', value: false },
        ],
      ).then((v) => {
        this.hud.clearChoice();
        resolve(v === true);
      });
    });
  }

  chooseSpoils(from, to) {
    const max = this.state.territories[from].troops - 1;
    if (max < 1) return;
    const input = h('input', { type: 'range', min: 1, max, value: String(max), style: 'width:100%' });
    const label = h('div', { class: 'dlg-title center' }, `${max} ${max === 1 ? 'tropa' : 'tropas'}`);
    input.oninput = () => (label.textContent = `${input.value} ${input.value === '1' ? 'tropa' : 'tropas'}`);
    const ok = h('button', { class: 'btn primary big', style: 'width:100%' }, 'Ocupar territorio');
    const sh = sheet(`${territoryName(to)} es tuyo`, [
      h('p', { class: 'muted small' }, `Desde ${territoryName(from)} (${this.state.territories[from].troops} tropas). Deja al menos una en la retaguardia.`),
      label,
      input,
      h('div', { style: 'height:10px' }),
      ok,
    ]);
    ok.onclick = () => {
      this.act({ type: 'conquer', from, to, move: Number(input.value) });
      sh.close();
    };
  }

  /* ------------------------------------------------------------ turno */
  endTurn() {
    const s = this.state;
    if (!this.myTurn) return;
    if (s.pending > 0) return toast(`Te quedan ${s.pending} tropas por colocar`, 'bad');
    let eliminated = null;
    for (const p of s.players) if (p.id !== this.myId && ownedTerritories(s, p.id).length === 0) eliminated = p.id;
    this.selected = null;
    this.mode = 'attack';
    this.act({ type: 'endTurn', eliminated });
    if (this.solo) this.planBots();
    if (eliminated) {
      const p = s.players.find((x) => x.id === eliminated);
      toast(`${p?.name ?? 'Un rival'} ha caído`, 'good', 3200);
    }
  }

  /* ------------------------------------------------------------ hojas */
  openMenu() {
    const s = this.state;
    const rows = [
      ['globe', 'Ver todo el mapa / mi imperio', () => (this.toggleOverview(), sh.close())],
      ['flag', 'Jugadores', () => (sh.close(), this.openPlayers())],
      ['cards', 'Mis cartas', () => (sh.close(), this.openCards())],
      ['chat', 'Diálogo', () => (sh.close(), this.openChat())],
      ['gearDark', 'Cómo se juega', () => (sh.close(), this.openHelp())],
      [isSoundOn() ? 'skull' : 'globe', isSoundOn() ? 'Silenciar sonidos' : 'Activar sonidos', () => {
        setSound(!isSoundOn());
        sfx.click();
        sh.close();
        toast(isSoundOn() ? 'Sonido activado' : 'Sonido silenciado', '', 1400);
      }],
    ];
    const sh = sheet('Menú', [
      h('div', { class: 'players-list' }, ...rows.map(([ic, label, fn]) => {
        const b = h('button', { class: 'btn', style: 'justify-content:flex-start;width:100%' }, h('span', { style: 'width:24px;display:grid', html: ico(ic) }), label);
        b.onclick = fn;
        return b;
      })),
      h('div', { class: 'note', style: 'margin-top:10px' }, `Sala ${s.room?.toUpperCase() ?? '—'} · ${s.players.length} generales · ronda ${s.round}`),
      h('button', { class: 'btn bad', style: 'width:100%;margin-top:10px', onclick: () => confirm('¿Abandonar la partida?') && location.reload() }, 'Abandonar'),
    ]);
  }

  openPlayers() {
    const s = this.state;
    this.playersSheetOpen = true;
    const build = () => {
      const list = h('div', { class: 'players-list' });
      const presence = presenceStatus(s.room, s.players, this.myId);
      for (const p of s.players) {
        const c = colorOf(COLORS, p.color);
        const ter = ownedTerritories(s, p.id).length;
        const held = continentsHeld(s, p.id);
        const pr = presence.find((x) => x.id === p.id);
        const online = pr?.online;
        list.append(
          h(
            'div',
            { class: 'pline' + (s.players[s.turn]?.id === p.id ? ' turn' : '') + (p.id === this.myId ? ' me' : '') },
            h('span', { class: 'dot', style: `background:${c.fill}` }),
            h(
              'div',
              { style: 'flex:1' },
              h('div', { class: 'nm' }, `${p.avatar ?? ''} ${p.name}`, h('span', { class: 'presence ' + (online ? 'on' : 'off'), title: online ? 'En línea' : 'Desconectado' }, online ? '●' : '○')),
              h('div', { class: 'bonus-row small muted' }, h('span', {}, `${ter} territorios · ${p.hand.length} cartas`), ...held.map((x) => h('span', { class: 'chip held' }, CONTINENTS[x].name))),
            ),
          ),
        );
      }
      return list;
    };
    this.renderPlayersSheet = () => {
      if (!this.playersSheetOpen) return;
      const box = document.getElementById('players-live');
      if (box) box.replaceChildren(build());
    };
    const body = h('div', { id: 'players-live' }, build());
    const sh = sheet('Jugadores', [
      h('p', { class: 'muted small' }, 'El punto verde indica quién está conectado ahora mismo. El anillo dorado marca de quién es el turno.'),
      body,
      h('button', { class: 'btn primary', style: 'width:100%', onclick: () => sh.close() }, 'Cerrar'),
    ], { onClose: () => (this.playersSheetOpen = false) });
  }

  openCards() {
    const s = this.state;
    const me = this.me;
    if (!me) return;
    const selected = new Set();
    const hand = h('div', { class: 'hand' });
    const info = h('p', { class: 'muted small center' }, `Próximo cambio: +${tradeValue(s.tradeCount)} tropas`);
    const tradeBtn = h('button', { class: 'btn primary big', style: 'width:100%;margin-top:8px' }, 'Elige 3 cartas');
    const paint = () => {
      hand.innerHTML = '';
      if (!me.hand.length) hand.append(h('p', { class: 'muted small center' }, s.cards ? 'Aún no tienes cartas. Conquista territorios para ganarlas.' : 'No te quedan cartas en esta partida.'));
      for (const card of me.hand) {
        const wild = card.id === 'comodin';
        const el = h(
          'button',
          { class: 'tcard' + (selected.has(card.id) ? ' sel' : '') },
          h('div', { class: 'sym', html: ico(wild ? 'globe' : 'flag') }),
          h('div', {}, wild ? 'COMODÍN' : territoryName(card.id)),
          h('div', {}, wild ? '★' : CONTINENTS[terContinent(card.id)]?.name.split(' ')[0]),
        );
        el.onclick = () => {
          if (selected.has(card.id)) selected.delete(card.id);
          else if (selected.size < 3) selected.add(card.id);
          paint();
        };
        hand.append(el);
      }
      const arr = [...selected];
      const ter = arr.filter((x) => x !== 'comodin');
      tradeBtn.disabled = arr.length !== 3 || (arr.length - ter.length > 0 && ter.length < 2) || !this.myTurn;
      tradeBtn.textContent = arr.length === 3 ? `Cambiar por +${tradeValue(s.tradeCount)} tropas` : `Elige ${3 - arr.length} más`;
    };
    paint();
    tradeBtn.onclick = () => {
      if (!this.myTurn) return sh.close();
      const cards = [...selected];
      this.act({ type: 'trade', cards, resumeDraft: true });
      sh.close();
    };
    const sh = sheet('Tus cartas', [
      h('p', { class: 'muted small' }, 'Cambia tres cartas de territorio, o dos y un comodín, por tropas extra. Si la carta es de un territorio tuyo, además +2 tropas allí.'),
      hand,
      info,
      tradeBtn,
    ]);
  }

  openChat() {
    const s = this.state;
    const log = h('div', { class: 'chat-log' });
    const input = h('input', { class: 'input', maxlength: 200, placeholder: 'Mensaje para la mesa…' });
    const send = h('button', { class: 'btn primary', style: 'flex:none' }, 'Enviar');
    const paint = () => {
      log.innerHTML = '';
      for (const m of s.chat) {
        const p = s.players.find((x) => x.id === m.playerId);
        const c = p ? colorOf(COLORS, p.color).dark : '#4a5568';
        log.append(h('div', { class: 'chat-line' }, h('b', { style: `color:${c}` }, `${p?.name ?? 'Alguien'}: `), m.text));
      }
      log.scrollTop = log.scrollHeight;
    };
    paint();
    const doSend = () => {
      const text = input.value.trim();
      if (!text) return;
      this.act({ type: 'chat', playerId: this.myId, text, id: randomId(8) });
      input.value = '';
      setTimeout(paint, 80);
    };
    send.onclick = doSend;
    input.addEventListener('keydown', (e) => e.key === 'Enter' && doSend());
    const sh = sheet('Diálogo', [log, h('div', { class: 'link-row' }, input, send)]);
    setTimeout(() => input.focus(), 200);
    void sh;
  }

  openHelp() {
    const rows = [
      ['flag', 'Refuerzos', 'Cada turno recibes territorios/3 (mínimo 3) más el bonus de cada continente completo. Toca tus territorios para colocar tropas.'],
      ['sword', 'Ataques', 'Toca uno de tus territorios con 2+ tropas y luego un vecino enemigo. Hasta 3 dados atacan y 2 defienden; en los empates gana el defensor.'],
      ['hand', 'Movimiento', 'Una sola maniobra al final de tu turno entre territorios propios conectados.'],
      ['cards', 'Cartas', this.state.cards ? 'Cada conquista da una carta si quedan en el mazo. Cambia tres por tropas (4, 6, 8, 10, 12, 15…).' : 'Cambia tres cartas de la mano inicial por tropas (4, 6, 8, 10, 12, 15…).'],
      ['globe', 'P2P', 'No hay servidor de juego. El anfitrión reparte, tira los dados y comparte el estado por WebRTC.'],
    ];
    sheet('Cómo se juega', [
      h('div', { class: 'players-list' }, ...rows.map(([ic, title, text]) => h('div', { class: 'pline' }, h('span', { style: 'width:30px;display:grid', html: ico(ic) }), h('div', {}, h('div', { class: 'nm' }, title), h('div', { class: 'small muted', style: 'font-weight:600' }, text))))),
      h('div', { class: 'bonus-row' }, ...Object.values(CONTINENTS).map((c) => h('span', { class: 'chip' }, `${c.name} +${c.bonus}`))),
    ]);
  }

  showWinner() {
    const s = this.state;
    if (s.winner === this.myId) sfx.victory();
    else sfx.defeat();
    const w = s.players.find((p) => p.id === s.winner);
    if (!w) return;
    const c = colorOf(COLORS, w.color);

    // ranking por territorios y estadísticas de la partida
    const rows = s.players
      .map((p) => ({
        p,
        terr: ownedTerritories(s, p.id).length,
        st: p.stats ?? { losses: 0, kills: 0, conquered: 0, reinforced: 0 },
        held: continentsHeld(s, p.id),
      }))
      .sort((a, z) => z.terr - a.terr);

    const table = h(
      'div',
      { class: 'stats-table' },
      ...rows.map((r) =>
        h(
          'div',
          { class: 'stats-row' + (r.p.id === s.winner ? ' win' : '') },
          h('span', { class: 'dot', style: `background:${colorOf(COLORS, r.p.color).fill}` }),
          h('span', { class: 'nm' }, r.p.name),
          h('span', { class: 'num' }, `${r.terr}t`),
          h('span', { class: 'num kill' }, `⚔${r.st.kills}`),
          h('span', { class: 'num loss' }, `✝${r.st.losses}`),
          h('span', { class: 'num' }, `🏰${r.st.conquered}`),
        ),
      ),
    );

    const legend = h('div', { class: 'stats-legend' }, 'territorios · bajas causadas · bajas sufridas · conquistas');

    dialog([
      h(
        'div',
        { class: 'winner' },
        h('div', { class: 'big-flag', style: `background:${c.fill}` }),
        h('h1', { style: 'font-size:26px;margin:6px 0 2px' }, `${w.name} conquista el mundo`),
        h('p', { class: 'muted' }, w.id === this.myId ? 'Nadie puede moverte ficha. Bien jugado.' : '¿Revancha?'),
        h('p', { class: 'small muted' }, `${s.round} rondas · ${s.players.length} generales`),
        table,
        legend,
        h('button', { class: 'btn primary big', style: 'width:100%;margin-top:12px', onclick: () => location.reload() }, 'Nueva partida'),
      ),
    ]);
  }
}

/* ---------------------------------------------------------------- arranque */
const app = new App();
window.__risky = app;
app.boot().catch((err) => {
  console.error(err);
  toast(`No se pudo arrancar: ${err.message}`, 'bad', 8000);
});
void dieFace;
