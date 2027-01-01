/* Soldados low-poly dibujados con gráficos vectoriales: cuerpo con volumen, casco, brazos,
   piernas y arma. Cada ejército usa su color. Se dibujan en formación y caben hasta ~9 figuras
   por territorio; a partir de ahí se añade un número pequeño. */
import { Container, Graphics, Text, TextStyle } from 'pixi.js';

const SKIN = 0xf2c9a0;
const SKIN_DARK = 0xd6a87e;
const METAL = 0xc8d2dc;
const METAL_DARK = 0x93a1af;
const WOOD = 0x8d5b2a;

/**
 * Un soldado de perfil, mirando a la derecha. Escala 1 ≈ 26 px de alto.
 * `pose`: 'idle' | 'march' | 'attack'
 */
export function makeSoldier(color, { pose = 'idle', mounted = false } = {}) {
  const g = new Graphics();
  const dark = color.dark;
  const light = color.light;
  const base = color.fill;

  // sombra en el suelo
  g.ellipse(1, 2, 7, 2.6).fill({ color: 0x0b1a2a, alpha: 0.22 });

  if (mounted) {
    // caballo: cuerpo, cuello, cabeza y patas
    g.poly([-8, -6, 6, -8, 9, -14, -7, -12]).fill(0x7a5230);
    g.poly([6, -8, 11, -6, 12, -12, 8, -14]).fill(0x6a4628);
    g.poly([-8, -6, -10, 1, -7, 1, -6, -6]).fill(0x5e3d22);
    g.poly([5, -6, 4, 1, 7, 1, 7, -7]).fill(0x5e3d22);
    g.circle(12, -13, 2.4).fill(0x5e3d22);
  }

  // piernas
  const legOff = pose === 'march' ? 1.6 : pose === 'attack' ? 1.2 : 0;
  g.rect(-2.6 + legOff, -8, 2.2, 8).fill(dark);
  g.rect(0.4 - legOff, -8, 2.2, 8).fill(SKIN_DARK);

  // torso con volumen (izquierda iluminada, derecha en sombra)
  g.poly([-3.4, -17, 3.2, -17, 4.2, -8, -4.2, -8]).fill(base);
  g.poly([0, -17, 3.2, -17, 4.2, -8, 0, -8]).fill(dark);
  // correaje
  g.poly([-3.2, -14, 3.4, -13, 3.4, -11.6, -3.2, -12.6]).fill(0x5a3a1d);
  g.circle(2.6, -12.2, 1.1).fill(0xf6c92e);

  // cabeza y casco
  g.circle(0, -20.4, 3.3).fill(SKIN);
  g.poly([-3.6, -21.4, 0, -25.6, 3.6, -21.4, 3.6, -20.6, -3.6, -20.6]).fill(METAL_DARK);
  g.poly([-3.6, -21.4, 0, -25.6, 0, -20.6]).fill(METAL);
  g.poly([-0.4, -25, 0.4, -25, 0.4, -22, -0.4, -22]).fill(base);

  // brazo y arma según la pose
  if (pose === 'attack') {
    // lanza en alto
    g.poly([2.4, -15, 4.4, -16.6, 9.4, -26, 8, -27]).fill(WOOD);
    g.poly([9.4, -26, 8, -27, 8.6, -30.4]).fill(METAL);
    g.rect(1.6, -16, 2.2, 5.4).fill(SKIN_DARK);
  } else {
    // escudo al frente y lanza al hombro
    g.poly([2.6, -16.6, 7.2, -15.4, 7.2, -9.6, 2.6, -8.4]).fill(base);
    g.poly([2.6, -16.6, 7.2, -15.4, 7.2, -9.6, 5.6, -9.2, 5.6, -16.2]).fill(dark);
    g.circle(4.9, -12.6, 1.2).fill(light);
    g.poly([-3.6, -15.4, -2.6, -15.8, 1.6, -27, 0.8, -27.4]).fill(WOOD);
    g.poly([1.6, -27, 0.8, -27.4, 1.4, -30.6]).fill(METAL);
  }

  return g;
}

/** Grupo de tropas: figuras en formación + número cuando hay muchas. */
export function makeArmy(color, troops, { maxFigures = 9 } = {}) {
  const c = new Container();
  const shown = Math.min(troops, maxFigures);
  // formación en filas de 3, ligeramente escalonada
  const cols = Math.min(3, shown);
  for (let i = 0; i < shown; i++) {
    const row = Math.floor(i / 3);
    const col = i % 3;
    const s = makeSoldier(color, { pose: 'idle' });
    s.position.set(-8 + col * 8 + row * 3, -row * 5);
    s.scale.set(0.92 - row * 0.06);
    c.addChild(s);
  }
  if (troops > maxFigures) {
    const t = new Text({
      text: `+${troops - maxFigures}`,
      style: new TextStyle({ fontSize: 9, fontFamily: 'Baloo 2, system-ui', fontWeight: '800', fill: '#ffffff', stroke: { color: color.dark, width: 2.5 } }),
    });
    t.anchor.set(0.5);
    t.position.set(0, 4);
    t.resolution = 2;
    c.addChild(t);
  }
  return c;
}
