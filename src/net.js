/* Red P2P sin servidor de juego: la señalización la hace el broker público de PeerJS
   (solo intercambia descripciones WebRTC) y el estado viaja por el canal de datos.
   Protocolo: { t:'hello' } | { t:'sync', actions:[...] } | { t:'action', a }.
   El anfitrión es la única fuente de verdad del orden: al entrar se replica su lista de
   acciones completa y a partir de ahí solo viajan las nuevas. */
import * as Y from 'yjs';

export const PEER_PREFIX = 'risky';
export const APP_VERSION = __BUILD__;
// Revisar al cambiar el significado de una acción. Independiente del build y de la caché.
export const ROOM_PROTOCOL = 1;
const mismatch = () => Object.assign(new Error(
  'Esta sala usa otra versión de Risky. Actualizad el juego en todos los dispositivos.',
), { code: 'room-protocol' });

export function randomCode(n = 5) {
  // sin letras que se confunden al dictar por teléfono (i, l, o, 0, 1)
  const cs = 'abcdefghjkmnpqrstuvwxyz23456789';
  const arr = new Uint8Array(n);
  crypto.getRandomValues(arr);
  let s = '';
  for (const v of arr) s += cs[v % cs.length];
  return s;
}

export function randomId(n = 10) {
  const cs = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const arr = new Uint8Array(n);
  crypto.getRandomValues(arr);
  let s = '';
  for (const v of arr) s += cs[v % cs.length];
  return s;
}

export const hostPeerId = (code) => `${PEER_PREFIX}-${code}`;
export const guestPeerId = (code) => `${PEER_PREFIX}-${code}-${randomId(8)}`;

/* ---------------------------------------------------------------- PeerJS */
// se sirve desde el propio repo (vendor/), con los CDN como respaldo si el despliegue lo deja fuera
const PEER_CDN = ['peerjs.min.js', 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js', 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js'];
let peerLoading = null;
function injectScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.onload = () => (window.Peer ? resolve(window.Peer) : reject(new Error('script sin Peer')));
    script.onerror = () => reject(new Error(`no carga ${src}`));
    document.head.appendChild(script);
  });
}
/** PeerJS como script clásico; si se bundlea arrastra sus dependencias (binarypack, msgpack…). */
export function loadPeerJS() {
  if (window.Peer) return Promise.resolve(window.Peer);
  if (peerLoading) return peerLoading;
  peerLoading = (async () => {
    for (const src of PEER_CDN) {
      try {
        return await injectScript(src);
      } catch {
        /* prueba el siguiente CDN */
      }
    }
    throw new Error('No se pudo cargar PeerJS. Comprueba la conexión a internet y recarga.');
  })().catch((err) => {
    peerLoading = null;
    throw err;
  });
  return peerLoading;
}

/* ---------------------------------------------------------------- ICE (STUN/TURN) */
/** STUN públicos siempre; TURN público de VDO.Ninja cuando hay NAT que no deja abrir el paso. */
const CONFIG = {
  stunServers: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'],
  turnDiscoveryUrl: 'https://turnservers.vdo.ninja/',
  turnDiscoveryTimeoutMs: 2500,
  fallbackTurnServers: [
    { urls: ['turn:turn-fr1.vdo.ninja:3478', 'turn:turn-fr2.vdo.ninja:3478'], username: 'vdoninja', credential: 'donotuseplease' },
    { urls: ['turns:turn-fr2.vdo.ninja:443'], username: 'vdoninja', credential: 'donotuseplease' },
  ],
};

function parseTurnServers(data) {
  if (!data || !Array.isArray(data.servers)) return [];
  const out = [];
  for (const raw of data.servers) {
    if (!raw || typeof raw !== 'object') continue;
    const { username, credential } = raw;
    if (typeof username !== 'string' || typeof credential !== 'string' || !username || !credential) continue;
    if (/[\x00-\x1f]/.test(username + credential)) continue;
    const list = Array.isArray(raw.urls) ? raw.urls : [raw.urls];
    const urls = list.filter((url) => typeof url === 'string' && /^(turn|turns):[^\s]+$/i.test(url));
    if (urls.length) out.push({ urls, username, credential });
    if (out.length >= 6) break;
  }
  return out;
}

