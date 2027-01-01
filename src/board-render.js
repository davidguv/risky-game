/* Tablero isométrico con PixiJS, con la técnica de Chesstopia: cada casilla es un rombo con canto
   de tierra, el agua va en rombos debajo y los territorios se colorean por dueño. */
import { Application, Container, Graphics, Sprite, Text, TextStyle } from 'pixi.js';
import { makeGrainTexture, buildShadows, WaterFx } from './fx.js';
import { makeArmy } from './soldier.js';
import { AssetEngine } from './assets.js';
import { fogState, fogEnabled, rememberVisible } from './fog.js';
import { neighbors as neighborsOfState } from './board.js';
import { playClash, burst } from './clash.js';
import { GRID, TILE_W, TILE_H, TILE_DEPTH, toScreen, generateIsland, regionNeighbors, mulberry32 } from './island.js';
import { COLORS } from './rules.js';
import { syncAdjacency } from './board.js';

const HW = TILE_W / 2;
const HH = TILE_H / 2;

/* Paletas de Chesstopia (meadow primero): colores planos y saturados, luz desde la izquierda. */
// Paleta desaturada (docs/IDENTIDAD-VISUAL.md): el terreno manda y las facciones son acentos.
// Los valores anteriores eran fluorescentes y el mapa parecia un juguete de plastico.
// Paleta PASTEL (skill risky-art-direction): Polytopia jugable + Monument Valley sereno.
// Nada puro ni fluorescente: todo lleva un punto de gris o de tierra.
const PALETTES = {
  meadow: { grass: 0xa8c9a0, forest: 0x8fb387, mountain: 0xbccfa8, side: [0x9c8467, 0x7d6a52], shallow: 0xa8d4dd, deep: 0x40697e },
  desert: { grass: 0xe3cfa8, forest: 0xd4bd92, mountain: 0xdcc7a0, side: [0xbda07a, 0x9a8160], shallow: 0xb2dbe2, deep: 0x456d82 },
  jungle: { grass: 0x8fb98a, forest: 0x7aa676, mountain: 0xa0c095, side: [0x8f7a5e, 0x6f5e47], shallow: 0xa4d2d6, deep: 0x3d6579 },
  stone:  { grass: 0xbfc9ab, forest: 0xaab896, mountain: 0xc8cdb8, side: [0x9d9483, 0x7d766a], shallow: 0xa9d3dc, deep: 0x40687c },
  isles:  { grass: 0xa2cdad, forest: 0x8dbd9a, mountain: 0xb4cfa5, side: [0xcbbd9c, 0xa89a7d], shallow: 0x9fd7dd, deep: 0x3f6b80 },
  snow:   { grass: 0xe8eff4, forest: 0xdce7ee, mountain: 0xe3ebf1, side: [0xb9cddc, 0x96aec0], shallow: 0xbcdde8, deep: 0x4a7288 },
};

function shade(color, f) {
  const r = Math.min(255, Math.max(0, Math.round(((color >> 16) & 255) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((color >> 8) & 255) * f)));
  const b = Math.min(255, Math.max(0, Math.round((color & 255) * f)));
  return (r << 16) | (g << 8) | b;
}
// Estilo Polytopia: cada casilla es un HEXÁGONO regular apaisado, no un rombo. Se mantiene el
// nombre `diamond` porque lo usan todos los pintados (terreno, tintes, bordes, selección): así
// cambiar la forma del tablero es un solo cambio y no una arqueología de 10 sitios.
const diamond = (cx, cy, w = TILE_W, h = TILE_H) => {
  const r = w / 2;          // medio ancho
  const alto = h / 2;       // media altura
  // hexágono pointy-top achatado: dos picos laterales y cuatro esquinas arriba/abajo
  return [
    cx - r, cy,
    cx - r / 2, cy - alto,
    cx + r / 2, cy - alto,
    cx + r, cy,
    cx + r / 2, cy + alto,
    cx - r / 2, cy + alto,
  ];
};

/** Una casilla de tierra con su canto (la receta exacta de Chesstopia). */
function drawLandTile(g, p, pal, type, variant) {
  const cx = p.x;
  const cy = p.y;
  const D = TILE_DEPTH;
  const top = shade(type === 'grass' ? pal.grass : type === 'forest' ? pal.forest : pal.mountain, 0.95 + variant * 0.1);
  // caras laterales: izquierda clara, derecha en sombra, con zócalo oscuro
  g.poly([cx - HW, cy, cx, cy + HH, cx, cy + HH + D, cx - HW, cy + D]).fill(pal.side[0]);
  g.poly([cx, cy + HH, cx + HW, cy, cx + HW, cy + D, cx, cy + HH + D]).fill(pal.side[1]);
  g.poly([cx - HW, cy + D - 4, cx, cy + HH + D - 4, cx, cy + HH + D, cx - HW, cy + D]).fill(shade(pal.side[0], 0.82));
  g.poly([cx, cy + HH + D - 4, cx + HW, cy + D - 4, cx + HW, cy + D, cx, cy + HH + D]).fill(shade(pal.side[1], 0.82));
  // franja de césped que baja por las caras
  g.poly([cx - HW, cy, cx, cy + HH, cx, cy + HH + 5, cx - HW, cy + 5]).fill(shade(top, 0.8));
  g.poly([cx, cy + HH, cx + HW, cy, cx + HW, cy + 5, cx, cy + HH + 5]).fill(shade(top, 0.66));
  g.poly(diamond(cx, cy)).fill(top);
}

/**
 * Agua por profundidad: cerca de la costa más clara, mar adentro más oscura. Se evita el
 * salto de color entre rombos que producía el efecto de "cuadros".
 */
function drawWaterTile(g, p, pal, shallow, variant, depth = 0) {
  // TRES profundidades (docs/IDENTIDAD-VISUAL.md): orilla, mar y océano. Antes eran dos y el
  // agua quedaba como una lamina plana. El escalon se hace por profundidad, no por casilla, para
  // que el mar se oscurezca de forma continua al alejarse de la costa.
  const d = Math.max(0, Math.min(1, depth));
  const ORILLA = 0xa8d4dd; // espuma lavada
  const MAR = 0x6fa8bd;    // azul grisaceo
  const OCEANO = 0x40697e; // mar abierto
  let color;
  if (shallow && d < 0.18) color = ORILLA;
  else if (d < 0.5) color = MAR;
  else color = OCEANO;
  // variación muy leve por casilla: rompe la planitud sin parecer ruido
  const f = 1 + (variant - 0.5) * 0.035;
  g.poly(diamond(p.x, p.y + 8)).fill(shade(color, f));
}

function drawFoam(g, p, sides) {
  const y = p.y + 8;
  const T = [p.x, y - HH];
  const R = [p.x + HW, y];
  const B = [p.x, y + HH];
  const L = [p.x - HW, y];
  const edges = [
    [T, R],
    [R, B],
    [B, L],
    [L, T],
  ];
  edges.forEach(([a, b], i) => {
    if (!sides[i]) return;
    const mx = (a[0] + b[0]) / 2;
    const my = (a[1] + b[1]) / 2;
    const ix = (p.x - mx) * 0.16;
    const iy = (y - my) * 0.16;
    g.moveTo(a[0] + ix, a[1] + iy).lineTo(b[0] + ix, b[1] + iy).stroke({ width: 3, color: 0xffffff, alpha: 0.5, cap: 'round' });
  });
}

export class Board {
  constructor(host) {
    this.host = host;
    this.app = new Application();
    this.ready = false;
    this.selector = null;
    this.onTerritoryTap = null;
    this.onBackgroundTap = null;
    this.state = null;
    this.me = null;
    this.cam = { x: 0, y: 0, zoom: 1 };
    this.drag = null;
    this.pinch = null;
    this.pointers = new Map();
  }

