/* Tablero clásico de Risk: 42 territorios, 6 continentes y sus adyacencias (grafo del mapa de mesa). */

export const CONTINENTS = {
  NA: { id: 'NA', name: 'Norteamérica', bonus: 5 },
  SA: { id: 'SA', name: 'Sudamérica', bonus: 2 },
  EU: { id: 'EU', name: 'Europa', bonus: 5 },
  AF: { id: 'AF', name: 'África', bonus: 3 },
  AS: { id: 'AS', name: 'Asia', bonus: 7 },
  OC: { id: 'OC', name: 'Oceanía', bonus: 2 },
};

export const TERRITORIES = [
  // Norteamérica
  { id: 'alaska', name: 'Alaska', continent: 'NA' },
  { id: 'territorios-del-noroeste', name: 'T. del Noroeste', continent: 'NA' },
  { id: 'groenlandia', name: 'Groenlandia', continent: 'NA' },
  { id: 'alberta', name: 'Alberta', continent: 'NA' },
  { id: 'ontario', name: 'Ontario', continent: 'NA' },
  { id: 'quebec', name: 'Quebec', continent: 'NA' },
  { id: 'estados-unidos-occidentales', name: 'EE. UU. Oeste', continent: 'NA' },
  { id: 'estados-unidos-orientales', name: 'EE. UU. Este', continent: 'NA' },
  { id: 'america-central', name: 'América Central', continent: 'NA' },
  // Sudamérica
  { id: 'venezuela', name: 'Venezuela', continent: 'SA' },
  { id: 'peru', name: 'Perú', continent: 'SA' },
  { id: 'brasil', name: 'Brasil', continent: 'SA' },
  { id: 'argentina', name: 'Argentina', continent: 'SA' },
  // Europa
  { id: 'islandia', name: 'Islandia', continent: 'EU' },
  { id: 'gran-bretana', name: 'Gran Bretaña', continent: 'EU' },
  { id: 'escandinavia', name: 'Escandinavia', continent: 'EU' },
  { id: 'europa-del-norte', name: 'Europa del Norte', continent: 'EU' },
  { id: 'europa-occidental', name: 'Europa Occidental', continent: 'EU' },
  { id: 'europa-meridional', name: 'Europa Meridional', continent: 'EU' },
  { id: 'ucrania', name: 'Ucrania', continent: 'EU' },
  // África
  { id: 'africa-del-norte', name: 'África del Norte', continent: 'AF' },
  { id: 'egipto', name: 'Egipto', continent: 'AF' },
  { id: 'africa-oriental', name: 'África Oriental', continent: 'AF' },
  { id: 'congo', name: 'Congo', continent: 'AF' },
  { id: 'africa-del-sur', name: 'África del Sur', continent: 'AF' },
  { id: 'madagascar', name: 'Madagascar', continent: 'AF' },
  // Asia
  { id: 'medio-oriente', name: 'Medio Oriente', continent: 'AS' },
  { id: 'afganistan', name: 'Afganistán', continent: 'AS' },
  { id: 'india', name: 'India', continent: 'AS' },
  { id: 'siam', name: 'Siam', continent: 'AS' },
  { id: 'china', name: 'China', continent: 'AS' },
  { id: 'mongolia', name: 'Mongolia', continent: 'AS' },
  { id: 'ural', name: 'Ural', continent: 'AS' },
  { id: 'siberia', name: 'Siberia', continent: 'AS' },
  { id: 'yakutsk', name: 'Yakutsk', continent: 'AS' },
  { id: 'irkutsk', name: 'Irkutsk', continent: 'AS' },
  { id: 'kamchatka', name: 'Kamchatka', continent: 'AS' },
  { id: 'japon', name: 'Japón', continent: 'AS' },
  // Oceanía
  { id: 'indonesia', name: 'Indonesia', continent: 'OC' },
  { id: 'nueva-guinea', name: 'Nueva Guinea', continent: 'OC' },
  { id: 'australia-occidental', name: 'Australia Occidental', continent: 'OC' },
  { id: 'australia-oriental', name: 'Australia Oriental', continent: 'OC' },
];

