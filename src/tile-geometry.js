/** Shared face geometry for the existing isometric lattice. No map or game rules. */
export const TILE_W = 40;
export const TILE_H = 24; // two steps between centers, not the height of the face
export const TILE_DEPTH = 8;
const halfWidth = TILE_W / 2;
const step = TILE_H / 2;
export const TILE_TIP = step * 2 / 3;
const shoulder = step / 3;

export const toScreen = (x, y) => ({ x: (x - y) * halfWidth, y: (x + y) * step });

// Edge i (vertex i → i+1) touches this lattice neighbor.
export const TILE_NEIGHBORS = [[0, -1], [1, -1], [1, 0], [0, 1], [-1, 1], [-1, 0]];
const vertices = [[0, -TILE_TIP], [halfWidth, -shoulder], [halfWidth, shoulder],
  [0, TILE_TIP], [-halfWidth, shoulder], [-halfWidth, -shoulder]];

export function tileFace(cx, cy, sx = 1, sy = sx) {
  return vertices.flatMap(([x, y]) => [cx + x * sx, cy + y * sy]);
}

export function tileContains(x, y) {
  const horizontal = Math.abs(x) / halfWidth;
  return horizontal <= 1 + 1e-9 &&
    Math.abs(y) <= TILE_TIP - shoulder * horizontal + 1e-9;
}

/** Outside the finite grid there is no tile. On a shared edge take the first in scan order. */
export function tileAt(x, y, grid) {
  const gx = Math.round((x / halfWidth + y / step) / 2);
  const gy = Math.round((y / step - x / halfWidth) / 2);
  for (let row = Math.max(0, gy - 1); row <= Math.min(grid - 1, gy + 1); row++) {
    for (let col = Math.max(0, gx - 1); col <= Math.min(grid - 1, gx + 1); col++) {
      const center = toScreen(col, row);
      if (tileContains(x - center.x, y - center.y)) return { x: col, y: row };
    }
  }
  return null;
}