  async mount() {
    await this.app.init({
      backgroundAlpha: 0,
      antialias: true,
      resolution: Math.min(2, window.devicePixelRatio || 1),
      autoDensity: true,
      resizeTo: this.host,
      preference: 'webgl',
    });
    this.app.ticker.maxFPS = 40;
    this.host.appendChild(this.app.canvas);
    this.app.canvas.style.touchAction = 'none';
    this.world = new Container();
    // Los toques se resuelven a mano sobre el canvas: sin árbol interactivo de Pixi, que en
    // algunas versiones intercepta los clics y deja el mapa sin responder.
    this.world.eventMode = 'none';
    this.world.interactiveChildren = false;
    this.app.stage.eventMode = 'none';
    this.app.stage.interactiveChildren = false;
    this.app.stage.addChild(this.world);
    this.seaBg = new Container();
    this.shadowLayer = new Container();
    this.waterFxLayer = new Container();
    this.terrain = new Container();
    this.marks = new Container();
    this.units = new Container();
    this.labels = new Container();
    this.fx = new Container();
    this.fogLayer = new Container();
    // La decoración (árboles, montañas) va en su PROPIA capa por encima de los tintes de dueño.
    // Antes estaba dentro del terreno, debajo de la capa de color, y el color la tapaba: los
    // bosques y las montañas desaparecían bajo una mancha plana.
    // Capa de sprites 3D (árboles, rocas, soldados pre-renderizados). Va por encima de la
    // decoración vectorial: si hay sprites, mandan; si no, se ve el dibujo de siempre.
    this.sprites3d = new Container();
    this.deco = new Container();
    this.world.addChild(this.seaBg, this.shadowLayer, this.waterFxLayer, this.terrain, this.marks, this.deco, this.sprites3d, this.units, this.labels, this.fx, this.fogLayer);
    this.waterFx = new WaterFx(this.waterFxLayer);
    this.assets = new AssetEngine();
    this.assets.iniciar().then(() => {
      // precarga de lo que se usa al pintar; si falla, el mapa se queda con el dibujo vectorial
      return this.assets.precargar(['tree-1', 'tree-2', 'tree-3', 'rock-1', 'bush', 'soldier']);
    }).then(() => {
      // Al terminar la carga hay que REPINTAR: los objetos y las tropas se pintaron antes de
      // que el motor estuviera listo, así que hasta aquí no había nada que poner.
      if (this.worldData) this.pintarSprites(this.worldData);
      if (this.state) {
        this.paintUnits();
        this.render?.();
      }
    }).catch(() => {});

    this.buildWorld(Math.floor(Math.random() * 2 ** 31));
    this.bindInput();
    this.ready = true;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.app.ticker.add((t) => this.tick(t.deltaTime));
    return this;
  }

  /** Genera una isla nueva y pinta el terreno estático (una sola vez). */
  buildWorld(seed) {
    this.customBounds = null;
    this.thematic = null; // el mundo no es temático: sin esto heredaba el estado del mapa anterior
    this.deco?.removeChildren().forEach((c) => c.destroy());
    this.terrain.removeChildren().forEach((c) => c.destroy());
    this.marks.removeChildren().forEach((c) => c.destroy());
    const w = generateIsland(seed, 42);
    this.worldData = w;
    this.adjacent = regionNeighbors(w.territories);
    // mapas rápidos
    this.regionOfCell = new Int16Array(w.tiles.length).fill(-1);
    w.territories.forEach((t, r) => t.cells.forEach((c) => (this.regionOfCell[c] = r)));
    this.territories = w.territories;
    // ÚNICA fuente de verdad: las reglas usan exactamente la vecindad que se ve en el tablero.
    const pairs = [];
    this.territories.forEach((t, r) => {
      for (const n of this.adjacent[r] ?? []) pairs.push([t.id, this.territories[n].id]);
    });
    syncAdjacency(pairs);

    const rnd = mulberry32(seed ^ 0x9e3779b9);
    const water = new Graphics();
    const foam = new Graphics();
    const ground = new Graphics();
    const deco = new Graphics();
    const isLand = (x, y) => x >= 0 && y >= 0 && x < GRID && y < GRID && w.tiles[y * GRID + x].type !== 'water';
    // Solo se pinta el mar pegado a la costa. Pintar la rejilla entera dejaba un rombo de agua
    // gigante que se comía la pantalla y hacía que el mundo pareciera una isla suelta.
    const cerca = marCercano(w.tiles, 8); // mas mar dibujado: menos lamina plana de fondo
    // agua primero, de arriba abajo (orden de profundidad)
    for (let d = 0; d < GRID * 2; d++)
      for (let x = 0; x < GRID; x++) {
        const y = d - x;
        if (y < 0 || y >= GRID) continue;
        const t = w.tiles[y * GRID + x];
        if (t.type === 'water' && !cerca[y * GRID + x]) continue;
        const p = toScreen(x, y);
        if (t.type === 'water') {
          let shallow = false;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (isLand(x + dx, y + dy)) shallow = true;
          const depth = Math.min(1, (w.depthMap?.[y * GRID + x] ?? 0) / 6);
          drawWaterTile(water, p, PALETTES.meadow, shallow, rnd(), depth);
        }
      }
    // tierra después, también en orden de profundidad
    for (let d = 0; d < GRID * 2; d++)
      for (let x = 0; x < GRID; x++) {
        const y = d - x;
        if (y < 0 || y >= GRID) continue;
        const t = w.tiles[y * GRID + x];
        if (t.type === 'water') continue;
        const p = toScreen(x, y);
        drawLandTile(ground, p, PALETTES[t.climate], t.type, rnd());
        // árboles y montañas (en la nieve, pinos oscuros para que no quede un manto plano)
        const snowy = t.climate === 'snow';
        const dado = rnd();
        if (t.type === 'mountain') { if (dado < 0.5) mountain(deco, p, snowy); }
        else if (t.type === 'forest') { if (dado < 0.4) pine(deco, p, 0.62 + rnd() * 0.18, snowy); }
        else if (dado < 0.1) tree(deco, p, 0.6 + rnd() * 0.2, snowy);
      }
    this.terrain.addChild(water, foam, ground);
    this.deco.removeChildren().forEach((c) => c.destroy());
    this.deco.addChild(deco);
    this.pintarSprites(w);
    // espuma en las costas, encima del agua y por debajo de la tierra
    for (let d = 0; d < GRID * 2; d++)
      for (let x = 0; x < GRID; x++) {
        const y = d - x;
        if (y < 0 || y >= GRID) continue;
        if (w.tiles[y * GRID + x].type !== 'water') continue;
        const sides = [isLand(x, y - 1), isLand(x + 1, y), isLand(x, y + 1), isLand(x - 1, y)];
        if (sides.some(Boolean)) drawFoam(foam, toScreen(x, y), sides);
      }

    // tinte por territorio (recta de rombos coloreada por dueño)
    this.tints = this.territories.map((t) => {
      const g = new Graphics();
      for (const cell of t.cells) {
        const p = toScreen(cell % GRID, Math.floor(cell / GRID));
        g.poly(diamond(p.x, p.y)).fill(0xffffff);
      }
      this.marks.addChild(g);
      return g;
    });
    // junta cada tinte por debajo de las etiquetas
    this.marks.removeChildren().forEach((c) => this.marks.addChild(c));

    // --- acabado: mar con profundidad, sombras proyectadas, reflejos y grano de papel
    // La caja de encuadre se mide SOBRE LA TIERRA, no sobre la rejilla completa: con la rejilla
    // entera el mapa del mundo se salía por los lados (medido: ocupaba el 193 % del ancho).
    {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (let i = 0; i < w.tiles.length; i++) {
        if (w.tiles[i].type === 'water') continue;
        const p = toScreen(i % GRID, Math.floor(i / GRID));
        minX = Math.min(minX, p.x - HW);
        maxX = Math.max(maxX, p.x + HW);
        minY = Math.min(minY, p.y - HH);
        maxY = Math.max(maxY, p.y + HH + TILE_DEPTH);
      }
      if (Number.isFinite(minX)) {
        const margen = 10;
        this.customBounds = { minX: minX - margen, maxX: maxX + margen, minY: minY - margen - 14, maxY: maxY + margen };
      }
    }
    const bounds = this.landBounds();
    this.seaBg.removeChildren().forEach((c) => c.destroy());

    this.shadowLayer.removeChildren().forEach((c) => c.destroy());
    this.shadowLayer.addChild(buildShadows(w.tiles));

    this.waterFx.build(w.tiles);
    const sunPos = toScreen(2, 2);
    if (this.waterFx.sun) this.waterFx.sun.position.set(sunPos.x, sunPos.y);

    // IMPORTANTE: el encuadre se aplica al final, cuando customBounds ya está calculado. Antes
    // había un resize() a mitad del método, que dejaba didFit=true con el zoom viejo y luego
    // ningún ajuste posterior llegaba a aplicarse (el mapa se veía pequeñísimo y descentrado).
    this.didFit = false;
    this.resize();


    const grain = new Sprite(makeGrainTexture(Math.round(bounds.w * 1.4) || 512, Math.round(bounds.h * 1.4) || 512, 7));
    grain.anchor.set(0.5);
    grain.position.set(bounds.cx, bounds.cy);
    grain.alpha = 0.5;
    grain.blendMode = 'multiply';
    grain.label = 'grain';
    this.terrain.addChild(grain);
    // selección
    this.selRing = new Graphics();
    this.marks.addChild(this.selRing);
    this.cursor = new Graphics();
    this.marks.addChild(this.cursor);
    this.targets = new Graphics();
    this.marks.addChild(this.targets);
    this.units.removeChildren().forEach((c) => c.destroy());
  }

