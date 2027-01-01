/* Niebla de guerra: cada jugador ve sus territorios, los vecinos de los suyos y lo que ha
   explorado. El resto queda bajo nubes. Es opcional (se activa por partida) porque en un Risk
   clásico entre amigos puede resultar más incómodo que divertido; el anfitrión decide.

   Regla de visibilidad (la misma para todos los clientes, determinista):
   - Siempre ves lo tuyo.
   - Ves los territorios adyacentes a los tuyos (la frontera que puedes atacar).
   - Una vez visto un territorio, se recuerda (niebla "de memoria"), pero se muestra atenuado
     y sin número de tropas actualizado. */

/** Conjunto de territorios visibles ahora para `me`. */
export function visibleNow(state, me, neighborsOf) {
  const seen = new Set();
  for (const [id, t] of Object.entries(state.territories)) {
    if (t.owner === me) {
      seen.add(id);
      for (const n of neighborsOf(id)) seen.add(n);
    }
  }
  return seen;
}

/**
 * Estado de niebla por territorio: 'clear' (visible), 'memory' (visto antes) o 'fog' (oculto).
 * `memory` es el conjunto acumulado que el cliente guarda en su propio almacén.
 */
export function fogState(state, me, memory, neighborsOf) {
  const now = visibleNow(state, me, neighborsOf);
  const out = {};
  for (const id of Object.keys(state.territories)) {
    if (now.has(id)) out[id] = 'clear';
    else if (memory?.has?.(id) || memory?.[id]) out[id] = 'memory';
    else out[id] = 'fog';
  }
  return out;
}

/** Acumula lo visible en la memoria del jugador (para la niebla de recuerdo). */
export function rememberVisible(state, me, memory, neighborsOf) {
  const now = visibleNow(state, me, neighborsOf);
  const next = new Set(memory ? [...memory] : []);
  for (const id of now) next.add(id);
  return next;
}

/** ¿Está activada la niebla en esta partida? */
export const fogEnabled = (state) => !!state?.settings?.fog;
