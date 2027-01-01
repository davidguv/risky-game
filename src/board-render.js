/* Tablero isométrico con PixiJS, estética Chesstopia:
   mar en rombos animados, isla de tierra low-poly con cara lateral y espuma,
   territorios coloreados por dueño, fichas con número y arbolitos. */
import { Application, Container, Graphics, Sprite, Text, TextStyle, Texture, Assets } from 'pixi.js';
import { LAND, MAP_W, MAP_H } from './world-map.js';
import { TERR_POS } from './terr-pos.js';
import { CONTINENTS, CONTINENT_TERRITORIES, neighbors, territoryName } from './board.js';
import { COLORS } from './rules.js';
import { PALETTE, CONTINENT_TINT, shade, alpha } from './palette.js';
import { parseLandPath, inRing, coastDistance } from './land.js';
import { TILE_DEPTH, fromIso } from './iso.js';
import { iconUrl } from './icons.js';

const RING_D = 22; // grosor del rombo de tierra sobre el mar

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
    this.cam = { x: 0, y: 0, zoom: 0.55 };
    this.drag = null;
    this.pinch = null;
  }

  async mount() {
    await this.app.init({
      backgroundAlpha: 0,
      antialias: true,
      resolution: Math.min(2.5, window.devicePixelRatio || 1),
      autoDensity: true,
      resizeTo: this.host,
      powerPreference: 'high-performance',
    });
    this.host.appendChild(this.app.canvas);
    this.app.canvas.style.touchAction = 'none';
    this.world = new Container();
    this.app.stage.addChild(this.world);
    this.seaLayer = new Container();
    this.landLayer = new Container();
    this.terLayer = new Container();
    this.decoLayer = new Container();
    this.edgeLayer = new Container();
    this.unitLayer = new Container();
    this.labelLayer = new Container();
    this.fxLayer = new Container();
    this.world.addChild(this.seaLayer, this.landLayer, this.terLayer, this.decoLayer, this.edgeLayer, this.unitLayer, this.labelLayer, this.fxLayer);
    this.buildStatic();
    this.bindInput();
    this.ready = true;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.app.ticker.add((t) => this.tick(t.deltaTime));
    return this;
  }

  /* ------------------------------------------------------------ geometría */
  /** mundo (0..1000,0..500) → pantalla isométrica dentro del mundo de Pixi */
  project(wx, wy) {
    const u = wx * 2;
    const v = wy * 2;
    return { x: (u - v) * 0.48, y: (u + v) * 0.24 };
  }

  unproject(px, py) {
    const a = px / 0.48;
    const b = py / 0.24;
    const u = (a + b) / 2;
    const v = (b - a) / 2;
    return { x: u / 2, y: v / 2 };
  }

  buildStatic() {
    while (this.seaLayer.children.length) this.seaLayer.removeChildAt(0);
    while (this.landLayer.children.length) this.landLayer.removeChildAt(0);

    // Mar: rectángulo con degradado en rombos (más oscuro en las esquinas)
    const sea = new Graphics();
    const corners = [this.project(-60, -30), this.project(MAP_W + 60, -30), this.project(MAP_W + 60, MAP_H + 30), this.project(-60, MAP_H + 30)];
    sea.poly(corners.flatMap((c) => [c.x, c.y])).fill(PALETTE.seaDeep);
    const inner = [this.project(-20, 10), this.project(MAP_W + 20, 10), this.project(MAP_W + 20, MAP_H - 4), this.project(-20, MAP_H - 4)];
    sea.poly(inner.flatMap((c) => [c.x, c.y])).fill(PALETTE.sea);
    this.seaLayer.addChild(sea);

    // olas decorativas
    this.waves = [];
    for (let i = 0; i < 90; i++) {
      const wx = (i * 137.5) % MAP_W;
      const wy = ((i * 71.3) % MAP_H) * 0.92 + 6;
      const p = this.project(wx, wy);
      const g = new Graphics();
      g.moveTo(-12, 0).quadraticCurveTo(-6, -4, 0, 0).quadraticCurveTo(6, 4, 12, 0).stroke({ width: 2, color: 0xffffff, alpha: 0.22 });
      g.position.set(p.x, p.y);
      g.phase = Math.random() * Math.PI * 2;
      this.seaLayer.addChild(g);
      this.waves.push(g);
    }

    // Isla: misma silueta de Natural Earth que el resto del proyecto
    this.rings = parseLandPath(LAND);
    this.landGraphics = [];
    for (const ring of this.rings) {
      const pts = ring.map(([x, y]) => this.project(x, y));
      const screenRing = pts.map((p) => [p.x, p.y]);
      const g = new Graphics();
      // cara lateral de la isla (el "grosor" del terreno, como en Chesstopia)
      const face = new Graphics();
      face.poly(screenRing.flatMap(([x, y]) => [x, y + TILE_DEPTH])).fill(PALETTE.landDark);
      this.landLayer.addChild(face);
      this.islandFaces = this.islandFaces || [];
      this.islandFaces.push({ face, ring: screenRing });
      // espuma de costa
      const foam = new Graphics();
      foam.poly(screenRing.flatMap(([x, y]) => [x, y + 2])).fill({ color: PALETTE.seaFoam, alpha: 0.55 });
      this.landLayer.addChild(foam);
      // tierra con un lavado claro para que el territorio se lea al colorear encima
      g.poly(screenRing.flatMap(([x, y]) => [x, y])).fill(PALETTE.land);
      this.landLayer.addChild(g);
      this.landGraphics.push({ g, ring: screenRing, src: screenRing });
    }

    // Manchas de terreno por continente (más legibles en móvil que un solo color)
    const tintLayer = new Graphics();
    for (const c of Object.keys(CONTINENTS)) {
      const ids = CONTINENT_TERRITORIES[c];
      let cx = 0;
      let cy = 0;
      for (const id of ids) {
        cx += TERR_POS[id][0];
        cy += TERR_POS[id][1];
      }
      cx /= ids.length;
      cy /= ids.length;
      const p = this.project(cx, cy);
      tintLayer.circle(p.x, p.y, 105).fill({ color: CONTINENT_TINT[c], alpha: 0.13 });
    }
    this.landLayer.addChild(tintLayer);

    // El mar vuelve encima de las caras laterales: así el canto de la isla nunca se ve cruzando el océano.
    this.buildSeaMask();
    this.buildIslandEdge();

    this.buildTerritoryOverlays();
  }

  /** Redibuja el mar por encima de las caras laterales (reutiliza el mar ya dibujado). */
  buildSeaMask() {
    // El mar se redibuja por encima de las caras laterales de la isla, con un agujero para la tierra.
    // Sin máscara: se pintan los cuatro lados alrededor de la tierra, que es lo que se ve.
    const sea = new Graphics();
    const T = this.project(0, -40);
    const R = this.project(MAP_W + 60, -40);
    const B = this.project(MAP_W + 60, MAP_H + 40);
    const L = this.project(0, MAP_H + 40);
    const band = (a, b) => {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const nx = -dy;
      const ny = dx;
      const len = Math.hypot(nx, ny) || 1;
      const k = 3000 / len;
      const o1 = { x: a.x + nx * k, y: a.y + ny * k };
      const o2 = { x: b.x + nx * k, y: b.y + ny * k };
      sea.poly([a.x, a.y, b.x, b.y, o2.x, o2.y, o1.x, o1.y]).fill(PALETTE.sea);
    };
    // dos pasadas: una hacia fuera en cada sentido, para cubrir cualquier ángulo de cámara
    for (const [a, b] of [
      [T, R],
      [R, B],
      [B, L],
      [L, T],
      [R, T],
      [B, R],
      [L, B],
      [T, L],
    ])
      band(a, b);
    this.seaLayer.addChild(sea);
    this.seaOverlay = sea;
  }

  /** Cada territorio: máscara de tierra recortada + cuña de Voronoi a su alrededor. */
  /** Canto ilustrado de la costa: línea oscura siguiendo el borde de la tierra. */
  buildIslandEdge() {
    const edge = new Graphics();
    for (const ring of this.rings) {
      const pts = ring.map(([x, y]) => this.project(x, y));
      if (pts.length < 3) continue;
      edge.poly(pts.flatMap((p) => [p.x, p.y])).stroke({ width: 4, color: PALETTE.landEdge, alpha: 0.8, join: 'round' });
    }
    this.landLayer.addChild(edge);
    this.islandEdge = edge;
  }

  buildTerritoryOverlays() {
    while (this.terLayer.children.length) this.terLayer.removeChildAt(0);
    this.territories = new Map();
    const ents = Object.keys(TERR_POS);
    const pcs = ents.map((id) => {
      const p = this.project(TERR_POS[id][0], TERR_POS[id][1]);
      return { id, x: p.x, y: p.y };
    });
    this.territoryPoints = pcs;

    for (const e of pcs) {
      const cont = new Container();
      const shadeG = new Graphics();
      // polígono de Voronoi recortado a un radio de vecindad
      const cell = voronoiCell(e, pcs);
      shadeG.poly(cell.flatMap(([x, y]) => [x, y])).fill({ color: 0xffffff, alpha: 0.001 });
      const tint = new Graphics();
      tint.poly(cell.flatMap(([x, y]) => [x, y])).fill(0xffffff);
      tint.alpha = 0.42;
      const maskG = new Graphics();
      for (const ring of this.rings) {
        const pts = ring.map(([x, y]) => this.project(x, y));
        maskG.poly(pts.flatMap((p) => [p.x, p.y])).fill(0xffffff);
      }
      cont.addChild(shadeG, tint, maskG);
      tint.mask = maskG;
      this.terLayer.addChild(cont);
      this.territories.set(e.id, { container: cont, tint, cell, center: e });
      // marca de selección: propia capa por territorio, encima del tinte
      const ring = new Graphics();
      this.terLayer.addChild(ring);
      this.territories.get(e.id).ring = ring;
    }

    // etiquetas de continente (bonus) y decoración
    while (this.decoLayer.children.length) this.decoLayer.removeChildAt(0);
    this.buildDecorations();
  }

  buildDecorations() {
    for (const e of this.territoryPoints) {
      const items = decorationsFor(e.id);
      for (const it of items) {
        const g = new Graphics();
        drawDeco(g, it);
        g.position.set(e.x + it.dx, e.y + it.dy);
        this.decoLayer.addChild(g);
      }
    }
  }

  /* ------------------------------------------------------------ estado */
  setState(state, myId) {
    const phaseChanged = this.state?.phase !== state.phase;
    this.state = state;
    this.me = myId;
    if (phaseChanged) this.labelsPainted = false;
    this.paintTerritories();
    this.paintUnits();
    this.paintEdges();
  }

  territoryKey(t) {
    for (const [id, v] of this.territories) if (v === t) return id;
    return null;
  }

  ownerColor(ownerId) {
    const p = this.state?.players.find((x) => x.id === ownerId);
    if (!p) return null;
    return COLORS.find((c) => c.id === p.color) ?? COLORS[0];
  }

  colorFor(id) {
    const t = this.state?.territories?.[id];
    if (t?.owner) return this.ownerColor(t.owner).fill;
    return CONTINENT_TINT[this.state?.territories?.[id]?.continent ?? 'NA'] ?? PALETTE.land;
  }

  paintTerritories() {
    if (!this.state) return;
    for (const [id, t] of this.territories) {
      const st = this.state.territories[id];
      let col = PALETTE.land;
      if (st?.owner) {
        const oc = this.ownerColor(st.owner);
        col = oc ? oc.fill : PALETTE.land;
      } else {
        const cont = territoryOwnerless[id] ?? nearestContinent(id);
        col = CONTINENT_TINT[cont];
      }
      t.tint.tint = col;
      const sel = this.selector === id;
      t.tint.alpha = sel ? 0.8 : 0.5;
    }
    for (const [, t] of this.territories) {
      if (!t.ring) continue;
      if (this.selector === this.territoryKey(t)) {
        t.ring.clear();
        const c = t.center;
        t.ring.poly([c.x, c.y - 34, c.x + 40, c.y + 6, c.x, c.y + 46, c.x - 40, c.y + 6]).stroke({ width: 5, color: 0xffffff, alpha: 0.95, join: 'round' });
        t.ring.poly([c.x, c.y - 34, c.x + 40, c.y + 6, c.x, c.y + 46, c.x - 40, c.y + 6]).stroke({ width: 2.5, color: 0x1a202c, alpha: 0.5, join: 'round' });
        t.ring.alpha = 1;
      } else t.ring.alpha = 0;
    }
    if (!this.labelsPainted) {
      this.paintLabels();
      this.labelsPainted = true;
    }
  }

  paintEdges() {
    // Solo se dibujan las conexiones entre territorios del MISMO dueño: así se ve cada imperio
    // como una masa y no aparecen líneas cruzando océanos entre continentes distintos.
    if (this.edgeGraphics) {
      this.edgeGraphics.destroy();
      this.edgeGraphics = null;
    }
    if (!this.state) return;
    const g = new Graphics();
    const seen = new Set();
    for (const [a] of this.territories) {
      for (const b of neighbors(a)) {
        const key = [a, b].sort().join('|');
        if (seen.has(key)) continue;
        seen.add(key);
        const ta = this.state.territories[a];
        const tb = this.state.territories[b];
        if (!ta?.owner || ta.owner !== tb?.owner) continue;
        const A = this.territories.get(a).center;
        const B = this.territories.get(b).center;
        const oc = this.ownerColor(ta.owner);
        g.moveTo(A.x, A.y).lineTo(B.x, B.y).stroke({ width: 3, color: oc?.dark ?? 0x000000, alpha: 0.55 });
      }
    }
    this.edgeLayer.addChild(g);
    this.edgeGraphics = g;
  }

  paintLabels() {
    // nombre + continente bajo cada capital
    if (this.labelLayer.children.length) this.labelLayer.removeChildAt(0);
    if (!this.terLatest) this.terLatest = [];
    for (const t of this.terLatest) t.destroy?.();
    if (this.state?.phase === 'lobby' && !this.showNames) return;
    for (const [id, ter] of this.territories) {
      const txt = new Text({
        text: territoryName(id),
        style: new TextStyle({ fontFamily: 'Nunito, system-ui, sans-serif', fontSize: 10, fontWeight: '700', fill: '#ffffff', stroke: { color: '#1a202c', width: 3 }, align: 'center' }),
      });
      txt.anchor.set(0.5);
      txt.alpha = 0.85;
      txt.position.set(ter.center.x, ter.center.y + 18);
      txt.resolution = 2;
      this.labelLayer.addChild(txt);
      this.terLatest.push(txt);
    }
  }

  paintUnits() {
    while (this.unitLayer.children.length) this.unitLayer.removeChildAt(0);
    if (!this.state) return;
    for (const [id, ter] of this.territories) {
      const st = this.state.territories[id];
      if (!st?.owner || st.troops <= 0) continue;
      const oc = this.ownerColor(st.owner);
      const c = ter.center;
      const u = new Container();
      u.position.set(c.x, c.y);
      const shadow = new Graphics();
      shadow.ellipse(0, 9, 15, 6).fill({ color: 0x0b1a2a, alpha: 0.18 });
      const flag = new Graphics();
      // ficha: banderín con el color del ejército y el número dentro
      flag.poly([-15, -4, 15, -4, 13, -22, -13, -22]).fill(oc.dark);
      flag.poly([-15, -4, 15, -4, 13, -22, -13, -22]).stroke({ width: 2.5, color: oc.light, alpha: 0.9 });
      flag.poly([-13, -22, 13, -22, 13, -18, -13, -18]).fill(oc.light);
      flag.rect(-1.6, -30, 3.2, 9).fill('#5a3a1d');
      flag.circle(0, -31, 3.4).fill('#f6c92e');
      const txt = new Text({
        text: String(st.troops),
        style: new TextStyle({ fontFamily: 'Nunito, system-ui, sans-serif', fontSize: 13, fontWeight: '800', fill: '#ffffff', stroke: { color: oc.dark, width: 2.5 } }),
      });
      txt.anchor.set(0.5);
      txt.position.set(0, -13);
      txt.resolution = 2;
      u.addChild(shadow, flag, txt);
      u.scale.set(0.92);
      this.unitLayer.addChild(u);
    }
  }

  /* ------------------------------------------------------------ interacción */
  bindInput() {
    const canvas = this.app.canvas;
    const pt = (e) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    let lastTap = 0;
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture?.(e.pointerId);
      if (this.pointers?.length) this.pointers.set(e.pointerId, pt(e));
      else this.pointers = new Map([[e.pointerId, pt(e)]]);
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: this.cam.zoom };
        this.drag = null;
      } else {
        this.drag = { ...pt(e), camX: this.cam.x, camY: this.cam.y, moved: 0 };
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.pointers?.has(e.pointerId)) return;
      const p = pt(e);
      this.pointers.set(e.pointerId, p);
      if (this.pinch && this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const z = clamp(this.pinch.zoom * (d / this.pinch.d), this.minZoom, this.maxZoom);
        this.zoomToScreen(z, (a.x + b.x) / 2, (a.y + b.y) / 2);
        return;
      }
      if (this.drag) {
        const dx = p.x - this.drag.x;
        const dy = p.y - this.drag.y;
        this.drag.moved = Math.max(this.drag.moved, Math.hypot(dx, dy));
        this.cam.x = this.drag.camX + dx;
        this.cam.y = this.drag.camY + dy;
        this.clampCam();
      }
    });
    const up = (e) => {
      if (!this.pointers) return;
      this.pointers.delete(e.pointerId);
      if (this.pointers.size === 0) this.pinch = null;
      if (this.pointers.size === 1) {
        const [a] = [...this.pointers.values()];
        this.drag = { ...a, camX: this.cam.x, camY: this.cam.y, moved: 99 };
        return;
      }
      if (this.drag && this.drag.moved < 8) {
        const now = performance.now();
        if (now - lastTap < 320) {
          this.zoomToScreen(this.cam.zoom * 1.7, e.offsetX, e.offsetY);
          lastTap = 0;
        } else {
          this.tap(pt(e));
          lastTap = now;
        }
      }
      this.drag = null;
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', (e) => {
      this.pointers?.delete(e.pointerId);
      this.drag = null;
    });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const k = Math.exp(-e.deltaY * 0.0015);
      this.zoomToScreen(clamp(this.cam.zoom * k, this.minZoom, this.maxZoom), e.offsetX, e.offsetY);
    }, { passive: false });
  }

  tap(p) {
    const world = this.screenToWorld(p.x, p.y);
    const id = this.nearestTerritory(world.x, world.y);
    if (id) this.onTerritoryTap?.(id);
    else this.onBackgroundTap?.();
  }

  screenToWorld(sx, sy) {
    const x = (sx - this.cam.x) / this.cam.zoom;
    const y = (sy - this.cam.y) / this.cam.zoom;
    const r = this.unproject(x, y);
    return r;
  }

  nearestTerritory(wx, wy) {
    if (!this.territoryPoints.length) return null;
    let best = null;
    let bd = Infinity;
    for (const p of this.territoryPoints) {
      const rp = TERR_POS[p.id];
      const d = (rp[0] - wx) ** 2 + (rp[1] - wy) ** 2;
      if (d < bd) {
        bd = d;
        best = p.id;
      }
    }
    return best;
  }

  zoomToScreen(z, sx, sy) {
    const before = this.screenToWorld(sx, sy);
    this.cam.zoom = z;
    const p = this.project(before.x, before.y);
    this.cam.x = sx - p.x * z;
    this.cam.y = sy - p.y * z;
    this.clampCam();
  }

  clampCam() {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    const z = this.cam.zoom;
    // dejar siempre algo de mapa en pantalla
    const minX = -2600 * z;
    const maxX = w + 600 * z;
    this.cam.x = clamp(this.cam.x, minX - 1200, maxX);
    this.cam.y = clamp(this.cam.y, -2400 * z, h + 1200 * z);
    void z;
  }

  resize() {
    if (!this.ready) return;
    const w = this.host.clientWidth || 800;
    const h = this.host.clientHeight || 600;
    this.minZoom = Math.max(0.32, Math.min(w / 1500, h / 1100));
    this.maxZoom = 2.4;
    this.cam.zoom = Math.max(this.cam.zoom, this.minZoom);
    // encuadre inicial: centrar la masa de tierra proyectada
    if (!this.didFit) {
      const a = this.project(120, -40);
      const b = this.project(MAP_W - 60, MAP_H + 10);
      const cx = (a.x + b.x) / 2;
      const cy = (a.y + b.y) / 2;
      const zoom = Math.min(w / (b.x - a.x), h / (b.y - a.y)) * 1.02;
      this.cam.zoom = clamp(zoom, this.minZoom, 0.95);
      this.cam.x = w / 2 - cx * this.cam.zoom;
      this.cam.y = h / 2 - cy * this.cam.zoom;
      this.didFit = true;
    }
  }

  fit() {
    this.didFit = false;
    this.resize();
  }

  /** Centra el mapa en un territorio con animación corta. */
  focus(id) {
    const p = this.territories.get(id);
    if (!p) return;
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    const z = Math.max(this.cam.zoom, 0.75);
    this.animCam = { x: w / 2 - p.center.x * z, y: h / 2 - p.center.y * z, zoom: z, t: 0 };
  }

  tick(dt) {
    const t = performance.now() / 1000;
    for (const w of this.waves) w.y += Math.sin(t * 1.3 + w.phase) * 0.02;
    if (this.animCam) {
      const a = this.animCam;
      a.t += dt * 0.08;
      const k = Math.min(1, a.t);
      const e = 1 - (1 - k) ** 3;
      const nz = this.cam.zoom + (a.zoom - this.cam.zoom) * e;
      const nx = this.cam.x + (a.x - this.cam.x) * e;
      const ny = this.cam.y + (a.y - this.cam.y) * e;
      this.cam.zoom = nz;
      this.cam.x = nx;
      this.cam.y = ny;
      if (k >= 1) this.animCam = null;
    }
    this.world.scale.set(this.cam.zoom);
    this.world.position.set(this.cam.x, this.cam.y);
  }
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const territoryOwnerless = {};

