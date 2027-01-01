/* Combate visual, sin dados: las tropas del atacante avanzan hacia la frontera, chocan con el
   defensor y se resuelven las bajas con animación. El resultado lo decide el reducer (azar del
   anfitrión); aquí solo se representa. Todo en el mapa, sin ventanas modales. */
import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { makeSoldier } from './soldier.js';
import { UI, hexToInt } from './visual-theme.js';

/** Cuando está activo, las animaciones se resuelven al instante (pruebas y modo rápido). */
export const FAST = {
  get on() {
    if (typeof window === 'undefined') return false;
    if (window.__riskyFast === undefined) {
      window.__riskyFast = new URLSearchParams(location.search).has('fast');
    }
    return !!window.__riskyFast;
  },
  set(v) {
    if (typeof window !== 'undefined') window.__riskyFast = !!v;
  },
};

const easeOut = (t) => 1 - (1 - t) ** 3;
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/** Anima un valor de 0 a 1 durante `ms` y llama a step en cada frame. */
function tween(ms, step, ease = easeOut) {
  if (FAST.on) {
    step(1);
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const t0 = performance.now();
    const frame = (now) => {
      const t = Math.min(1, (now - t0) / ms);
      step(ease(t), t);
      if (t < 1) requestAnimationFrame(frame);
      else resolve();
    };
    requestAnimationFrame(frame);
  });
}

/**
 * Escenifica un choque entre dos territorios.
 * @param layer capa de Pixi donde dibujar los atacantes
 * @param from  {x,y,color,troops}
 * @param to    {x,y,color,troops}
 * @param result {lostDef, lostAtk, conquer}
 */
export async function playClash(layer, from, to, result, { quick = false } = {}) {
  // En un asalto encadenado cada ronda debe verse, no esperarse: tiempos cortos.
  const T = quick ? { move: 220, flash: 90, fade: 160, label: 320, back: 160 } : { move: 560, flash: 220, fade: 420, label: 900, back: 420 };
  const group = new Container();
  group.eventMode = 'none';
  layer.addChild(group);

  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;

  // tropas atacantes que salen del territorio propio
  const attackers = [];
  const n = Math.min(5, Math.max(1, Math.min(from.troops - 1, 3)));
  for (let i = 0; i < n; i++) {
    const s = makeSoldier(from.color, { pose: 'attack' });
    s.position.set(from.x + (i - (n - 1) / 2) * 7, from.y + 6 - Math.abs(i - 1) * 2);
    group.addChild(s);
    attackers.push(s);
  }

  // polvo al arrancar
  const dust = new Graphics();
  group.addChild(dust);

  // avance por la frontera
  await tween(T.move, (t) => {
    for (const [i, s] of attackers.entries()) {
      if (s.destroyed) continue;
      const k = Math.max(0, Math.min(1, (t - i * 0.05) / 0.85));
      s.position.set(
        from.x + (i - (n - 1) / 2) * 7 * (1 + k * 0.2) + ux * len * 0.62 * k,
        from.y + 6 - Math.abs(i - 1) * 2 + uy * len * 0.62 * k,
      );
      // balanceo al marchar
      s.rotation = Math.sin(k * 14) * 0.05;
    }
  }, easeInOut);
  attackers.forEach((s) => (s.rotation = 0));

  // impacto: destello y sacudida
  const flash = new Graphics();
  flash.circle(0, 0, 16).fill({ color: 0xffffff, alpha: 0.9 });
  flash.position.set(to.x, to.y);
  group.addChild(flash);
  await tween(T.flash, (t) => {
    if (flash.destroyed) return;
    flash.scale.set(0.6 + t * 2.2);
    flash.alpha = 0.9 * (1 - t);
  });
  flash.destroy();

  // bajas: los que caen se desvanecen y se inclinan
  const lost = result.lostAtk;
  for (let i = 0; i < Math.min(lost, attackers.length); i++) {
    const s = attackers[attackers.length - 1 - i];
    s.alpha = 0.9;
    tween(T.fade, (t) => {
      if (s.destroyed) return;
      s.rotation = -t * 1.3;
      s.alpha = 0.9 * (1 - t);
      s.position.y += 0.25;
    });
  }

  // etiqueta de resultado flotante (solo el número de bajas, sin dados)
  const label = new Text({
    text: result.conquer ? '¡Conquista!' : `−${result.lostDef} / −${result.lostAtk}`,
    style: new TextStyle({
      fontSize: result.conquer ? 17 : 12,
      fontFamily: 'Baloo 2, system-ui',
      fontWeight: '800',
      fill: result.conquer ? UI.goldLight : '#ffffff',
      stroke: { color: '#1a202c', width: 3.5 },
    }),
  });
  label.anchor.set(0.5);
  label.resolution = 2;
  label.position.set(to.x, to.y - 24);
  group.addChild(label);
  await Promise.race([
    tween(T.label, (t) => {
      if (!label.destroyed) {
        label.y = to.y - 24 - t * 16;
        label.alpha = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
      }
    }),
    new Promise((r) => setTimeout(r, T.label + 50)),
  ]);

  // si no conquistan, los supervivientes vuelven a casa
  if (!result.conquer) {
    await Promise.race([
      tween(T.fade, (t) => {
        for (const [i, s] of attackers.entries()) {
          if (s.destroyed || s.alpha < 0.5) continue;
          s.position.set(
            from.x + (i - (n - 1) / 2) * 7 + ux * len * 0.62 * (1 - t),
            from.y + 6 - Math.abs(i - 1) * 2 + uy * len * 0.62 * (1 - t),
          );
        }
      }, easeInOut),
      new Promise((r) => setTimeout(r, T.back + 30)),
    ]);
  }

  group.destroy({ children: true });
}

/** Pequeña explosión de partículas para celebraciones (conquista). */
export async function burst(layer, x, y, color = hexToInt(UI.goldLight), count = 10) {
  const g = new Graphics();
  layer.addChild(g);
  const parts = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    parts.push({ x, y, vx: Math.cos(a) * (1.2 + Math.random()), vy: Math.sin(a) * (1.2 + Math.random()) - 0.6 });
  }
  await tween(620, (t) => {
    g.clear();
    for (const p of parts) {
      const px = p.x + p.vx * t * 34;
      const py = p.y + p.vy * t * 34 + t * t * 22;
      g.circle(px, py, 2.6 * (1 - t)).fill({ color, alpha: 1 - t });
    }
  });
  g.destroy();
}