/** Aristas clásicas del Risk de mesa (incluye los pasos marítimos de Alaska-Kamchatka y Brasil-África del Norte). */
const EDGES = [
  ['alaska', 'territorios-del-noroeste'], ['alaska', 'alberta'], ['alaska', 'kamchatka'],
  ['territorios-del-noroeste', 'alberta'], ['territorios-del-noroeste', 'ontario'], ['territorios-del-noroeste', 'groenlandia'],
  ['alberta', 'ontario'], ['alberta', 'estados-unidos-occidentales'],
  ['ontario', 'quebec'], ['ontario', 'estados-unidos-orientales'], ['quebec', 'groenlandia'], ['quebec', 'estados-unidos-orientales'],
  ['groenlandia', 'islandia'],
  ['estados-unidos-occidentales', 'estados-unidos-orientales'], ['estados-unidos-occidentales', 'america-central'],
  ['estados-unidos-orientales', 'america-central'],
  ['america-central', 'venezuela'],
  ['venezuela', 'peru'], ['venezuela', 'brasil'], ['peru', 'brasil'], ['brasil', 'argentina'], ['peru', 'argentina'], ['brasil', 'africa-del-norte'],
  ['islandia', 'gran-bretana'], ['gran-bretana', 'europa-occidental'], ['gran-bretana', 'europa-del-norte'],
  ['escandinavia', 'europa-del-norte'], ['escandinavia', 'ucrania'], ['europa-del-norte', 'europa-occidental'], ['europa-del-norte', 'europa-meridional'], ['europa-del-norte', 'ucrania'],
  ['europa-occidental', 'europa-meridional'], ['europa-occidental', 'africa-del-norte'],
  ['europa-meridional', 'africa-del-norte'], ['europa-meridional', 'egipto'], ['europa-meridional', 'medio-oriente'], ['europa-meridional', 'ucrania'],
  ['ucrania', 'medio-oriente'], ['ucrania', 'afganistan'], ['ucrania', 'ural'],
  ['africa-del-norte', 'egipto'], ['africa-del-norte', 'africa-oriental'], ['africa-del-norte', 'congo'],
  ['egipto', 'africa-oriental'], ['egipto', 'medio-oriente'],
  ['africa-oriental', 'congo'], ['africa-oriental', 'africa-del-sur'], ['africa-oriental', 'madagascar'],
  ['congo', 'africa-del-sur'], ['africa-del-sur', 'madagascar'],
  ['medio-oriente', 'afganistan'], ['medio-oriente', 'india'],
  ['afganistan', 'ural'], ['afganistan', 'china'], ['afganistan', 'india'],
  ['ural', 'siberia'], ['ural', 'china'],
  ['siberia', 'yakutsk'], ['siberia', 'irkutsk'], ['siberia', 'mongolia'], ['siberia', 'china'],
  ['yakutsk', 'irkutsk'], ['yakutsk', 'kamchatka'],
  ['irkutsk', 'kamchatka'], ['irkutsk', 'mongolia'],
  ['kamchatka', 'japon'], ['kamchatka', 'mongolia'],
  ['mongolia', 'china'], ['mongolia', 'japon'],
  ['china', 'india'], ['china', 'siam'], ['china', 'japon'],
  ['india', 'siam'], ['siam', 'indonesia'],
  ['indonesia', 'nueva-guinea'], ['indonesia', 'australia-occidental'],
  ['nueva-guinea', 'australia-oriental'], ['nueva-guinea', 'australia-occidental'],
  ['australia-occidental', 'australia-oriental'],
];

export const TERRITORY_IDS = TERRITORIES.map((t) => t.id);

const TER_BY_ID = new Map(TERRITORIES.map((t) => [t.id, t]));

/** Adyacencias simétricas: id → [ids vecinos]. */
/**
 * Adyacencia efectiva. Arranca con el grafo clásico del Risk de mesa y, cuando el tablero genera
 * su mundo, `syncAdjacency` la sustituye por la que se ve en pantalla. Una sola fuente de verdad:
 * si dos territorios se tocan en el mapa, se pueden atacar; si no, no.
 */
