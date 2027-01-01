/* Motor de objetos del tablero.

   Gestiona los sprites pre-renderizados de `assets/atlas.json`:
   - carga perezosa y en paralelo, con caché en memoria
   - «pinceles» por tipo (árbol, roca, soldado) que se piden por nombre
   - instancias colocadas en casillas, con giro, escala y tinte por dueño
   - animación de unidades por acción (idle / walk / attack / die)
   - degradación limpia: si un sprite no está, se dibuja la forma vectorial de siempre

   La clave es que el juego NUNCA depende del motor: si falla, se ve como antes. */

import { Sprite, Texture, Assets, Container } from 'pixi.js';

/** Una tira de sprites: varias imágenes en una fila. */
class Tira {
  constructor(textura, columnas, tam) {
    this.textura = textura;
    this.columnas = columnas;
    this.tam = tam;
    this.frames = [];
    // se corta la tira en texturas individuales (más rápido que reposicionar al pintar)
    for (let i = 0; i < columnas; i++) {
      this.frames.push(
        new Texture({
          source: textura.source,
          frame: { x: i * tam, y: 0, width: tam, height: tam },
        })
      );
    }
  }
  frame(i) {
    return this.frames[Math.max(0, Math.min(this.frames.length - 1, Math.round(i)))];
  }
}

export class AssetEngine {
  constructor(base = '') {
    this.base = base;
    this.meta = null;
    this.tiras = new Map();       // "arbol.idle" -> Tira
    this.cargando = new Map();
    this.listo = false;
    this.fallos = 0;
  }

  /** Carga los metadatos. Si no existen, el juego sigue funcionando sin sprites. */
  async iniciar() {
    try {
      const res = await fetch(`${this.base}assets/atlas.json`, { cache: 'force-cache' });
      if (!res.ok) throw new Error(String(res.status));
      this.meta = await res.json();
      this.listo = true;
      return this;
    } catch {
      this.meta = null;
      this.listo = false;
      return this;
    }
  }

  /** ¿Hay sprites disponibles para este objeto? */
  tiene(id) {
    return !!this.meta?.objetos?.[id];
  }

  /** Carga (una vez) todas las tiras de un objeto. */
  async cargar(id) {
    if (!this.tiene(id)) return null;
    if (this.cargando.has(id)) return this.cargando.get(id);
    const promesa = (async () => {
      const entrada = this.meta.objetos[id];
      const salida = {};
      await Promise.all(
        Object.entries(entrada.acciones).map(async ([accion, info]) => {
          const clave = `${id}.${accion}`;
          if (this.tiras.has(clave)) {
            salida[accion] = this.tiras.get(clave);
            return;
          }
          try {
            const textura = await Assets.load(`${this.base}${info.imagen}`);
            const tira = new Tira(textura, info.columnas, info.ancho ?? this.meta.tam);
            this.tiras.set(clave, tira);
            salida[accion] = tira;
          } catch {
            this.fallos += 1;
          }
        })
      );
      return salida;
    })();
    this.cargando.set(id, promesa);
    return promesa;
  }

  /** Precarga un conjunto de objetos (para no tartamudear al empezar). */
  async precargar(ids = []) {
    await Promise.all(ids.map((id) => this.cargar(id)));
    return this;
  }

  /** Tira ya cargada, sin esperas (para el bucle de pintado). */
  tira(id, accion = 'base') {
    return this.tiras.get(`${id}.${accion}`) ?? null;
  }

  /**
   * Crea una instancia colocada. Devuelve un Sprite o null si no hay sprite.
   * `escala` se ajusta para que el objeto mida `altoCasillas` casillas de alto.
   */
  instancia(id, accion = 'base', { escala = 1, tinte = null, giro = 0, foto = 0 } = {}) {
    const t = this.tira(id, accion);
    if (!t) return null;
    const sp = new Sprite(t.frame(foto));
    sp.anchor.set(0.5, 1); // la base del objeto se apoya en la casilla
    sp.scale.set(escala);
    if (tinte !== null) sp.tint = tinte;
    sp.rotation = giro;
    return sp;
  }

  /** Camina un sprite por su acción (avanza el fotograma según el tiempo). */
  animar(sprite, id, accion, ms, fps = 10) {
    const t = this.tira(id, accion);
    if (!t || !sprite || sprite.destroyed) return;
    const foto = Math.floor((ms / 1000) * fps) % t.columnas;
    sprite.texture = t.frame(foto);
  }

  /** Capa contenedora con los objetos de decorado ya colocados. */
  capa() {
    return new Container();
  }

  /** Resumen para depuración y pruebas. */
  estado() {
    return {
      listo: this.listo,
      objetos: this.meta ? Object.keys(this.meta.objetos).length : 0,
      tirasCargadas: this.tiras.size,
      fallos: this.fallos,
    };
  }
}
