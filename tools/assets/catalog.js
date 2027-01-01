/* Catálogo de objetos 3D del juego.

   Cada entrada declara un objeto que el pipeline convierte en sprites isométricos:
   - id: nombre con el que lo pide el juego
   - src: fichero .glb de origen (CC0)
   - tipo: 'decor' (estático, varias orientaciones) o 'unit' (animado, varias acciones)
   - escala: ajuste fino para que pegue con el tamaño de casilla (40×24 px)
   - sesgo: cuánto se hunde en el suelo (para que no flote)
   - huella: cuántas casillas ocupa (para colocarlo sin solapar)

   Fuente: Quaternius (CC0 1.0). Ver assets-src/LICENSE. */

export const CATALOG = [
  // ---- vegetación ----
  { id: 'tree-1', src: 'nature/CommonTree_1.glb', tipo: 'decor', escala: 1.0, huella: 1, bulto: 1.7 },
  { id: 'tree-2', src: 'nature/CommonTree_2.glb', tipo: 'decor', escala: 1.0, huella: 1, bulto: 1.6 },
  { id: 'tree-3', src: 'nature/CommonTree_3.glb', tipo: 'decor', escala: 1.0, huella: 1, bulto: 1.8 },
  { id: 'tree-4', src: 'nature/CommonTree_4.glb', tipo: 'decor', escala: 1.0, huella: 1, bulto: 1.5 },
  { id: 'tree-dead', src: 'nature/DeadTree_1.glb', tipo: 'decor', escala: 1.0, huella: 1, bulto: 1.5 },
  { id: 'bush', src: 'nature/Bush_Common.glb', tipo: 'decor', escala: 1.0, huella: 1, bulto: 0.6 },
  { id: 'bush-flower', src: 'nature/Bush_Common_Flowers.glb', tipo: 'decor', escala: 1.0, huella: 1, bulto: 0.6 },
  { id: 'fern', src: 'nature/Fern_1.glb', tipo: 'decor', escala: 1.0, huella: 1, bulto: 0.4 },
  { id: 'mushroom', src: 'nature/Mushroom_Common.glb', tipo: 'decor', escala: 1.0, huella: 1, bulto: 0.3 },
  // rocas de verdad (antes eran losas planas: parecían paneles grises, no montañas)
  { id: 'rock-1', src: 'nature/Rock_Medium_1.glb', tipo: 'decor', escala: 1.0, huella: 1, bulto: 0.8 },
  { id: 'rock-2', src: 'nature/Rock_Medium_2.glb', tipo: 'decor', escala: 1.0, huella: 1, bulto: 0.7 },
  { id: 'rock-3', src: 'nature/Rock_Medium_3.glb', tipo: 'decor', escala: 1.0, huella: 1, bulto: 0.9 },
  // pinos: bosque de clima frío y laderas
  { id: 'pine-1', src: 'nature/Pine_1.glb', tipo: 'decor', escala: 1.0, huella: 1, bulto: 2.0 },
  { id: 'pine-2', src: 'nature/Pine_2.glb', tipo: 'decor', escala: 1.0, huella: 1, bulto: 2.2 },
  { id: 'grass', src: 'nature/Grass_Common_Tall.glb', tipo: 'decor', escala: 1.0, huella: 1, bulto: 0.3 },

  // ---- soldados ----
  {
    id: 'soldier', src: 'characters/Male_Shirt.glb', tipo: 'unit', escala: 1.0, huella: 1, bulto: 1.5,
    // acciones que el juego necesita, con el nombre de la animación del modelo
    acciones: { idle: 'Man_Idle', walk: 'Man_Walk', run: 'Man_Run', attack: 'Man_SwordSlash', die: 'Man_Death' },
    // fotogramas por acción (se muestrean uniformemente a lo largo de la animación)
    fotogramas: { idle: 4, walk: 6, run: 6, attack: 6, die: 6 },
  },
];

/** Ficha de cada objeto por id. */
export const BY_ID = new Map(CATALOG.map((o) => [o.id, o]));