let iceServersPromise = null;
export function getIceServers() {
  if (!iceServersPromise) {
    iceServersPromise = (async () => {
      const stun = CONFIG.stunServers.map((urls) => ({ urls }));
      let turn = [];
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), CONFIG.turnDiscoveryTimeoutMs);
        try {
          const res = await fetch(CONFIG.turnDiscoveryUrl, { signal: ctrl.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
          if (res.ok) turn = parseTurnServers(await res.json());
        } finally {
          clearTimeout(timer);
        }
      } catch {
        /* sin red o sin CORS: queda el respaldo de TURN */
      }
      if (!turn.length) turn = CONFIG.fallbackTurnServers;
      return [...stun, ...turn];
    })();
  }
  return iceServersPromise;
}



/* ---------------------------------------------------------------- sesión */
export class Net {
  constructor({ onOpen, onClose, onAction, onSync, onStatus, onPresence, onIncompatible }) {
    this.handlers = { onOpen, onClose, onAction, onSync, onStatus, onPresence, onIncompatible };
    this.conns = new Map(); // peerId → { conn, uid }
    this.byUid = new Map();
    this.peer = null;
    this.isHost = false;
    this.code = null;
    this.uid = randomId(10);
    this.hostConn = null;
    this.synced = false;
    this.closed = false;
    this.actions = []; // solo la usa el anfitrión: su lista de verdad
  }

  async host(code) {
    const Peer = await loadPeerJS();
    // cerrar cualquier peer propio que aún retenga el id
    try {
      if (this.peer && !this.peer.destroyed) this.peer.destroy();
    } catch {
      /* ya cerrado */
    }
    // el peer se abre ya para no perder tiempo; los ICE llegan en cuanto el descubrimiento responde
    const opts = { debug: 0, config: { sdpSemantics: 'unified-plan', iceServers: [{ urls: CONFIG.stunServers }] } };
    getIceServers().then((list) => {
      if (this.peer) this.peer._options.config.iceServers = list;
    });
    this.code = code;
    this.isHost = true;
    this.peer = new Peer(hostPeerId(code), opts);
    await new Promise((resolve, reject) => {
      let done = false;
      const timer = setTimeout(() => {
        if (done) return;
        done = true;
        reject(new Error('El servidor de emparejamiento no responde. Reinténtalo en unos segundos.'));
      }, 25000);
      this.peer.on('open', () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        this.handlers.onStatus?.('online');
        resolve();
      });
      this.peer.on('error', (err) => {
        if (done) {
          if (err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error') this.handlers.onStatus?.('offline', err.type);
          return;
        }
        done = true;
        clearTimeout(timer);
        if (err.type === 'unavailable-id') return reject(Object.assign(new Error('Ese código ya está ocupado'), { code: 'taken' }));
        reject(err);
      });
      this.peer.on('connection', (conn) => this.acceptConn(conn));
      this.peer.on('disconnected', () => {
        this.handlers.onStatus?.('reconnecting');
        try {
          if (!this.peer.destroyed) this.peer.reconnect();
        } catch {
          /* ya cerrado */
        }
      });
    });
  }