  /** Rejilla → punto de PANTALLA (zoom, desplazamiento y giro). Para anclajes y pruebas. */
  worldToScreenPoint(gx, gy) {
    const p = toScreen(gx, gy);
    let x = p.x;
    let y = p.y;
    if (this.rotated) {
      const nx = -y;
      const ny = x;
      x = nx;
      y = ny;
    }
    return { x: x * this.cam.zoom + this.cam.x, y: y * this.cam.zoom + this.cam.y };
  }

  /** Proyección rejilla → mundo Pixi (la misma que usa el dibujo). */
  screenOf(gx, gy) {
    return toScreen(gx, gy);
  }

  /** Caja de la tierra en coordenadas del mundo (para colocar grano y mar). */
  landBounds() {
    if (this.customBounds) {
      const b = this.customBounds;
      return { ...b, cx: (b.minX + b.maxX) / 2, cy: (b.minY + b.maxY) / 2, w: b.maxX - b.minX, h: b.maxY - b.minY };
    }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const t of this.territories) {
      for (const cell of t.cells) {
        const p = toScreen(cell % GRID, Math.floor(cell / GRID));
        minX = Math.min(minX, p.x - HW);
        maxX = Math.max(maxX, p.x + HW);
        minY = Math.min(minY, p.y - HH);
        maxY = Math.max(maxY, p.y + HH + TILE_DEPTH);
      }
    }
    if (!Number.isFinite(minX)) return { minX: 0, maxX: 1, minY: 0, maxY: 1, cx: 0, cy: 0, w: 1, h: 1 };
    return { minX, maxX, minY, maxY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, w: maxX - minX, h: maxY - minY };
  }

  /**
   * Construye el tablero de un mapa temático usando el MISMO motor de casillas que el mapa del
   * mundo: continentes de verdad, con costa irregular, mar entre ellos y relieve. Antes se
   * pintaban rombos sueltos en una cuadrícula y el resultado parecía un archipiélago de fichas.
   */
  buildThematicWorld(m, def) {
    this.customBounds = null;
    this.thematic = m;
    this.deco?.removeChildren().forEach((c) => c.destroy());
    this.terrain.removeChildren().forEach((c) => c.destroy());
    this.marks.removeChildren().forEach((c) => c.destroy());
    this.thematic = m;
    this.worldData = m;
    // mapas rápidos: casilla -> territorio, igual que en el mapa del mundo
    this.regionOfCell = new Int16Array(m.tiles.length).fill(-1);
    m.territories.forEach((t, r) => t.cells.forEach((c) => (this.regionOfCell[c] = r)));
    this.territories = m.territories;
    this.adjacent = m.adjacency ? m.adjacency.map((arr) => (Array.isArray(arr) ? new Set(arr) : arr)) : regionNeighbors(m.territories);
    // paleta y ambiente según el tema
    const theme = {
      galaxy: { bg: 0x0b1026, bg2: 0x0a0f1f, pal: PALETTES.snow, deco: 'star' },
      middle: { bg: 0x1f3b2c, bg2: 0x0f1f18, pal: PALETTES.meadow, deco: 'tree' },
      asturias: { bg: 0x1b3a4b, bg2: 0x0c1c26, pal: PALETTES.meadow, deco: 'tree' },
    }[def.id] ?? { bg: 0x1f78b4, bg2: 0x0a1220, pal: PALETTES.meadow, deco: 'tree' };
    this.host.style.background = `radial-gradient(120% 85% at 38% 8%, #${theme.bg.toString(16).padStart(6, '0')}, #${theme.bg2.toString(16).padStart(6, '0')})`;

    const rnd = mulberry32((m.seed ?? 1) ^ 0x9e3779b9);
    const water = new Graphics();
    const foam = new Graphics();
    const ground = new Graphics();
    const deco = new Graphics();
    const isLand = (x, y) => x >= 0 && y >= 0 && x < GRID && y < GRID && m.tiles[y * GRID + x].type !== 'water';
    const pal = theme.pal || PALETTES.meadow;

    // Solo se pinta el mar cercano a la costa: si se pinta toda la rejilla, el mapa se ve como
    // un rombo gigante de agua con islas dentro en vez de un mapa.
    const CERCA = 4;
    const cercaDeTierra = new Uint8Array(GRID * GRID);
    {
      let cola = [];
      for (let i = 0; i < m.tiles.length; i++) if (m.tiles[i].type !== 'water') { cercaDeTierra[i] = 1; cola.push(i); }
      for (let paso = 0; paso < CERCA; paso++) {
        const sig = [];
        for (const cur of cola) {
          const x = cur % GRID;
          const y = Math.floor(cur / GRID);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
            const n = ny * GRID + nx;
            if (cercaDeTierra[n]) continue;
            cercaDeTierra[n] = 1;
            sig.push(n);
          }
        }
        cola = sig;
      }
    }
    const pintarAgua = (x, y) => cercaDeTierra[y * GRID + x] === 1;

    // mar, de arriba abajo para respetar la profundidad isométrica
    for (let d = 0; d < GRID * 2; d++)
      for (let x = 0; x < GRID; x++) {
        const y = d - x;
        if (y < 0 || y >= GRID) continue;
        const t = m.tiles[y * GRID + x];
        if (t.type === 'water' && !pintarAgua(x, y)) continue;
        const p = toScreen(x, y);
        if (t.type === 'water') {
          let shallow = false;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (isLand(x + dx, y + dy)) shallow = true;
          const depth = Math.min(1, (m.depthMap?.[y * GRID + x] ?? 0) / 6);
          drawWaterTile(water, p, pal, shallow, rnd(), depth);
        }
      }
    // tierra
    for (let d = 0; d < GRID * 2; d++)
      for (let x = 0; x < GRID; x++) {
        const y = d - x;
        if (y < 0 || y >= GRID) continue;
        const t = m.tiles[y * GRID + x];
        if (t.type === 'water') continue;
        const p = toScreen(x, y);
        drawLandTile(ground, p, pal, t.type, rnd());
        const dado = rnd();
        if (t.type === 'mountain') { if (dado < 0.5) mountain(deco, p, false); }
        else if (t.type === 'forest') { if (dado < 0.4) pine(deco, p, 0.62 + rnd() * 0.18, false); }
        else if (dado < 0.1) tree(deco, p, 0.6 + rnd() * 0.2, false);
      }
    // estrellas en los mapas espaciales
    if (def.id === 'galaxy') {
      for (let i = 0; i < 220; i++) {
        const sx = (rnd() * 2 - 1) * GRID * HW;
        const sy = (rnd() * 2 - 1) * GRID * HH;
        deco.circle(sx, sy, rnd() * 1.1 + 0.3).fill({ color: 0xffffff, alpha: 0.25 + rnd() * 0.5 });
      }
    }
    this.terrain.addChild(water, foam, ground);
    this.deco.removeChildren().forEach((c) => c.destroy());
    this.deco.addChild(deco);
    this.pintarSprites(m);
    // espuma en las costas
    for (let d = 0; d < GRID * 2; d++)
      for (let x = 0; x < GRID; x++) {
        const y = d - x;
        if (y < 0 || y >= GRID) continue;
        if (m.tiles[y * GRID + x].type !== 'water') continue;
        const sides = [isLand(x, y - 1), isLand(x + 1, y), isLand(x, y + 1), isLand(x - 1, y)];
        if (sides.some(Boolean)) drawFoam(foam, toScreen(x, y), sides);
      }

    // tinte por dueño: se pinta la silueta real de cada territorio
    this.tints = this.territories.map((t) => {
      const g = new Graphics();
      for (const cell of t.cells) {
        const p = toScreen(cell % GRID, Math.floor(cell / GRID));
        g.poly(diamond(p.x, p.y)).fill(0xffffff);
      }
      this.marks.addChild(g);
      return g;
    });
    this.marks.removeChildren().forEach((c) => this.marks.addChild(c));

    // acabado: sombras, reflejos y grano
    const bounds = this.landBounds();
    this.seaBg.removeChildren().forEach((c) => c.destroy());
    this.shadowLayer.removeChildren().forEach((c) => c.destroy());
    this.shadowLayer.addChild(buildShadows(m.tiles));
    this.waterFx.build(m.tiles);
    const sunPos = toScreen(2, 2);
    if (this.waterFx.sun) this.waterFx.sun.position.set(sunPos.x, sunPos.y);

    this.selRing = new Graphics();
    this.marks.addChild(this.selRing);
    this.cursor = new Graphics();
    this.marks.addChild(this.cursor);
    this.targets = new Graphics();
    this.marks.addChild(this.targets);
    this.borders = new Graphics();
    this.marks.addChild(this.borders);
    this.units.removeChildren().forEach((c) => c.destroy());

    // adyacencia visual = la del generador (una sola verdad para reglas y dibujo)
    const pairs = [];
    this.territories.forEach((t, r) => {
      for (const nn of this.adjacent[r] ?? []) pairs.push([t.id, this.territories[nn]?.id].filter(Boolean));
    });
    syncAdjacency(pairs.filter((p) => p.length === 2));

    // Encuadre: la caja del TERRENO (no la rejilla completa), para que el mapa ocupe la pantalla.
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        if (m.tiles[y * GRID + x].type === 'water') continue;
        const p = toScreen(x, y);
        minX = Math.min(minX, p.x - HW);
        maxX = Math.max(maxX, p.x + HW);
        minY = Math.min(minY, p.y - HH);
        maxY = Math.max(maxY, p.y + HH + TILE_DEPTH);
      }
    }
    if (Number.isFinite(minX)) {
      const margen = 8;
      this.customBounds = { minX: minX - margen, maxX: maxX + margen, minY: minY - margen - 12, maxY: maxY + margen };
    }
    this.didFit = false;
    this.resize();
  }

  /**
   * Coloca los objetos 3D pre-renderizados sobre el terreno: árboles en los bosques, rocas y
   * arbustos sueltos en el resto. Se usan 8 orientaciones para que no parezca un sello repetido.
   * Si el motor no tiene sprites, no hace nada y el mapa se queda con el dibujo vectorial.
   */
  pintarSprites(w) {
    if (!this.sprites3d || !this.assets?.listo || !w?.tiles) return 0;
    this.sprites3d.removeChildren().forEach((c) => c.destroy());
    const rnd = mulberry32((w.seed ?? 1) ^ 0x51ed270b);
    // La hoja mide 96 px pero el modelo normalizado ocupa ~77 px dentro de ella. Para que un
    // árbol mida ~1,5 casillas de alto (36 px) la escala es 36/77 ≈ 0,47. Con 1,05 (el primer
    // intento) salían árboles de 4 casillas: gigantes y tapando medio mapa.
    const PX_POR_CASILLA = TILE_H; // 24
    const altoArbol = 1.9; // árboles más grandes: de lejos se leen como bosque, no como motas
    const escalaArbol = (altoArbol * PX_POR_CASILLA) / 77;
    const escalaRoca = (0.7 * PX_POR_CASILLA) / 77;
    let puestos = 0;

    for (let i = 0; i < w.tiles.length; i++) {
      const t = w.tiles[i];
      if (!t || t.type === 'water') continue;
      const x = i % GRID;
      const y = Math.floor(i / GRID);
      const p = toScreen(x, y);
      let id = null;
      let escala = escalaArbol;
      const dado = rnd();
      const frio = t.climate === 'snow' || t.climate === 'desert';

      if (t.type === 'forest') {
        // BOSQUES AGRUPADOS (estilo Polytopia): no un árbol por casilla, que de lejos parece
        // suciedad repartida; sino manchas densas. Se dibuja el árbol solo si la casilla está
        // dentro de un grupo (se mira cuántos bosques tiene alrededor).
        let vecinosBosque = 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]]) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
          if (w.tiles[ny * GRID + nx]?.type === 'forest') vecinosBosque += 1;
        }
        // En los mapas temáticos el relieve marca bosque en casi toda la tierra: sin tope, el
        // mapa se vuelve una alfombra verde y no se ven los colores de dueño.
        const tope = w.thematic ? 0.3 : 0.85; // temáticos: bosques señalados, no alfombra
        const densidad = Math.min(tope, vecinosBosque >= 4 ? 0.95 : vecinosBosque >= 2 ? 0.55 : 0.18);
        if (dado < densidad) {
          id = frio ? (rnd() < 0.5 ? 'pine-1' : 'pine-2') : ['tree-1', 'tree-2', 'tree-3', 'tree-4'][Math.floor(rnd() * 4)];
          escala = escalaArbol * (0.9 + rnd() * 0.35);
        }
      } else if (t.type === 'mountain') {
        // montaña: roca grande, y a veces un pino agarrado a la ladera
        if (dado < 0.42) { id = ['rock-1', 'rock-2', 'rock-3'][Math.floor(rnd() * 3)]; escala = escalaRoca * (1 + rnd() * 0.5); }
        else if (dado < 0.5) { id = 'pine-1'; escala = escalaArbol * 0.8; }
      } else if (dado < 0.07) {
        // pradera: algún detalle suelto, muy espaciado
        id = ['bush', 'grass'][Math.floor(rnd() * 2)];
        escala = escalaArbol * 0.5;
      }
      if (!id) continue;
      const tira = this.assets.tira(id, 'base');
      if (!tira) continue;
      const sp = this.assets.instancia(id, 'base', { escala, foto: Math.floor(rnd() * tira.columnas) });
      if (!sp) continue;
      sp.x = p.x;
      sp.y = p.y + 3;
      this.sprites3d.addChild(sp);
      puestos += 1;
    }
    this.sprites3dCount = puestos;
    return puestos;
  }

  /* ------------------------------------------------------------ estado */
  centerOf(r) {
    const t = this.territories[r];
    return toScreen(t.cx, t.cy);
  }

  regionOf(territoryId) {
    return this.territories.findIndex((t) => t.id === territoryId);
  }

  /** Marco de selección. Acepta id de territorio o, si es número, índice de zona. */
  setCursor(id) {
    if (!this.cursor || this.cursor.destroyed) return;
    this.cursor.clear();
    if (id === null || id === undefined) return;
    let r = this.territories.findIndex((t) => t.id === id);
    if (r < 0 && typeof id === 'number' && this.territories[id]) r = id;
    if (r < 0) return;
    const cells = this.territories[r].cells;
    for (const cell of cells) {
      const p = toScreen(cell % GRID, Math.floor(cell / GRID));
      this.cursor.poly(diamond(p.x, p.y)).stroke({ width: 3, color: 0xffe066, alpha: 0.95 });
    }
    if (window.__riskyDebugCursor) {
      console.log('[cursor]', r, 'cells', cells.length, 'geom', this.cursor.geometry?.graphicsData?.length, 'visible', this.cursor.visible, 'alpha', this.cursor.alpha, 'parent', !!this.cursor.parent);
    }
  }

  /** Resalta los territorios atacables (los que el grafo del Risk considera vecinos). */
  setTargets(ids = []) {
    if (!this.targets || this.targets.destroyed) return;
    this.targets.clear();
    for (const id of ids) {
      const r = this.territories.findIndex((t) => t.id === id);
      if (r < 0) continue;
      for (const cell of this.territories[r].cells) {
        const p = toScreen(cell % GRID, Math.floor(cell / GRID));
        this.targets.poly(diamond(p.x, p.y)).fill({ color: 0xff4d4d, alpha: 0.5 });
        this.targets.poly(diamond(p.x, p.y)).stroke({ width: 2.5, color: 0xff2d2d, alpha: 0.95 });
      }
    }
  }

  setState(state, myId) {
    this.state = state;
    this.me = myId;
    this.paintTerritories();
    this.paintUnits();
  }

  ownerColor(ownerId) {
    const p = this.state?.players.find((x) => x.id === ownerId);
    if (!p) return null;
    return COLORS.find((c) => c.id === p.color) ?? COLORS[0];
  }

  paintTerritories() {
    if (!this.state) return;
    if (window.__riskyDebugFog) console.log('[fog] me=', this.me, 'enabled=', fogEnabled(this.state), 'terr=', this.territories.length);
    this.territories.forEach((t, r) => {
      const st = this.state.territories[t.id];
      const oc = st?.owner ? this.ownerColor(st.owner) : null;
      const g = this.tints[r];
      if (oc) {
        // 0,46: el color del dueño se lee pero deja ver árboles, montañas y textura del suelo.
        // Con 0,78 el terreno quedaba tapado por una capa plana de color.
        g.alpha = 0.60;
        g.tint = oc.fill;
      } else {
        // sin dueño: gris cálido neutro (nunca verde, para no confundirse con el bosque)
        g.alpha = 0.50;
        g.tint = 0xb9b2a6;
      }
    });
    this.paintBorders();
    this.paintFog();
    this.paintLabels();
    this.setCursor(this.selector);
  }

  /** Bordes de cada zona para que ningún territorio se confunda con el terreno. */
  /** Garantiza que una capa de `marks` existe y está añadida (tras reconstruir el mapa). */
  ensureLayer(name) {
    if (!this[name] || this[name].destroyed || !this[name].parent) {
      this[name] = new Graphics();
      this.marks.addChild(this[name]);
    }
    return this[name];
  }

  paintBorders() {
    if (!this.regionOfCell || !this.state) return;
    if (!this.borders) {
      this.borders = new Graphics();
      this.marks.addChild(this.borders);
    }
    this.ensureLayer('borders');
    this.borders.clear();
    if (!this.state) return;
    this.territories.forEach((t, r) => {
      const st = this.state.territories[t.id];
      const oc = st?.owner ? this.ownerColor(st.owner) : null;
      const color = oc ? oc.dark : 0x6f6a60;
      for (const cell of t.cells) {
        const x = cell % GRID;
        const y = Math.floor(cell / GRID);
        const p = toScreen(x, y);
        // dibuja sólo los lados que separan de otra región
        const same = (dx, dy) => {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) return false;
          return this.state.territories[this.territories[r].id] && this.regionOfCell[ny * GRID + nx] === r;
        };
        const T = [p.x, p.y - HH];
        const R = [p.x + HW, p.y];
        const B = [p.x, p.y + HH];
        const L = [p.x - HW, p.y];
        if (!same(0, -1)) this.borders.moveTo(...T).lineTo(...R).stroke({ width: 1.6, color, alpha: 0.55 });
        if (!same(1, 0)) this.borders.moveTo(...R).lineTo(...B).stroke({ width: 1.6, color, alpha: 0.55 });
        if (!same(0, 1)) this.borders.moveTo(...B).lineTo(...L).stroke({ width: 1.6, color, alpha: 0.55 });
        if (!same(-1, 0)) this.borders.moveTo(...L).lineTo(...T).stroke({ width: 1.6, color, alpha: 0.55 });
      }
    });
  }

  paintLabels() {
    this.labels.removeChildren().forEach((c) => c.destroy());
    const s = this.state;
    if (!s || s.phase === 'lobby') return;
    for (const t of this.territories) {
      const st = s.territories[t.id];
      if (!st?.owner) continue;
      const p = this.centerOf(this.territories.indexOf(t));
      const oc = this.ownerColor(st.owner);
      const txt = new Text({ text: t.name ?? String(st.troops), style: new TextStyle({ fontSize: 11, fontFamily: 'Baloo 2, system-ui', fontWeight: '800', fill: '#ffffff', stroke: { color: oc?.dark ?? '#1a202c', width: 3 } }) });
      txt.anchor.set(0.5);
      txt.position.set(p.x, p.y - 14);
      txt.rotation = this.rotated ? -Math.PI / 2 : 0;
      txt.resolution = 2;
      this.labels.addChild(txt);
    }
  }

  /**
   * Formación de tropas. Prefiere los soldados 3D pre-renderizados (con su animación) y cae en
   * las fichas vectoriales si el motor de objetos no está disponible. La formación es la misma
   * en ambos casos: hasta 7 figuras en filas escalonadas.
   */
  hacerArmy(territoryId, st, oc) {
    const soldados3d = this.formacion3d(st.troops, oc);
    return soldados3d ?? makeArmy(oc, st.troops);
  }

  /**
   * UNA unidad 3D por territorio, grande y legible, estilo Polytopia.
   *
   * Antes se ponían 3-5 soldados por ejército: con 42 territorios eran ~126 figuritas de 7 px
   * que ensuciaban el mapa y no dejaban leer nada. Una sola figura grande se ve mejor, ocupa
   * menos y se identifica de un vistazo. El número de tropas va encima, con contraste.
   *
   * No se tiñe (el tinte multiplica y convertía al soldado en una silueta roja): el bando se
   * marca con un disco de color bajo los pies.
   */
  formacion3d(troops, oc) {
    if (!this.assets?.listo) return null;
    const tira = this.assets.tira('soldier', 'idle');
    if (!tira) return null;
    const c = new Container();

    // disco de bando bajo los pies: identifica el ejército sin tapar la figura
    const disco = new Graphics();
    disco.ellipse(0, 1, 9, 3.6).fill({ color: oc.fill, alpha: 0.95 });
    disco.ellipse(0, 1, 9, 3.6).stroke({ width: 1, color: oc.dark ?? oc.fill, alpha: 0.95 });
    c.addChild(disco);

    // un único soldado, alto (~30 px): la silueta humana se reconoce
    const sp = new Sprite(tira.frame(0));
    sp.anchor.set(0.5, 1);
    sp.scale.set(30 / 77);
    // se apunta el sprite y su desfase: la animación de reposo se lleva desde tick()
    sp.__idle = { tira, fase: Math.random() * Math.PI * 2, base: sp.y };
    this.__soldadosIdle = this.__soldadosIdle ?? [];
    this.__soldadosIdle.push(sp);
    c.addChild(sp);

    // contador grande con borde: es el dato que se mira al decidir un ataque
    const texto = new Text({
      text: String(troops),
      style: new TextStyle({
        fontFamily: 'system-ui, sans-serif',
        fontSize: 15,
        fontWeight: '900',
        fill: 0xffffff,
        stroke: { color: 0x10202f, width: 4 },
      }),
    });
    texto.anchor.set(0.5, 0.5);
    texto.y = -26;
    c.addChild(texto);

    c.label = 'army3d';
    return c;
  }

  paintUnits() {
    this.units.removeChildren().forEach((c) => c.destroy());
    this.__soldadosIdle = [];
    if (!this.state) return;
    this.armyByTerritory = new Map();
    this.territories.forEach((t, r) => {
      const st = this.state.territories[t.id];
      if (!st?.owner || st.troops <= 0) return;
      const p = this.centerOf(r);
      const oc = this.ownerColor(st.owner);
      // soldados 3D si el motor los tiene; si no, las fichas dibujadas de siempre
      const army = this.hacerArmy(t.id, st, oc);
      if (!army) return;
      army.position.set(p.x, p.y + 4);
      army.scale.set(1.15);
      army.eventMode = 'none';
      this.units.addChild(army);
      this.armyByTerritory.set(t.id, army);
    });
  }

  /** Escenifica un ataque entre dos territorios (sin dados, con tropas moviéndose). */
  async animateClash(fromId, toId, result, opts = {}) {
    // modo rápido (pruebas): se aplica el resultado sin animar
    if (window.__riskyFast) return;
    const rFrom = this.territories.findIndex((t) => t.id === fromId);
    const rTo = this.territories.findIndex((t) => t.id === toId);
    if (rFrom < 0 || rTo < 0 || !this.state) return;
    const a = this.centerOf(rFrom);
    const b = this.centerOf(rTo);
    const from = { x: a.x, y: a.y, color: this.ownerColor(this.state.territories[fromId].owner), troops: this.state.territories[fromId].troops };
    const to = { x: b.x, y: b.y, color: this.ownerColor(this.state.territories[toId].owner), troops: this.state.territories[toId].troops };
    // Asalto con los soldados 3D: el atacante sale de su casilla, cruza y golpea. Si el motor
    // de objetos no está, se usa el combate vectorial de siempre.
    const conSprites = await this.asalto3d(fromId, toId, result, opts);
    if (!conSprites) await playClash(this.fx, from, to, result, opts);
    if (result.conquer) await burst(this.fx, b.x, b.y - 6, 0xffe066, 12);
  }

  /**
   * Asalto con soldados 3D: el atacante marcha hacia el territorio enemigo y golpea (acción
   * `walk` mientras avanza, `attack` al llegar). Devuelve false si no hay sprites disponibles,
   * para que el llamante use el combate vectorial.
   */
  async asalto3d(fromId, toId, result, opts = {}) {
    if (window.__riskyFast) return false;
    if (!this.assets?.listo) return false;
    const tiraWalk = this.assets.tira('soldier', 'walk');
    const tiraAttack = this.assets.tira('soldier', 'attack');
    if (!tiraWalk || !tiraAttack) return false;
    const rFrom = this.territories.findIndex((t) => t.id === fromId);
    const rTo = this.territories.findIndex((t) => t.id === toId);
    if (rFrom < 0 || rTo < 0) return false;
    const a = this.centerOf(rFrom);
    const b = this.centerOf(rTo);
    const dueno = this.state.territories[fromId].owner;
    const oc = this.ownerColor(dueno);

    // el atacante: un soldado que recorre la distancia
    const atacante = new Container();
    const disco = new Graphics();
    disco.ellipse(0, 1, 9, 3.4).fill({ color: oc.fill, alpha: 0.9 });
    atacante.addChild(disco);
    const sp = new Sprite(tiraWalk.frame(0));
    sp.anchor.set(0.5, 1);
    sp.scale.set(30 / 77);
    atacante.addChild(sp);

    const defensor = new Sprite(tiraAttack.frame(0));
    defensor.anchor.set(0.5, 1);
    defensor.scale.set(30 / 77);
    defensor.x = b.x;
    defensor.y = b.y + 4;
    defensor.alpha = 0;

    this.fx.addChild(atacante, defensor);

    const ms = Math.max(380, Math.min(900, opts.ms ?? 620));
    const ease = (t) => t * t * (3 - 2 * t);
    const total = 18;
    const arranque = { x: a.x, y: a.y + 4 };
    const destino = { x: b.x, y: b.y + 4 };

    await new Promise((resolve) => {
      const t0 = performance.now();
      const paso = (now) => {
        if (atacante.destroyed) return resolve();
        const t = Math.min(1, (now - t0) / ms);
        const e = ease(t);
        // marcha
        const foto = Math.floor((now - t0) / 70) % tiraWalk.columnas;
        sp.texture = tiraWalk.frame(foto);
        atacante.x = arranque.x + (destino.x - arranque.x) * e;
        atacante.y = arranque.y + (destino.y - arranque.y) * e;
        // un pequeño salto al avanzar, para que no parezca que patina
        atacante.y -= Math.abs(Math.sin(t * Math.PI * 3)) * 2;

        // el defensor aparece cuando el atacante está cerca
        if (t > 0.55) {
          defensor.alpha = Math.min(1, (t - 0.55) / 0.2);
          const fa = Math.floor((now - t0) / 80) % tiraAttack.columnas;
          defensor.texture = tiraAttack.frame(fa);
        }
        // retroceso al impactar
        if (t > 0.8) {
          const golpe = (t - 0.8) / 0.2;
          defensor.x = b.x + Math.sin(golpe * Math.PI) * 3;
          defensor.y = b.y + 4 - Math.sin(golpe * Math.PI) * 2;
        }
        if (t < 1) requestAnimationFrame(paso);
        else resolve();
      };
      requestAnimationFrame(paso);
    });

    // bajas: el que pierde desaparece con un parpadeo
    await new Promise((resolve) => {
      const t0 = performance.now();
      const dur = 260;
      const paso = (now) => {
        if (atacante.destroyed) return resolve();
        const t = Math.min(1, (now - t0) / dur);
        atacante.alpha = 1 - t;
        defensor.alpha = 1 - t;
        if (t < 1) requestAnimationFrame(paso);
        else resolve();
      };
      requestAnimationFrame(paso);
    });

    atacante.destroy({ children: true });
    defensor.destroy();
    return true;
  }

  /**
   * Pinta la niebla: nubes sobre lo no visible y velo gris sobre lo recordado.
   * Si la partida no tiene niebla activada, no dibuja nada.
   */
  paintFog() {
    this.fogLayer.removeChildren().forEach((c) => c.destroy());
    if (!this.state || !fogEnabled(this.state)) return;
    const me = this.me;
    if (!me) return;
    // memoria persistente por jugador (se guarda en localStorage en la app)
    this.fogMemory = this.fogMemory ?? new Set();
    const nb = (id) => neighborsOfState(id);
    this.fogMemory = rememberVisible(this.state, me, this.fogMemory, nb);
    const st = fogState(this.state, me, this.fogMemory, nb);
    for (const [id, kind] of Object.entries(st)) {
      if (kind === 'clear') continue;
      const r = this.territories.findIndex((t) => t.id === id);
      if (r < 0) continue;
      const t = this.territories[r];
      const g = new Graphics();
      for (const cell of t.cells) {
        const p = toScreen(cell % GRID, Math.floor(cell / GRID));
        if (kind === 'fog') {
          // nube opaca con volumen
          g.poly(diamond(p.x, p.y - 6, 34, 17)).fill({ color: 0xdfe7ee, alpha: 0.94 });
          g.poly(diamond(p.x, p.y - 10, 26, 13)).fill({ color: 0xffffff, alpha: 0.9 });
        } else {
          // recordado: velo suave, se intuye pero no se detalla
          g.poly(diamond(p.x, p.y)).fill({ color: 0x1a365d, alpha: 0.34 });
        }
      }
      this.fogLayer.addChild(g);
    }
  }

  /** Un soldado llega caminando al territorio (refuerzo). Se llama al colocar tropas. */
  async soldierArrives(territoryId, ownerId, count = 1) {
    if (window.__riskyFast) return;
    const r = this.territories.findIndex((t) => t.id === territoryId);
    if (r < 0) return;
    const p = this.centerOf(r);
    // acepta id de jugador o de color
    const oc = this.ownerColor(ownerId) ?? this.ownerColor(this.state?.territories?.[territoryId]?.owner) ?? { fill: 0x3182ce, light: 0x78a6ff, dark: 0x1b3f83 };
    const { makeSoldier } = await import('./soldier.js');
    const n = Math.min(3, Math.max(1, count));
    for (let i = 0; i < n; i++) {
      const s = makeSoldier(oc, { pose: 'march', h: 22 });
      s.position.set(p.x - 26, p.y + 4);
      s.alpha = 0;
      this.fx.addChild(s);
      const t0 = performance.now();
      const step = (now) => {
        if (s.destroyed) return;
        const t = Math.min(1, (now - t0) / 420);
        s.x = p.x - 26 + t * 26;
        s.alpha = Math.min(1, t * 2);
        s.rotation = Math.sin(t * 10) * 0.06;
        if (t < 1) requestAnimationFrame(step);
        else {
          s.rotation = 0;
          // se desvanece al llegar a la formación
          setTimeout(() => {
            if (!s.destroyed) s.destroy();
          }, 220);
        }
      };
      requestAnimationFrame(step);
    }
  }

  /** Celebración de conquista: la zona late con el color del nuevo dueño. */
  async celebrateConquest(territoryId, ownerId) {
    if (window.__riskyFast) return;
    const r = this.territories.findIndex((t) => t.id === territoryId);
    if (r < 0) return;
    const oc = this.ownerColor(ownerId);
    const g = this.tints[r];
    if (!g) return;
    const base = g.alpha;
    const p = this.centerOf(r);
    await new Promise((resolve) => {
      const t0 = performance.now();
      const step = (now) => {
        if (g.destroyed) return resolve();
        const t = Math.min(1, (now - t0) / 700);
        // dos pulsos de brillo
        g.alpha = base + Math.sin(t * Math.PI * 3) * 0.22 * (1 - t);
        if (t < 1) requestAnimationFrame(step);
        else {
          g.alpha = base;
          resolve();
        }
      };
      requestAnimationFrame(step);
    });
    await burst(this.fx, p.x, p.y - 6, oc?.light ? parseInt(oc.light.slice(1), 16) : 0xffe066, 14);
  }

  /* ------------------------------------------------------------ interacción */
  bindInput() {
    const canvas = this.app.canvas;
    const pt = (e) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture?.(e.pointerId);
      this.pointers.set(e.pointerId, pt(e));
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: this.cam.zoom };
        this.drag = null;
      } else {
        this.drag = { ...pt(e), camX: this.cam.x, camY: this.cam.y, moved: 0 };
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      const p = pt(e);
      this.pointers.set(e.pointerId, p);
      if (this.pinch && this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        this.zoomAt(clamp(this.pinch.zoom * (d / this.pinch.d), this.minZoom, this.maxZoom), (a.x + b.x) / 2, (a.y + b.y) / 2);
        return;
      }
      if (this.drag) {
        const dx = p.x - this.drag.x;
        const dy = p.y - this.drag.y;
        this.drag.moved = Math.max(this.drag.moved, Math.hypot(dx, dy));
        this.cam.x = this.drag.camX + dx;
        this.cam.y = this.drag.camY + dy;
      }
    });
    const up = (e) => {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size === 0) this.pinch = null;
      if (this.drag && this.drag.moved < 8) this.tap(pt(e));
      this.drag = null;
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', (e) => {
      this.pointers.delete(e.pointerId);
      this.drag = null;
    });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoomAt(clamp(this.cam.zoom * Math.exp(-e.deltaY * 0.0015), this.minZoom, this.maxZoom), e.offsetX, e.offsetY);
    }, { passive: false });
  }

  screenToTile(sx, sy) {
    let x = (sx - this.cam.x) / this.cam.zoom;
    let y = (sy - this.cam.y) / this.cam.zoom;
    if (this.rotated) {
      const nx = y;
      const ny = -x;
      x = nx;
      y = ny;
    }
    // Inverso de la proyección (x-y, x+y):
    //   x_screen = (gx - gy) * HW  ,  y_screen = (gx + gy) * HH
    // resolviendo: gx = (x/HW + y/HH)/2 , gy = (y/HH - x/HW)/2
    // BUG ARREGLADO: se estaba redondeando el resumen en vez de buscar la casilla cuyo HEXÁGONO
    // contiene el punto. Con rombos colaba; con hexágonos elegía el territorio de al lado, así
    // que al tocar un territorio propio se seleccionaba otro y no se podía atacar.
    const fx = (x / HW + y / HH) / 2;
    const fy = (y / HH - x / HW) / 2;
    let mejor = { x: Math.round(fx), y: Math.round(fy) };
    let mejorDist = Infinity;
    // se buscan las casillas vecinas y se elige la que de verdad contiene el punto
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const gx = Math.round(fx) + dx;
        const gy = Math.round(fy) + dy;
        if (gx < 0 || gy < 0 || gx >= GRID || gy >= GRID) continue;
        const p = toScreen(gx, gy);
        const dxp = x - p.x;
        const dyp = y - p.y;
        // distancia normalizada a la forma del hexágono
        const d = Math.max(Math.abs(dxp) / HW, Math.abs(dyp) / HH + Math.abs(dxp) / (HW * 2));
        if (d < mejorDist) {
          mejorDist = d;
          mejor = { x: gx, y: gy };
        }
      }
    }
    return mejor;
  }

  regionAt(sx, sy) {
    // busca en un pequeño vecindario de casillas (el redondeo del rombo puede caer al lado)
    const t = this.screenToTile(sx, sy);
    for (let r = 0; r < 3; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const x = t.x + dx;
          const y = t.y + dy;
          if (x < 0 || y < 0 || x >= GRID || y >= GRID) continue;
          const reg = this.regionOfCell[y * GRID + x];
          if (reg >= 0) return reg;
        }
      }
    }
    return null;
  }

  tap(p) {
    const r = this.regionAt(p.x, p.y);
    if (r === null) return this.onBackgroundTap?.();
    this.onTerritoryTap?.(this.territories[r]?.id ?? r);
  }

  zoomAt(z, sx, sy) {
    const before = { x: (sx - this.cam.x) / this.cam.zoom, y: (sy - this.cam.y) / this.cam.zoom };
    this.cam.zoom = z;
    this.cam.x = sx - before.x * z;
    this.cam.y = sy - before.y * z;
  }

  /** Fuerza un reencuadre (al empezar partida o cambiar de tamaño). */
  refit() {
    this.didFit = false;
    this.resize();
  }

  /** «Ver todo»: encuadre completo del mapa. */
  fit() {
    this.didFit = false;
    this.fullView = true;
    this.resize();
    this.fullView = false;
  }

  /** Asegura que un territorio está dentro del área visible; si no, desplaza la cámara. */
  ensureVisible(territoryId, margin = 40) {
    const r = this.territories.findIndex((t) => t.id === territoryId);
    if (r < 0) return false;
    const t = this.territories[r];
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    const pt = this.worldToScreenPoint(t.cx, t.cy);
    const top = 84;
    const bottom = h - 116;
    const inside = pt.x > margin && pt.x < w - margin && pt.y > top && pt.y < bottom;
    if (inside) return true;
    this.cam.x += w / 2 - pt.x;
    this.cam.y += (top + bottom) / 2 - pt.y;
    return true;
  }

  /**
   * Centra la vista en el CENTRO DE MI IMPERIO, no en una casilla concreta.
   * Arrancar centrado en un territorio de costa dejaba media pantalla de océano vacío. Lo que
   * el jugador quiere ver al empezar son sus tierras.
   */
  focusEmpire(playerId, zoomFactor = null) {
    if (!this.state) return false;
    const mios = this.territories.filter((t) => this.state.territories[t.id]?.owner === playerId);
    if (!mios.length) return false;
    // centroide en coordenadas de casilla de todos mis territorios
    let sx = 0, sy = 0;
    for (const t of mios) { sx += t.cx; sy += t.cy; }
    const cx = sx / mios.length, cy = sy / mios.length;
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    const base = this.fitInfo?.fitZoom ?? this.cam.zoom;
    const z = zoomFactor === null ? this.cam.zoom : Math.min(this.maxZoom, Math.max(this.minZoom, base * zoomFactor));
    const p = toScreen(cx, cy);
    const arriba = 96;
    const abajo = this.customBounds ? 210 : 150;
    const centroY = arriba + (h - arriba - abajo) / 2;
    this.cam.zoom = z;
    this.cam.x = w / 2 - p.x * z;
    this.cam.y = centroY - p.y * z;
    return true;
  }

  /** Centra la vista en un territorio concreto (arranque en móvil y al empezar turno). */
  focusTerritory(territoryId, zoomFactor = 2.15) {
    const r = this.territories.findIndex((t) => t.id === territoryId);
    if (r < 0) return;
    const t = this.territories[r];
    const p = toScreen(t.cx, t.cy);
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    const base = this.fitInfo?.fitZoom ?? this.cam.zoom;
    const z = Math.min(this.maxZoom, Math.max(this.minZoom, base * zoomFactor));
    this.cam.zoom = z;
    // Se centra en la ZONA JUGABLE, no en la pantalla: arriba está el marcador y abajo el panel
    // de acciones, así que centrar en h/2 dejaba el territorio medio tapado y medio océano
    // ocupando la parte de arriba.
    const arriba = 96;
    const abajo = this.customBounds ? 210 : 150;
    const centroY = arriba + (h - arriba - abajo) / 2;
    this.cam.x = w / 2 - p.x * z;
    this.cam.y = centroY - p.y * z;
  }

  resize() {
    if (!this.ready) return;
    const w = this.host.clientWidth || 800;
    const h = this.host.clientHeight || 600;

    // 1) caja REAL de la tierra en coordenadas de mundo (todas las casillas de todos los territorios)
    const b = this.landBounds();

    // 2) hueco útil: deja sitio al HUD arriba y a la bandeja abajo
    const padX = 18;
    // Hueco real de la interfaz: arriba el marcador, abajo el panel de acciones y los botones.
    // Con los mapas temáticos (que ahora llenan la pantalla) un margen corto dejaba territorios
    // escondidos bajo los botones.
    const padTop = 96;
    const padBottom = this.customBounds ? 210 : 116;
    const availW = Math.max(100, w - padX * 2);
    const availH = Math.max(100, h - padTop - padBottom);

    // 3) en pantallas verticales el mundo (2:1 apaisado) se gira 90° para llenar el alto.
    //    Se mide la caja girada: ancho = alto original, alto = ancho original.
    // Sin giro: la orientación natural (norte arriba) se lee mejor aunque sobre océano.
    // Los mapas temáticos son anchos y la pantalla del móvil es alta: girarlos 90° los hace
    // llenar la pantalla en vez de quedar como una franja diminuta en el centro.
    // Los mapas de casillas son apaisados por construcción (la proyección isométrica da 2:1) y
    // la pantalla del móvil es alta: en vertical se gira el mundo 90° para llenar el hueco en
    // vez de dejar el mapa como una franja diminuta en el centro.
    // NUNCA se gira el mundo: un mapa de lado no se lee, ni el planeta ni los inventados.
    // Para aprovechar la pantalla alta, los mapas temáticos se GENERAN en vertical (ver
    // mapgen-land.js), que es la forma correcta: el mapa nace alto en vez de girarlo después.
    this.rotated = false;
    const boxW = this.rotated ? b.h : b.w;
    const boxH = this.rotated ? b.w : b.h;
    const fitZoom = Math.min(availW / Math.max(1, boxW), availH / Math.max(1, boxH));
    this.minZoom = fitZoom * 0.9;
    this.maxZoom = 3.4;

    // 4) En vertical se arranca ACERCADO (como Polytopia en móvil): se ve tu territorio con
    //    detalle y se panea; «ver todo» vuelve al encuadre completo cuando quieras.
    const portrait = h > w * 1.1;
    void portrait;
    // Mapas temáticos: llenar el hueco manteniendo todo visible. El factor 0,98 evita recortes
    // por el grosor de la casilla y deja un margen mínimo.
    // El mundo es 2:1 y la pantalla del móvil es vertical: el encuadre completo lo deja en una
    // franja con casillas de 4 px, imposibles de tocar. Se garantiza un mínimo legible (casilla
    // de ~14 px) y se deja el resto al paneo; «ver todo» sigue disponible para la vista global.
    // En vertical el mundo NO se muestra entero: 42 territorios en 390 px son 7 px cada uno y no
    // se puede ni tocar. Se arranca con casilla de ~22 px (zoom ~1,1) y el jugador panea; el
    // botón «ver todo» sigue estando para la vista global.
    // Cuidado con la trampa que hubo aquí: el mapa del MUNDO también tiene customBounds (su caja
    // de tierra), así que no basta con mirar customBounds para saber si es temático. Se decide
    // por `this.thematic`, que es el dato bueno.
    const CÓMODO = portrait && !this.thematic ? 22 / TILE_W : 0;
    const zoomIn = this.thematic
      ? fitZoom // temáticos: el mapa entero, que son pequeñas masas y se leen bien
      : Math.max(fitZoom, CÓMODO);
    if (window.__riskyDebugZoom) console.log('[zoom] thematic', this.thematic, 'portrait', portrait, 'fit', fitZoom.toFixed(3), 'comodo', CÓMODO.toFixed(3), 'zoomIn', zoomIn.toFixed(3), 'didFit', this.didFit); // mundo: al menos casilla de 22 px, y se panea
    // al acercar por encima del encuadre completo, el centro de atención es el territorio propio
    this.necesitaCentrar = zoomIn > fitZoom * 1.02;

    if (!this.didFit) {
      this.cam.zoom = zoomIn;
      // con giro, el centro de la tierra (cx,cy) pasa a pantalla como (-cy, cx)
      const cxs = this.rotated ? -b.cy : b.cx;
      const cys = this.rotated ? b.cx : b.cy;
      this.cam.x = w / 2 - cxs * this.cam.zoom;
      this.cam.y = padTop + availH / 2 - cys * this.cam.zoom;
      this.didFit = true;
    }
    this.fitInfo = { fitZoom, box: b, availW, availH };
  }

  /**
   * Animación de reposo de los soldados: avanzan su fotograma de `idle` y respiran (suben y
   * bajan un píxel). Antes estaban congelados en el primer fotograma y parecían recortes
   * pegados al mapa. Cada soldado lleva su propio desfase para que no marchen al unísono.
   */
  animarSoldados(dt) {
    const lista = this.__soldadosIdle;
    if (!lista?.length) return;
    // OJO: el `dt` que llega es deltaTime de Pixi, que va en FRAMES (~1 por fotograma a 60 fps),
    // no en milisegundos. Tratarlo como ms dejaba la animación congelada (la fórmula avanzaba
    // 6/1000 de fotograma por segundo). Se convierte a segundos: 60 unidades = 1 s.
    this.__tiempoSoldados = (this.__tiempoSoldados ?? 0) + dt;
    const seg = this.__tiempoSoldados / 60;
    // ~6 fotogramas por segundo: un idle pausado, no una carrera
    for (const sp of lista) {
      if (sp.destroyed || !sp.__idle) continue;
      const { tira, fase, base } = sp.__idle;
      const foto = Math.floor(seg * 6 + fase) % tira.columnas;
      sp.texture = tira.frame(foto);
      // respiración: medio píxel arriba y abajo
      sp.y = base + Math.sin(seg * 2 + fase) * 0.6;
    }
  }

  tick(dt) {
    this.waterFx?.tick(dt ?? 1);
    this.animarSoldados(dt ?? 1);
    this.world.scale.set(this.cam.zoom);
    this.world.rotation = this.rotated ? Math.PI / 2 : 0;
    this.world.position.set(this.cam.x, this.cam.y);
  }
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ------------------------------------------------------------ decoración */
function pine(g, p, s, snowy = false) {
  const a = snowy ? 0x2b5d4a : 0x2f855a;
  const b = snowy ? 0x1f4a3b : 0x276749;
  const c = snowy ? 0x356d58 : 0x38a169;
  g.rect(p.x - 1.4 * s, p.y - 6 * s, 2.8 * s, 6 * s).fill(0x7b4f2c);
  g.poly([p.x, p.y - 22 * s, p.x - 8 * s, p.y - 4 * s, p.x, p.y - 4 * s]).fill(a);
  g.poly([p.x, p.y - 22 * s, p.x + 8 * s, p.y - 4 * s, p.x, p.y - 4 * s]).fill(b);
  g.poly([p.x, p.y - 27 * s, p.x - 6 * s, p.y - 14 * s, p.x, p.y - 14 * s]).fill(c);
  if (snowy) {
    g.poly([p.x, p.y - 27 * s, p.x - 3 * s, p.y - 19 * s, p.x, p.y - 21 * s]).fill(0xffffff);
    g.poly([p.x, p.y - 27 * s, p.x + 3 * s, p.y - 19 * s, p.x, p.y - 21 * s]).fill(0xdfe9f2);
  }
}

