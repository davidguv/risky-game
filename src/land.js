/* Parser de la silueta del mundo (Natural Earth 110m → path SVG 1000x500).
   Devuelve anillos de puntos para dibujar en canvas (océano, tierra, espuma de costa). */

const NUM = /-?\d+(?:\.\d+)?/g;

/** Convierte un atributo `d` de path (solo M/L/Z, que es lo que genera tools/build-map.mjs) en anillos. */
export function parseLandPath(d) {
  const rings = [];
  let ring = null;
  const parts = d.split('M');
  for (const part of parts.slice(1)) {
    const nums = part.match(NUM)?.map(Number) ?? [];
    ring = [];
    for (let i = 0; i + 1 < nums.length; i += 2) ring.push([nums[i], nums[i + 1]]);
    if (ring.length > 3) rings.push(ring);
    ring = null;
  }
  return rings;
}

/** Punto en polígono (ray casting). */
export function inRing(ring, x, y) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Distancia mínima (en px del mapa) de un punto a la costa. */
export function coastDistance(rings, x, y, max = 40) {
  if (!rings.length) return max;
  // búsqueda por rejilla gruesa: suficiente para la espuma
  const bucket = Math.max(8, Math.round(max / 4));
  let best = max * max;
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const dx = ring[i][0] - x;
      if (Math.abs(dx) > max) continue;
      const dy = ring[i][1] - y;
      if (Math.abs(dy) > max) continue;
      const d2 = dx * dx + dy * dy;
      if (d2 < best) best = d2;
    }
    void bucket;
  }
  return Math.sqrt(best);
}