  async join(code) {
    const Peer = await loadPeerJS();
    const opts = { debug: 0, config: { sdpSemantics: 'unified-plan', iceServers: [{ urls: CONFIG.stunServers }] } };
    getIceServers().then((list) => {
      if (this.peer) this.peer._options.config.iceServers = list;
    });
    const peer = new Peer(guestPeerId(code), opts);
    await new Promise((resolve, reject) => {
      let done = false;
      const timer = setTimeout(() => {
        if (done) return;
        done = true;
        peer.destroy();
        reject(new Error('El servidor de emparejamiento no responde. Reinténtalo.'));
      }, 25000);
      peer.on('open', () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve();
      });
      peer.on('error', (err) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        reject(err);
      });
    });
    this.code = code;
    this.isHost = false;
    this.peer = peer;
    this.reconnecting = true; // el temporizador no debe interrumpir el primer handshake
    try {
      return await this.connectToHost(20000);
    } finally {
      this.reconnecting = false;
    }
  }

  /** No comunica que la sala está lista hasta aplicar un historial compatible. */
  async connectToHost(timeout) {
    this.hostConn?.close();
    this.synced = false;
    const conn = this.peer.connect(hostPeerId(this.code), {
      reliable: true, metadata: { uid: this.uid, v: APP_VERSION, protocol: ROOM_PROTOCOL },
    });
    this.hostConn = conn;
    try {
      await new Promise((resolve, reject) => {
        const finish = (err) => {
          clearTimeout(timer);
          if (err) reject(err);
          else resolve();
        };
        const timeoutError = () => new Error('La sala no responde. ¿Sigue el anfitrión conectado?');
        const timer = setTimeout(() => finish(timeoutError()), timeout);
        conn.on('close', () => finish(timeoutError()));
        conn.on('error', (err) => finish(err));
        this.wire(conn, null, finish);
      });
      this.handlers.onStatus?.('online');
      return conn;
    } catch (err) {
      if (err.code === 'room-protocol') this.incompatible = true;
      conn.close();
      throw err;
    }
  }

  sendSnapshot(conn) {
    conn.send({ t: 'sync', actions: this.actions, v: APP_VERSION, protocol: ROOM_PROTOCOL });
  }

  acceptConn(conn) {
    if (!this.isHost) return conn.close();
    if (conn.metadata?.protocol !== ROOM_PROTOCOL) {
      // No registrar, enviar historial ni escuchar jugadas de un cliente incompatible.
      conn.on('open', () => {
        conn.send({ t: 'incompatible', protocol: ROOM_PROTOCOL });
        setTimeout(() => conn.close(), 300);
      });
      return;
    }
    this.wire(conn, () => this.sendSnapshot(conn));
  }

  wire(conn, onOpen, finishHandshake) {
    conn.on('open', () => {
      if (this.closed) return;
      const uid = conn.metadata?.uid ?? conn.peer;
      this.conns.set(conn.peer, { conn, uid });
      this.byUid.set(uid, conn);
      this.handlers.onOpen?.(uid);
      if (conn.open) onOpen?.();
      else conn.on('open', () => onOpen?.());
    });
    conn.on('data', (msg) => {
      if (this.closed || !msg || typeof msg !== 'object') return;
      if (!this.isHost && conn !== this.hostConn) return;
      if (!this.isHost && !this.synced && !['sync', 'incompatible'].includes(msg.t)) return;
      switch (msg.t) {
        case 'incompatible': {
          if (!this.isHost && !this.synced) finishHandshake?.(mismatch());
          break;
        }
        case 'sync': {
          if (this.isHost) break;
          if (msg.protocol !== ROOM_PROTOCOL) {
            finishHandshake?.(mismatch());
            break;
          }
          this.synced = true;
          this.handlers.onSync?.(msg.actions ?? []);
          finishHandshake?.();
          break;
        }
        case 'action': {
          // El anfitrión SÍ acepta acciones de los invitados: es el árbitro del orden.
          // Las guarda en su lista y las difunde ya ordenadas a todos (incluido el autor).
          if (this.isHost && msg.a) {
            this.actions.push(msg.a);
            // se difunde a TODOS (incluido el autor): así todos aplican el mismo orden del árbitro
            for (const entry of this.conns.values()) {
              if (entry.conn.open) entry.conn.send({ t: 'action', a: msg.a });
            }
            this.handlers.onAction?.(msg.a);
            break;
          }
          this.handlers.onAction?.(msg.a);
          break;
        }
        case 'presence': {
          this.handlers.onPresence?.(msg.pid, msg.name);
          if (this.isHost) {
            for (const entry of this.conns.values()) if (entry.conn.open) entry.conn.send(msg);
          }
          break;
        }
        case 'hello': {
          if (this.isHost) this.sendSnapshot(conn);
          break;
        }
        default:
          break;
      }
    });
    conn.on('close', () => {
      const uid = this.conns.get(conn.peer)?.uid;
      if (this.conns.get(conn.peer)?.conn === conn) this.conns.delete(conn.peer);
      if (uid && this.byUid.get(uid) === conn) this.byUid.delete(uid);
      if (conn === this.hostConn) this.synced = false;
      this.handlers.onClose?.(uid ?? conn.peer);
    });
    conn.on('error', () => {
      /* la desconexión real llega por 'close' */
    });
  }

  /** Publica una acción: el anfitrión la añade a su lista y la difunde; el invitado la manda. */
  publish(item) {
    if (this.isHost) {
      this.actions.push(item);
      this.broadcast({ t: 'action', a: item });
      this.handlers.onAction?.(item);
      return true;
    }
    if (this.hostConn?.open && this.synced) {
      this.hostConn.send({ t: 'action', a: item });
      return true;
    }
    return false;
  }

  /** Reintenta la conexión con el anfitrión (tras una caída o al reabrirse la sala). */
  async reconnectToHost() {
    if (this.isHost || this.closed || this.incompatible || !this.code || this.reconnecting) return false;
    if (this.hostConn?.open && this.synced) return true;
    this.reconnecting = true;
    try {
      if (this.peer?.disconnected) {
        this.peer.reconnect();
        await new Promise((resolve) => setTimeout(resolve, 800));
      }
      if (!this.peer || this.peer.destroyed || this.closed) return false;
      await this.connectToHost(10000);
      return true;
    } catch (err) {
      if (err.code === 'room-protocol') this.handlers.onIncompatible?.(err.message);
      return false;
    } finally {
      this.reconnecting = false;
    }
  }

  /** Avisa de que sigo en línea (se reenvía a todos en el anfitrión). */
  publishPresence(pid, name) {
    const msg = { t: 'presence', pid, name };
    if (this.isHost) this.broadcast(msg);
    else if (this.hostConn?.open && this.synced) this.hostConn.send(msg);
  }

  /**
   * Detecta por dónde va la conexión, como hace Cauce: 'relay' (TURN), 'wan' (IP pública) o 'lan'.
   * Se mira el par de candidatos elegido por WebRTC.
   */
  async detectRoute(conn = null) {
    const c = conn ?? this.hostConn ?? [...this.conns.values()][0]?.conn;
    const pc = c?.peerConnection;
    if (!pc || typeof pc.getStats !== 'function') return null;
    try {
      const stats = await pc.getStats();
      const byId = new Map();
      let selectedId = null;
      stats.forEach((report) => {
        byId.set(report.id, report);
        if (report.type === 'transport' && report.selectedCandidatePairId) selectedId = report.selectedCandidatePairId;
      });
      let pair = selectedId ? byId.get(selectedId) : null;
      if (!pair) {
        let bestWeight = -1;
        stats.forEach((report) => {
          if (report.type !== 'candidate-pair') return;
          if (!(report.selected || (report.nominated && report.state === 'succeeded'))) return;
          const weight = (report.bytesSent || 0) + (report.bytesReceived || 0);
          if (weight > bestWeight) {
            bestWeight = weight;
            pair = report;
          }
        });
      }
      if (!pair) return null;
      const local = byId.get(pair.localCandidateId);
      const remote = byId.get(pair.remoteCandidateId);
      const types = [local?.candidateType, remote?.candidateType].filter(Boolean);
      if (!types.length) return null;
      if (types.includes('relay')) return 'relay';
      if (types.includes('srflx')) return 'wan';
      return 'lan';
    } catch {
      return null;
    }
  }

  /** Estado de cada conexión: abierta o no, y su ruta. */
  connectionStates() {
    const out = [];
    const add = (conn, uid) => {
      const pc = conn?.peerConnection;
      out.push({
        uid: uid ?? conn?.peer ?? '?',
        open: !!conn?.open,
        ice: pc?.iceConnectionState ?? 'sin conexión',
        connState: pc?.connectionState ?? 'sin conexión',
        route: conn?._route ?? null,
      });
    };
    if (this.isHost) for (const { conn, uid } of this.conns.values()) add(conn, uid);
    else if (this.hostConn) add(this.hostConn, 'anfitrión');
    return out;
  }

  broadcast(msg) {
    for (const { conn } of this.conns.values()) if (conn.open) conn.send(msg);
  }

  peersOnline() {
    return this.isHost ? this.conns.size : this.hostConn?.open ? 1 : 0;
  }

  destroy() {
    this.closed = true;
    try {
      this.peer?.destroy();
    } catch {
      /* ya cerrado */
    }
  }
}

/** Envuelve una acción con su autor. */
export const wrap = (from, action) => ({ from, action });

/* Yjs queda disponible para fusionar historiales (revanchas, reentradas), pero el orden
   de la partida lo lleva la lista del anfitrión: es más simple y no reordena acciones. */
export const makeLog = () => new Y.Doc();