function tree(g, p, s, snowy = false) {
  if (snowy) {
    g.rect(p.x - 1.4 * s, p.y - 5 * s, 2.8 * s, 5 * s).fill(0x6b4423);
    g.circle(p.x - 4 * s, p.y - 11 * s, 6 * s).fill(0x2b5d4a);
    g.circle(p.x + 4 * s, p.y - 10 * s, 5 * s).fill(0x1f4a3b);
    g.circle(p.x, p.y - 15 * s, 5.5 * s).fill(0x356d58);
    return;
  }
  g.rect(p.x - 1.4 * s, p.y - 5 * s, 2.8 * s, 5 * s).fill(0x6b4423);
  g.circle(p.x - 4 * s, p.y - 11 * s, 6 * s).fill(0x3aa845);
  g.circle(p.x + 4 * s, p.y - 10 * s, 5 * s).fill(0x2f8f3a);
  g.circle(p.x, p.y - 15 * s, 5.5 * s).fill(0x4fbb58);
}

function mountain(g, p, snowy = false, s = 0.72) {
  const a = snowy ? 0xa9bccd : 0x7d8a97;
  const b = snowy ? 0x8ea3b7 : 0x5f6b77;
  g.poly([p.x - 14 * s, p.y + 5 * s, p.x, p.y - 18 * s, p.x + 14 * s, p.y + 5 * s]).fill(a);
  g.poly([p.x, p.y - 18 * s, p.x + 14 * s, p.y + 5 * s, p.x, p.y + 5 * s]).fill(b);
  g.poly([p.x - 5 * s, p.y - 5 * s, p.x, p.y - 18 * s, p.x + 4 * s, p.y - 6 * s]).fill(snowy ? 0xe8f1f8 : 0xd7dee6);
}

/** Mar que está a menos de `pasos` casillas de la costa (para no pintar océano vacío sin fin). */
function marCercano(tiles, pasos = 4) {
  const marca = new Uint8Array(tiles.length);
  let cola = [];
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i].type !== 'water') {
      marca[i] = 1;
      cola.push(i);
    }
  }
  for (let paso = 0; paso < pasos; paso++) {
    const sig = [];
    for (const cur of cola) {
      const x = cur % GRID;
      const y = Math.floor(cur / GRID);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
        const n = ny * GRID + nx;
        if (marca[n]) continue;
        marca[n] = 1;
        sig.push(n);
      }
    }
    cola = sig;
  }
  return marca;
}