function nearestContinent(id) {
  const cont = CONTINENT_TERRITORIES;
  let best = 'NA';
  let bd = Infinity;
  const p = TERR_POS[id];
  for (const c of Object.keys(cont)) {
    const cx = cont[c].reduce((s, x) => s + TERR_POS[x][0], 0) / cont[c].length;
    const cy = cont[c].reduce((s, x) => s + TERR_POS[x][1], 0) / cont[c].length;
    const d = (cx - p[0]) ** 2 + (cy - p[1]) ** 2;
    if (d < bd) {
      bd = d;
      best = c;
    }
  }
  return best;
}

/** Celdas de Voronoi recortadas a un radio máximo (para no tapar el mundo entero). */
function voronoiCell(pt, pts, maxR = 92) {
  // empezamos con un hexágono grande alrededor del punto y lo recortamos con cada mediatriz
  const cell = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    cell.push([pt.x + Math.cos(a) * maxR * 1.6, pt.y + Math.sin(a) * maxR * 1.6]);
  }
  for (const q of pts) {
    if (q === pt) continue;
    const mx = (pt.x + q.x) / 2;
    const my = (pt.y + q.y) / 2;
    const nx = q.x - pt.x;
    const ny = q.y - pt.y;
    // recorta el polígono al semiplano n·(p-m) <= 0
    const out = [];
    for (let i = 0; i < cell.length; i++) {
      const A = cell[i];
      const B = cell[(i + 1) % cell.length];
      const da = nx * (A[0] - mx) + ny * (A[1] - my);
      const db = nx * (B[0] - mx) + ny * (B[1] - my);
      if (da <= 0) out.push(A);
      if ((da <= 0) !== (db <= 0)) {
        const t = da / (da - db);
        out.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]);
      }
    }
    cell.length = 0;
    cell.push(...out);
    if (!cell.length) break;
  }
  // limita el radio: intersección con un rombo de radio maxR (forma de casilla iso)
  const clipped = [];
  for (let i = 0; i < cell.length; i++) {
    const A = cell[i];
    const B = cell[(i + 1) % cell.length];
    clipped.push(A);
    const insideA = Math.abs(A[0] - pt.x) + Math.abs(A[1] - pt.y) * 2 <= maxR * 2;
    if (!insideA) {
      // empuja el punto hacia el centro
      const k = maxR / Math.max(1e-3, Math.abs(A[0] - pt.x) + Math.abs(A[1] - pt.y) * 2 / 1);
      clipped.push([pt.x + (A[0] - pt.x) * Math.min(1, k), pt.y + (A[1] - pt.y) * Math.min(1, k)]);
    }
  }
  return clipped.length > 2 ? clipped : cell;
}