export const ADJ = new Map(TERRITORY_IDS.map((id) => [id, []]));
for (const [a, b] of EDGES) {
  if (!ADJ.has(a) || !ADJ.has(b)) throw new Error(`arista con territorio desconocido: ${a}-${b}`);
  ADJ.get(a).push(b);
  ADJ.get(b).push(a);
}

/** Sustituye la adyacencia por la del mundo dibujado (pares de ids de territorio). */
export function syncAdjacency(pairs) {
  // limpia solo lo que corresponde al mapa activo (o todo si es el mundo)
  ADJ.clear();
  const ids = typeof active !== 'undefined' && active?.ids?.length ? active.ids : TERRITORY_IDS;
  for (const id of ids) ADJ.set(id, []);
  const seen = new Set();
  for (const [a, b] of pairs) {
    if (!ADJ.has(a) || !ADJ.has(b) || a === b) continue;
    const k = a < b ? a + '|' + b : b + '|' + a;
    if (seen.has(k)) continue;
    seen.add(k);
    ADJ.get(a).push(b);
    ADJ.get(b).push(a);
  }
}

/** Aristas del grafo clásico (referencia para pruebas y diagnóstico). */
export const CLASSIC_EDGES = EDGES.slice();

export const neighbors = (id) => ADJ.get(id) || [];

export const TERRITORY_BY_ID = (id) => TER_BY_ID.get(id);

export const CONTINENT_OF = (id) => TER_BY_ID.get(id)?.continent;

export const CONTINENT_TERRITORIES = (() => {
  const out = {};
  for (const c of Object.keys(CONTINENTS)) out[c] = TERRITORIES.filter((t) => t.continent === c).map((t) => t.id);
  return out;
})();

export const territoryName = (id) => TER_BY_ID.get(id)?.name ?? id;

/** Países del reparto inicial ("claiming"): 42 tarjetas más dos comodines. */
export const CLAIM_DECK = [...TERRITORY_IDS, ...TERRITORY_IDS, 'comodin', 'comodin'];

/* ---------------------------------------------------------------- mapas intercambiables */
/** Estado del mapa activo. El mundo real es el de por defecto. */
const active = {
  id: 'world',
  regions: new Map(Object.entries(CONTINENTS)), // id → { id, name, bonus }
  territories: TERRITORIES.map((t) => ({ ...t })),
  ids: TERRITORY_IDS.slice(),
  regionsOf: new Map(Object.entries(CONTINENT_TERRITORIES).map(([k, v]) => [k, v.slice()])),
};

export const activeMapId = () => active.id;
export const mapRegions = () => [...active.regions.values()];
export const mapTerritories = () => active.territories;
export const mapTerritoryIds = () => active.ids;
export const mapTerritoryById = (id) => active.territories.find((t) => t.id === id) ?? null;
export const mapRegionOf = (id) => active.territories.find((t) => t.id === id)?.continent ?? null;
export const mapRegionTerritories = (regionId) => active.regionsOf.get(regionId) ?? [];
export const allRegionIds = () => [...active.regions.keys()];

/**
 * Activa un mapa. `definition` = { id, regions:[{id,name,bonus}], territories:[{id,name,continent}],
 * adjacency: [[a,b],...] }.
 */
export function activateMap(definition) {
  active.id = definition.id;
  active.regions = new Map(definition.regions.map((r) => [r.id, { ...r }]));
  active.territories = definition.territories.map((t) => ({ ...t }));
  active.ids = definition.territories.map((t) => t.id);
  active.regionsOf = new Map(definition.regions.map((r) => [r.id, []]));
  for (const t of active.territories) active.regionsOf.get(t.continent)?.push(t.id);
  syncAdjacency(definition.adjacency);
  return active.id;
}

/** Vuelve al mapa del mundo real. */
export function resetMap() {
  activateMap({
    id: 'world',
    regions: Object.values(CONTINENTS),
    territories: TERRITORIES,
    adjacency: EDGES.map(([a, b]) => [a, b]),
  });
}
