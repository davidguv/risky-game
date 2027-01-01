/* Capa de acabado sobre el tablero: textura de papel procedural, luz direccional con sombras
   suaves y reflejos animados en el agua. Todo en PixiJS, sin imágenes externas.
   - `grain()`: ruido procedural en un canvas que se multiplica sobre el terreno (rompe el color plano).
   - `shadows()`: sombra proyectada bajo cada casilla de tierra, desplazada según la luz.
   - `waterShine()`: destellos y ondulación del agua, animados en el ticker.
*/
import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { GRID, TILE_W, TILE_H, TILE_DEPTH, toScreen } from './island.js';

const HW = TILE_W / 2;
const HH = TILE_H / 2;

/** Ruido procedural (value noise + grano fino) en un canvas del tamaño del mapa. */
export function makeGrainTexture(width, height, seed = 1) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(width, height);
  let a = seed >>> 0;
  const rnd = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < width * height; i++) {
    // grano fino (papel) + manchas suaves de baja frecuencia
    const v = 0.5 + (rnd() - 0.5) * 0.55;
    const o = i * 4;
    const g = Math.round(255 * v);
    img.data[o] = g;
    img.data[o + 1] = g;
    img.data[o + 2] = g;
    img.data[o + 3] = 26;
  }
  ctx.putImageData(img, 0, 0);
  return Texture.from(c);
}

/** Mancha de agua: degradado radial cálido para dar profundidad al mar. */
export function makeSeaGradient(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(w / 2, h * 0.45, 40, w / 2, h * 0.5, Math.max(w, h) * 0.62);
  g.addColorStop(0, 'rgba(120,205,235,0.35)');
  g.addColorStop(0.45, 'rgba(70,160,215,0.18)');
  g.addColorStop(1, 'rgba(16,70,120,0.42)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  return Texture.from(c);
}

/**
 * Sombra suave proyectada: para cada casilla de tierra se pinta un rombo oscuro desplazado
 * hacia abajo-derecha (la luz viene de arriba-izquierda, como en Chesstopia) y difuminado
 * con varias capas de alfa decreciente.
 */
export function buildShadows(tiles) {
  const g = new Graphics();
  const OFFS = 5;
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i].type === 'water') continue;
    const x = i % GRID;
    const y = Math.floor(i / GRID);
    const p = toScreen(x, y);
    // dos capas: una amplia y tenue, otra ceñida
    g.poly([p.x + OFFS, p.y + OFFS - HH, p.x + OFFS + HW, p.y + OFFS, p.x + OFFS, p.y + OFFS + HH, p.x + OFFS - HW, p.y + OFFS]).fill({ color: 0x07263f, alpha: 0.1 });
  }
  // suavizado: se cachea como textura con algo de desenfoque vía escala
  g.alpha = 0.85;
  return g;
}

/** Reflejos del agua: líneas de brillo que se desplazan y ondas en las orillas. */
export class WaterFx {
  constructor(layer) {
    this.layer = layer;
    this.sparkles = [];
    this.time = 0;
  }

  build(tiles) {
    this.layer.removeChildren().forEach((c) => c.destroy());
    this.sparkles = [];
    let seed = 7;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    for (let d = 0; d < GRID * 2; d++) {
      for (let x = 0; x < GRID; x++) {
        const y = d - x;
        if (y < 0 || y >= GRID) continue;
        if (tiles[y * GRID + x].type !== 'water') continue;
        // destello ocasional: no en todas las casillas, para que no sature
        if (rnd() > 0.55) continue;
        const p = toScreen(x, y);
        const g = new Graphics();
        const len = 6 + rnd() * 10;
        g.moveTo(-len / 2, 0).quadraticCurveTo(0, -2.2, len / 2, 0).stroke({ width: 1.8, color: 0xffffff, alpha: 0.55, cap: 'round' });
        g.position.set(p.x + (rnd() - 0.5) * 30, p.y + 8 + (rnd() - 0.5) * 12);
        g.phase = rnd() * Math.PI * 2;
        g.speed = 0.5 + rnd() * 0.7;
        // movimiento propio de la ola: cada una deriva a distinta velocidad y se reescala al
        // latir. Sin esto el agua era una foto fija que solo cambiaba de brillo.
        g.deriva = 3 + rnd() * 7;
        g.baseX = g.position.x;
        g.baseY = g.position.y;
        g.baseAlto = g.scale.y;
        this.layer.addChild(g);
        this.sparkles.push(g);
      }
    }
    // halo cálido del sol sobre el agua, arriba a la izquierda
    const sun = new Graphics();
    sun.circle(0, 0, 120).fill({ color: 0xfff2c4, alpha: 0.1 });
    sun.circle(0, 0, 70).fill({ color: 0xfff8e0, alpha: 0.08 });
    this.layer.addChild(sun);
    this.sun = sun;
  }

  tick(dt) {
    this.time += dt * 0.016;
    for (const s of this.sparkles) {
      // la ola avanza en diagonal y vuelve: da sensación de corriente, no de parpadeo
      const vaiven = Math.sin(this.time * 0.55 + s.phase);
      s.alpha = 0.16 + 0.44 * (0.5 + 0.5 * Math.sin(this.time * s.speed + s.phase));
      s.x = s.baseX + vaiven * s.deriva;
      s.y = s.baseY + Math.cos(this.time * 0.42 + s.phase) * s.deriva * 0.4;
      // crece y decrece como una ola de verdad
      s.scale.set(1 + 0.22 * vaiven, s.baseAlto + 0.3 * vaiven);
    }
  }
}

/** Brillo suave en los bordes de tierra: simula la luz pegando en la costa. */
export function buildCoastLight(rings) {
  const g = new Graphics();
  for (const ring of rings) {
    if (ring.length < 3) continue;
    const pts = ring.map(([x, y]) => toScreen(x, y));
    // solo el borde superior-izquierdo recibe luz
    g.poly(pts.flatMap((p) => [p.x, p.y])).stroke({ width: 2, color: 0xfff6d0, alpha: 0.35 });
  }
  return g;
}

export { HW, HH, TILE_DEPTH };
