import { expect, it } from 'vitest';
import { mulberry32 } from '../src/island.js';
import { tileAt, tileContains, tileFace, TILE_NEIGHBORS, toScreen } from '../src/tile-geometry.js';

it('resuelve cada uno de los 4096 centros y rechaza el exterior', () => {
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const center = toScreen(x, y);
    expect(tileAt(center.x, center.y, 64)).toEqual({ x, y });
  }
  expect(tileAt(-8000, 0, 64)).toBeNull();
  expect(tileAt(0, -9, 64)).toBeNull();
});

it('las seis aristas coinciden con la cara vecina y el toque cruza al dueño correcto', () => {
  const x = 8, y = 8;
  const center = toScreen(x, y);
  const a = tileFace(center.x, center.y);
  for (const [i, [dx, dy]] of TILE_NEIGHBORS.entries()) {
    const next = toScreen(x + dx, y + dy);
    const b = tileFace(next.x, next.y);
    const j = (i + 3) % 6;
    const k = (i + 1) % 6;
    const points = (f, n) => f.slice(2 * n, 2 * n + 2);
    expect(points(a, i)).toEqual(points(b, (j + 1) % 6));
    expect(points(a, k)).toEqual(points(b, j));
    const mx = (a[2 * i] + a[2 * k]) / 2;
    const my = (a[2 * i + 1] + a[2 * k + 1]) / 2;
    const vx = (next.x - center.x) / 100;
    const vy = (next.y - center.y) / 100;
    expect(tileAt(mx - vx, my - vy, 64)).toEqual({ x, y });
    expect(tileAt(mx + vx, my + vy, 64)).toEqual({ x: x + dx, y: y + dy });
  }
});

it('no hay agujeros ni solapes en 30000 muestras del interior', () => {
  const rng = mulberry32(2027);
  for (let i = 0; i < 30000; i++) {
    const fx = 6 + rng() * 48, fy = 6 + rng() * 48;
    const p = toScreen(fx, fy);
    let faces = 0;
    for (let y = Math.floor(fy) - 1; y <= Math.ceil(fy) + 1; y++) {
      for (let x = Math.floor(fx) - 1; x <= Math.ceil(fx) + 1; x++) {
        const c = toScreen(x, y);
        faces += Number(tileContains(p.x - c.x, p.y - c.y));
      }
    }
    if (faces !== 1 || !tileAt(p.x, p.y, 64)) throw new Error(`muestra ${i}: ${faces} caras`);
  }
});
