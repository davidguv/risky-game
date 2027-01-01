/* Soldados low-poly con proporciones humanas: cabeza, cuello, torso con cinturón, brazos
   articulados, piernas con botas, casco con visera, capa y escudo con emblema del ejército.
   Se dibujan de frente y ligeramente de tres cuartos, con luz desde la izquierda (igual que
   el resto del mapa) y sombra propia. */
import { Container, Graphics, Text, TextStyle } from 'pixi.js';

const SKIN = 0xf0c49a;
const SKIN_SH = 0xd0a077;
const METAL = 0xd7dee6;
const METAL_SH = 0x9aa7b4;
const LEATHER = 0x6b4a2a;
const BOOT = 0x3d2a1a;

/**
 * Soldado de frente. `h` = altura en píxeles (por defecto 26). `pose`: idle | march | attack | hurt.
 * `emblem` dibuja una forma distinta en el escudo para distinguir ejércitos.
 */
export function makeSoldier(color, { pose = 'idle', h = 26, emblem = 0 } = {}) {
  const s = h / 26; // factor de escala respecto al dibujo base
  const g = new Graphics();
  const dark = color.dark;
  const light = color.light;
  const base = color.fill;

  const P = (arr) => arr.map(([x, y]) => [x * s, y * s]).flat();
  const poly = (pts, fill) => g.poly(P(pts)).fill(fill);

  // sombra en el suelo (elipse aplastada)
  g.ellipse(0, 1.5 * s, 8 * s, 2.8 * s).fill({ color: 0x0b1a2a, alpha: 0.26 });

  // piernas: dos columnas con rodilla marcada y botas
  const step = pose === 'march' ? 1.6 : pose === 'attack' ? 1.1 : 0;
  g.rect(-3.2 * s, -9 * s, 2.6 * s, 7 * s).fill(dark);
  g.rect(-3.4 * s, -3.2 * s, 3.0 * s, 3.2 * s).fill(BOOT);
  g.rect(0.6 * s + step * s, -9 * s, 2.6 * s, 7 * s).fill(dark);
  g.rect(0.4 * s + step * s, -3.2 * s, 3.0 * s, 3.2 * s).fill(BOOT);

  // torso: pecho ancho, cintura estrecha, con cinturón
  poly([[-4.2, -17.5], [4.2, -17.5], [3.4, -11.5], [2.6, -9], [-2.6, -9], [-3.4, -11.5]], base);
  // mitad derecha en sombra (luz desde la izquierda)
  poly([[0, -17.5], [4.2, -17.5], [3.4, -11.5], [2.6, -9], [0, -9]], dark);
  // correaje cruzado y cinturón
  poly([[-3.8, -16.4], [-2.6, -17.2], [3.6, -11.6], [3.2, -10.4]], LEATHER);
  g.rect(-2.8 * s, -9.6 * s, 5.6 * s, 1.7 * s).fill(LEATHER);
  g.rect(-0.9 * s, -9.6 * s, 1.8 * s, 1.7 * s).fill(0xf6c92e);

  // cuello y cabeza
  g.rect(-1.1 * s, -19.2 * s, 2.2 * s, 2 * s).fill(SKIN_SH);
  g.circle(0, -21.2 * s, 3.1 * s).fill(SKIN);
  g.poly(P([[-3.1, -21.2], [-2.4, -22.6], [0, -23.4], [2.4, -22.6], [3.1, -21.2], [0.5, -21.2]])).fill(SKIN_SH);
  // ojos (dos puntos, dan sensación de cara)
  g.circle(-1.0 * s, -21.4 * s, 0.42 * s).fill(0x2b2118);
  g.circle(1.0 * s, -21.4 * s, 0.42 * s).fill(0x2b2118);
  // casco con visera y cresta del color del ejército
  poly([[-3.5, -21.8], [-3.1, -24.6], [0, -26.2], [3.1, -24.6], [3.5, -21.8], [2.2, -22.4], [0, -22.9], [-2.2, -22.4]], METAL);
  poly([[0, -26.2], [3.1, -24.6], [3.5, -21.8], [2.2, -22.4], [0, -22.9]], METAL_SH);
  poly([[-3.4, -24.2], [-1.6, -25.4], [0, -26.2], [1.6, -25.4], [3.4, -24.2], [1.8, -24.6], [0, -24.9], [-1.8, -24.6]], base);
  // visera
  g.rect(-1.8 * s, -22.3 * s, 3.6 * s, 0.9 * s).fill(METAL_SH);

  // capa a la espalda (asoma por la izquierda)
  poly([[-4.0, -17.2], [-6.6, -15.6], [-6.0, -8.6], [-3.6, -9.2], [-3.6, -16.4]], dark);

  // escudo con emblema, al frente
  const shieldX = 3.9;
  poly([[shieldX - 1.6, -17.2], [shieldX + 2.6, -16.2], [shieldX + 2.6, -10.2], [shieldX + 0.5, -8.4], [shieldX - 1.6, -9.6]], base);
  poly([[shieldX + 0.5, -17.0], [shieldX + 2.6, -16.2], [shieldX + 2.6, -10.2], [shieldX + 0.5, -8.4]], dark);
  // emblema distinto por ejército
  if (emblem % 3 === 0) g.circle(shieldX + 0.6 * s, -12.6 * s, 1.1 * s).fill(light);
  else if (emblem % 3 === 1) poly([[shieldX + 0.6, -14.2], [shieldX + 2.0, -12.6], [shieldX + 0.6, -11.0], [shieldX - 0.8, -12.6]], light);
  else g.rect((shieldX - 0.1) * s, -13.9 * s, 1.6 * s, 1.4 * s).fill(light);

  // brazo y arma
  if (pose === 'attack') {
    // lanza en alto, brazo extendido
    poly([[2.2, -16.2], [4.0, -17.2], [8.6, -25.4], [7.4, -26.2]], 0x8d5b2a);
    poly([[8.6, -25.4], [7.4, -26.2], [8.0, -29.4]], METAL);
    g.rect(1.4 * s, -16.4 * s, 2.4 * s, 4.8 * s).fill(SKIN_SH);
    g.circle(2.4 * s, -17.4 * s, 1.1 * s).fill(SKIN);
  } else {
    // lanza al hombro
    poly([[-4.4, -16.0], [-3.4, -16.6], [2.2, -27.0], [1.3, -27.6]], 0x8d5b2a);
    poly([[2.2, -27.0], [1.3, -27.6], [1.9, -30.6]], METAL);
    g.rect(-4.2 * s, -16.8 * s, 2.2 * s, 5.2 * s).fill(SKIN);
    g.circle(-3.1 * s, -11.8 * s, 1.0 * s).fill(SKIN);
  }

  return g;
}

/** Grupo de tropas en formación: hasta `maxFigures`, con número si hay más. */
export function makeArmy(color, troops, { maxFigures = 7, emblem = 0 } = {}) {
  const c = new Container();
  const shown = Math.min(troops, maxFigures);
  const rows = Math.ceil(shown / 3);
  for (let i = 0; i < shown; i++) {
    const row = Math.floor(i / 3);
    const col = i % 3;
    const s = makeSoldier(color, { h: 24 - row * 2, emblem });
    // formación escalonada: las filas traseras se ven un poco más arriba y más pequeñas
    s.position.set(-9 + col * 9 + row * 4, -row * 6);
    c.addChild(s);
  }
  if (troops > maxFigures) {
    const t = new Text({
      text: `+${troops - maxFigures}`,
      style: new TextStyle({ fontSize: 9, fontFamily: 'Baloo 2, system-ui', fontWeight: '800', fill: '#ffffff', stroke: { color: color.dark, width: 2.5 } }),
    });
    t.anchor.set(0.5);
    t.position.set(0, 5);
    t.resolution = 2;
    c.addChild(t);
  }
  void rows;
  return c;
}