/* ------------------------------------------------------------ decoración */
const DECO_CACHE = new Map();
function decorationsFor(id) {
  if (DECO_CACHE.has(id)) return DECO_CACHE.get(id);
  let h = 7;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  const rnd = () => {
    h = (h * 1103515245 + 12345) & 0x7fffffff;
    return h / 0x7fffffff;
  };
  const items = [];
  const n = 4 + Math.floor(rnd() * 3);
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 14 + rnd() * 26;
    items.push({
      type: rnd() > 0.72 ? 'mountain' : rnd() > 0.4 ? 'pine' : 'tree',
      dx: Math.cos(a) * r * 1.4,
      dy: Math.sin(a) * r * 0.6 - 8,
      s: 0.7 + rnd() * 0.5,
    });
  }
  DECO_CACHE.set(id, items);
  return items;
}

function drawDeco(g, it) {
  const s = it.s;
  if (it.type === 'mountain') {
    g.poly([-9 * s, 4 * s, 0, -12 * s, 9 * s, 4 * s]).fill('#8d99a6');
    g.poly([0, -12 * s, 9 * s, 4 * s, 0, 4 * s]).fill('#6b7885');
    g.poly([-4 * s, -3 * s, 0, -12 * s, 3 * s, -4 * s]).fill('#ffffff');
  } else if (it.type === 'pine') {
    g.rect(-1.2 * s, -1 * s, 2.4 * s, 5 * s).fill('#7b4f2c');
    g.poly([0, -16 * s, -7 * s, -1 * s, 0, -1 * s]).fill('#2f855a');
    g.poly([0, -16 * s, 7 * s, -1 * s, 0, -1 * s]).fill('#276749');
  } else {
    g.rect(-1.2 * s, -3 * s, 2.4 * s, 6 * s).fill('#6b4423');
    g.circle(-3 * s, -7 * s, 5 * s).fill('#3aa845');
    g.circle(3 * s, -6 * s, 4.4 * s).fill('#2f8f3a');
    g.circle(0, -10 * s, 4.6 * s).fill('#4fbb58');
  }
}
