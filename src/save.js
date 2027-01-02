/* Persistencia local de la partida, al estilo de a-pachas: cada navegador guarda una copia
   completa del registro de acciones y su identidad. Al volver, se recupera sin servidor.
   El anfitrión es quien ordena; los invitados guardan lo que reciben y lo reenvían al reconectar. */

const KEY = (room) => `risky:game:${room}`;
const ROOMS = 'risky:rooms';
const MINE = 'risky:mine';

const safeParse = (raw, fallback = null) => {
  try {
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

/** Guarda el log de acciones de una sala (lo que permite reconstruir el estado). */
export function saveGame(room, { log, myId, hostId, spectating = false, updatedAt = Date.now(), meta = {} }) {
  if (!room) return;
  try {
    localStorage.setItem(KEY(room), JSON.stringify({ room, log, myId, hostId, spectating, updatedAt, meta }));
    // índice de salas conocidas (para "volver a la partida")
    const rooms = safeParse(localStorage.getItem(ROOMS), []) ?? [];
    const others = rooms.filter((r) => r.room !== room);
    others.unshift({ room, updatedAt, players: meta.players ?? 0, round: meta.round ?? 1, phase: meta.phase ?? '' });
    localStorage.setItem(ROOMS, JSON.stringify(others.slice(0, 12)));
    localStorage.setItem(MINE, room);
  } catch {
    /* sin espacio o sin localStorage */
  }
}

/** Recupera el log de una sala. */
export function loadGame(room) {
  if (!room) return null;
  return safeParse(localStorage.getItem(KEY(room)));
}

/** Salas guardadas, la más reciente primero. */
export function listGames() {
  return safeParse(localStorage.getItem(ROOMS), []) ?? [];
}

/** Última sala jugada en este navegador. */
export function lastRoom() {
  return localStorage.getItem(MINE) || null;
}

export function forgetGame(room) {
  try {
    localStorage.removeItem(KEY(room));
    const rooms = (safeParse(localStorage.getItem(ROOMS), []) ?? []).filter((r) => r.room !== room);
    localStorage.setItem(ROOMS, JSON.stringify(rooms));
    if (localStorage.getItem(MINE) === room) localStorage.removeItem(MINE);
  } catch {
    /* nada */
  }
}

/* ---------------------------------------------------------------- presencia */
/**
 * Presencia por sala: quién está conectado y cuándo se le vio por última vez.
 * Se guarda en localStorage para sobrevivir a recargas y se comparte por el canal P2P.
 */
const PRESENCE = (room) => `risky:presence:${room}`;
const PRESENCE_TTL = 45000; // sin noticias en 45 s = ausente

export function readPresence(room) {
  return safeParse(localStorage.getItem(PRESENCE(room)), {}) ?? {};
}

export function markPresent(room, playerId, extra = {}) {
  if (!room || !playerId) return {};
  const all = readPresence(room);
  all[playerId] = { ...(all[playerId] ?? {}), ...extra, at: Date.now() };
  try {
    localStorage.setItem(PRESENCE(room), JSON.stringify(all));
  } catch {
    /* nada */
  }
  return all;
}

export function isOnline(entry, now = Date.now()) {
  return !!entry && now - (entry.at ?? 0) < PRESENCE_TTL;
}

/** Estado legible de cada jugador de la sala. */
export function presenceStatus(room, players = [], myId = null) {
  const all = readPresence(room);
  const now = Date.now();
  return players.map((p) => {
    const entry = all[p.id];
    const online = p.id === myId ? true : isOnline(entry, now);
    return {
      id: p.id,
      name: p.name,
      online,
      lastSeen: entry?.at ?? null,
      me: p.id === myId,
    };
  });
}
