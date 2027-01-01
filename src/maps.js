/* Catálogo de mapas. Cada mapa define sus continentes y territorios; el resto del juego
   (reglas, render, reparto) trabaja sobre el mapa activo, sin suponer que es el mundo real.

   Para añadir un mapa: añade una entrada con `regions` (continentes con bonus) y `territories`
   (id, nombre, continente, y su posición relativa 0..1 dentro del lienzo del mapa). */

export const MAPS = {
  /* ---------------------------------------------------------------- mundo real */
  world: {
    id: 'world',
    name: 'El mundo',
    tagline: 'El Risk de siempre',
    emoji: '🌍',
    kind: 'real', // usa la silueta geográfica
    regions: [
      { id: 'NA', name: 'Norteamérica', bonus: 5 },
      { id: 'SA', name: 'Sudamérica', bonus: 2 },
      { id: 'EU', name: 'Europa', bonus: 5 },
      { id: 'AF', name: 'África', bonus: 3 },
      { id: 'AS', name: 'Asia', bonus: 7 },
      { id: 'OC', name: 'Oceanía', bonus: 2 },
    ],
    territories: null, // se toman de board.js (42 territorios clásicos)
  },

  /* ---------------------------------------------------------------- galaxia */
  galaxy: {
    id: 'galaxy',
    name: 'Guerra de las Galaxias',
    tagline: 'Seis flotas, un solo hiperespacio',
    emoji: '🚀',
    kind: 'procedural',
    generated: true, // el generador crea sectores conexos
    regionCount: 6,
    territoryCount: 36,
    regions: [
      { id: 'CORE', name: 'Núcleo Galáctico', bonus: 6 },
      { id: 'RIM', name: 'Borde Exterior', bonus: 3 },
      { id: 'NEB', name: 'Nebulosa de Orión', bonus: 4 },
      { id: 'VOID', name: 'Vacío de Perseo', bonus: 2 },
      { id: 'CLUSTER', name: 'Cúmulo de Hércules', bonus: 5 },
      { id: 'DARK', name: 'Materia Oscura', bonus: 4 },
    ],
  },

  /* ---------------------------------------------------------------- tierra media */
  middle: {
    id: 'middle',
    name: 'Tierra Media',
    tagline: 'De la Comarca a Mordor',
    emoji: '💍',
    kind: 'procedural',
    generated: true,
    regionCount: 5,
    territoryCount: 30,
    regions: [
      { id: 'ERIADOR', name: 'Eriador', bonus: 3 },
      { id: 'ROHAN', name: 'Rohan', bonus: 4 },
      { id: 'GONDOR', name: 'Gondor', bonus: 5 },
      { id: 'MORDOR', name: 'Mordor', bonus: 6 },
      { id: 'RHOVANION', name: 'Rhovanion', bonus: 4 },
    ],
  },

  /* ---------------------------------------------------------------- asturias */
  asturias: {
    id: 'asturias',
    name: 'Guerra Asturiana',
    tagline: 'El Trasgu, el Nuberu y la Xana contra la morriña',
    emoji: '🐻',
    kind: 'procedural',
    generated: true,
    regionCount: 4,
    territoryCount: 24,
    regions: [
      { id: 'PICOS', name: 'Picos de Europa', bonus: 5 },
      { id: 'COSTA', name: 'La Marina', bonus: 3 },
      { id: 'VALLE', name: 'Valle del Nalón', bonus: 4 },
      { id: 'BOSQUE', name: 'Bosque de Muniellos', bonus: 4 },
    ],
  },
};

export const MAP_IDS = Object.keys(MAPS);
export const DEFAULT_MAP = 'world';

/** Nombres temáticos por mapa (para territorios generados). */
export const MAP_NAMES = {
  galaxy: [
    'Alfa Centauri', 'Órbita de Marte', 'Cinturón de Kuiper', 'Atmósfera de Venus', 'Base Titán',
    'Estación Ío', 'Nodo Europa', 'Anillo de Saturno', 'Estrella de Neutrones', 'Ojo de Sauron',
    'Puente Estelar', 'Frontera Solar', 'Astillero Ganímedes', 'Puesto Calisto', 'Canal de Marte',
    'Refinería Tritón', 'Silencio de Plutón', 'Icono de Orión', 'Archivo Andrómeda', 'Vórtice',
    'Campo de Asteroides', 'Órbita Luna', 'Puerto Solar', 'Forja Estelar', 'Grieta',
  ],
  middle: [
    'La Comarca', 'Bree', 'Las Quebradas', 'Hollín', 'Fornost', 'Amón Sûl', 'Rivendel', 'Eregion',
    'Moria', 'Lothlórien', 'Fangorn', 'Isengard', 'Rohan', 'Edoras', 'El Abismo de Helm',
    'Gondor', 'Minas Tirith', 'Osgiliath', 'Lamedon', 'Mordor', 'Minas Morgul', 'Barad-dûr',
    'Monte del Destino', 'Murallas de la Sombra', 'Rhûn', 'Mirkwood', 'Lago Largo', 'Erebor',
    'Dale', 'Beorn',
  ],
  asturias: [
    'Cangas', 'Cabrales', 'Covadonga', 'Los Lagos', 'Arriondas', 'Llanes', 'Ribadesella',
    'Gijón', 'Avilés', 'Muros', 'Pravia', 'Luarca', 'Tineo', 'Allande', 'Grandas', 'Oscos',
    'Somiciedo', 'Bellmunt', 'Somiedo', 'Muniellos', 'Cangas del Narcea', 'Degaña', 'Lena',
    'Aller', 'Pajares',
  ],
};

/** Devuelve la definición del mapa, con valores por defecto seguros. */
export function getMap(id) {
  const m = MAPS[id];
  if (!m) return MAPS[DEFAULT_MAP];
  return {
    ...m,
    regionCount: m.regionCount ?? m.regions?.length ?? 6,
    territoryCount: m.territoryCount ?? 42,
  };
}

export const mapLabel = (id) => getMap(id).name;
