# Cola de trabajo

**Regla de cada tanda**: implementar 2-3 cosas, pasar la batería (vitest, sim, stress,
full-check, assault, spectator, P2P) y desplegar. Nada a medias en producción.

## Hecho
- Modo espectador (sin plaza, sin acciones, con aviso)
- Arreglo del bucle de ataque: reencuadre al empezar, parada por cambio de dueño, tope 9 s
- Jugar sin anfitrión: acción local en cola + aviso + reintento cada 8 s
- Estadísticas finales, P2P 3 jugadores, niebla, tutorial, refuerzos caminando, sonido
- Balance de territorios, colores únicos, presencia, persistencia, tropas sobre tierra

## Límite conocido (documentado, no es deuda olvidada)
- **Reabrir la sala con el mismo código tras una caída del anfitrión**: el broker PeerJS retiene
  el id durante un tiempo y responde `unavailable-id`. Probado: esperas de 1,5–8 s, id con sufijo,
  sondeo de sufijos por minuto. Ninguna es fiable porque el sufijo depende del reloj de cada
  cliente. Las jugadas quedan en cola y se envían cuando el canal vuelve.
  Vía correcta si se quiere cerrar: PeerServer propio (o un servidor de salas mínimo) que libere
  el id al desconectar, en vez de depender del servicio público.

- Mapas continentales de verdad (costa irregular, mares, relieve) y mapa del mundo encuadrado
  a la tierra, sin giro y con visión completa al arrancar
- Indicador de red: conectado, participantes en línea y ruta (red local / IP pública / relé)
- Bots jugables en cualquier mapa.

## Hecho (rescate visual, 2027-01-01)
- Dirección única: Risk sereno, legible como Polytopia y pastel como Monument Valley.
- `src/visual-theme.js` centraliza terreno, agua, facciones y UI; retirada `src/palette.js`,
  que estaba muerta y contradecía la paleta activa.
- Vista de juego de 30 px/casilla, centrada en el imperio; botón flotante «Ver todo / Mi imperio».
  Corregido el antiguo `fullView`, que se activaba pero `resize()` lo ignoraba.
- Eliminado el contador duplicado por territorio; el fallback vectorial usa la misma unidad y
  jerarquía que el sprite 3D. Contadores limitados a 12–18 px en pantalla.
- `scripts/camera-check.mjs`: regresión con toques reales en 360×740, 390×844 y 1360×820.
- Verificado: 23 tests, build, cámara/HUD, visual ligera, tutorial/asalto, idle, full-check,
  estrés y P2P real con reparto idéntico 42/42.

## Estabilidad de bots (2027-01-02)

- En `84d3d42`, 4 de 12 partidas no terminaban en 1.200 turnos. El bot fácil
  podía dejar refuerzos sin gastar y quedarse en fase de reparto; el tope de 60
  también podía truncar otros niveles. Planificar en una copia superficial, además,
  mutaba las estadísticas antes de aplicar las acciones.
- Los bots ahora completan el reparto y el simulador usa semillas fijas. Pasan
  `npm test` (26 tests) y `node scripts/sim.mjs 60 1200` (60/60; máximo 271
  turnos). Esto cubre las partidas del simulador, no todos los mapas o modos.

## Candidata: tablero y controles

- La cara, costa, bordes y selección comparten `src/tile-geometry.js`. Cambia la
  superficie, no la distribución de los 42 territorios ni la adyacencia efectiva.
- Pruebas: 4.096 centros, seis aristas y 30.000 muestras sin huecos ni solapes.
  `scripts/tile-input-check.mjs` prueba toque físico en costa y tierra usando la
  misma semilla en móvil y escritorio; el agua ya no selecciona tierra.
- A/B con producción `app.js?v=225`: se mantienen 30 px/casilla y la misma
  partida; desaparece el aspecto de escamas superpuestas y se leen mejor las
  fronteras. No se rehízo la geografía ni se añadió un minimapa.
- Antes de integrar: probar partidas reales, cartas y refuerzos, reconexión,
  espectador, mapa temático y compatibilidad P2P. Auditar aparte las conexiones
  del mundo con respecto al grafo clásico: la versión actual usa vecindad del
  generador. No cambiarla como efecto secundario del render (especialmente para
  clientes que siguen jugando en una versión anterior). Con semillas 1, 42 y
  2548: grafo efectivo de 101 aristas frente a 79 clásicas, 10 ausentes y 32
  extras; se conservan Alaska–Kamchatka y Brasil–África del Norte.

## Candidata: canje y turnos P2P

- El invitado recibe el eco por WebRTC: «Repartir» envía el saldo completo en una
  única acción, no un bucle que esperaba ver cada refuerzo aplicado de inmediato.
- Canjear después de repartir vuelve a fase de refuerzo; el aviso muestra el
  importe que se aplicó, no el del próximo canje. Los bots canjean antes de
  repartir y la simulación incluye ese flujo.
- `npm run test:p2p:turns` comprueba dos turnos, canjes por +4/+6, el reparto
  de los bonos y la igualdad de los estados entre anfitrión, invitado y
  espectador. Usa `URL=http://<IP>:8097/?fast=1` con el build servido y
  `CHROME=<ruta>` si Chromium no es el que instaló Playwright.
- El historial antiguo conserva su interpretación. Las versiones anteriores
  ignoran el nuevo indicador del canje tardío; el protocolo impide mezclarlas.

## Candidata: compatibilidad entre versiones P2P

- El protocolo del historial tiene un número independiente de la versión del
  build. Una sala candidata no comparte historial ni registra invitados sin
  el protocolo adecuado. Un invitado candidato valida el protocolo antes de
  aplicar el historial, publicar sus acciones o vaciar su cola.
- El cliente nuevo avisa al intentar entrar en una sala antigua. Un cliente
  antiguo no entiende el aviso y solo ve la desconexión. Para retomar una
  sala compartida tras actualizar, todos deben usar una versión compatible;
  el cambio no invalida el historial guardado.
- `npm run test:p2p:versions` comprueba ambas direcciones con el bundle real
  de `origin/main` (o `BASE_REF`) y el build candidato servido. Aumentar
  `ROOM_PROTOCOL` cuando cambie el significado de una acción del historial.


## Candidata: mazo de conquista (solo QA)

- En `?test=1&conquest-cards=1`, el reparto incluye un mazo barajado una vez.
  Da una carta al cambiar el dueño de un territorio, no por una tirada sin
  conquista ni por mover tropas después. Se reciclan canjes y cartas de
  jugadores eliminados. Las partidas antiguas no cambian al reproducirse.
- `npm run test:p2p:turns` activa la variante en el anfitrión y compara dueño,
  manos y pilas en los tres clientes tras una conquista reproducible.
- **No activar por defecto:** `CONQUEST_CARDS=1 node scripts/sim.mjs 60 1200`
  terminó solo 26/60 partidas sin errores de conservación de cartas. Subir el
  tope de dados de los bots mejoró a 33/60, todavía insuficiente; no se incluyó.
  Sin activar el mazo terminan 60/60. Separar el equilibrio de la implementación
  y acordar reglas antes de cambiar la frecuencia o los bonos.

## Candidata: recuperar la conexión de una partida

- La identidad del anfitrión se recupera del primer ingreso del historial, no
  del orden de juego. Si PeerJS permite reabrir el código, el anfitrión vuelve a
  ofrecer el historial guardado. Se restaura también el rol de espectador.
- El invitado espera el historial del anfitrión antes de enviar jugadas en cola
  y no abre intentos de reconexión en paralelo. Se evita solicitar un historial
  duplicado al abrir el canal. El aviso distingue envío de aplicación.
- `npm run test:p2p:turns` comprueba también que invitado y espectador recuperen
  partida y rol tras recargar, con el invitado primero en el orden de turno.
  Si se corta solo el canal del invitado, el reparto en cola debe llegar una
  sola vez y los tres clientes deben quedar en el mismo estado.
- No cubre pérdida del proceso anfitrión y liberación del código, recarga con
  acciones locales sin confirmar ni reconciliación de historiales divergentes.

## Candidata: HUD estrecho y modo espectador

- El nombre de turno ocupa solo el espacio sobrante; los números y el
  indicador de red tienen su propia columna. El nombre completo sigue en el
  tooltip. Las cuatro acciones conservan ancho uniforme y «Terminar» queda
  deshabilitado hasta colocar refuerzos. El aviso de espectador va debajo del
  marcador, sin tapar la fila. El menú usa SVG y «Tu turno» ya no aparece dos
  veces al empezar en solitario.
- `npm run test:hud` mide cuatro anchos (320, 360, 390 y 1360 px) en reparto,
  ataque y espectador con un nombre largo, rondas de cuatro cifras y red 6/6.
  En producción, a 320 px los accesos de Cartas/Jugadores quedaban recortados
  y el aviso de espectador invadía el marcador; en la candidata, el ancho
  mínimo de las acciones es 46 px y las 12 combinaciones quedan dentro de
  pantalla sin solapes. Se conservan 30 px/casilla en la vista de juego.
- Comparación reproducible: `BASE_REF=origin/main REPORT_ONLY=1 npm run test:hud`
  con el build servido. `HUD_SHOTS` guarda una captura de 360 px si se indica
  un directorio dedicado.

## Pendiente
- [ ] Reducir los más de cien scripts de diagnóstico a una batería mantenida; archivar los de un solo uso.
- [ ] PeerServer propio para salas fiables (o sala con id aleatorio por sesión en vez del código).
- [ ] Reabrir sala conservando el rol de anfitrión al recargar (funciona si el id está libre).

## Motor de objetos 3D (Polytopia)
- `tools/assets/catalog.js` + `scripts/build-assets.mjs`: pipeline que pre-renderiza modelos CC0
  (Quaternius) a sprites isométricos con 8 orientaciones y soldados animados
  (idle/walk/run/attack/die).
- `src/assets.js`: motor de objetos (carga perezosa, caché, tintes, instancias, animación).
  Si los sprites faltan, el juego sigue con el dibujo vectorial de siempre.
- Tablero en HEXÁGONOS (un solo cambio en la proyección) y bosques agrupados como Polytopia.
- `scripts/visual-check.mjs`: revisión automática de capturas (solapes de interfaz, textos
  fuera de pantalla, encuadre de los 4 mapas, objetos cargados). Guarda capturas en /tmp/visual.

## Hecho (tanda tarde)
- Soldados 3D en el tablero (antes fichas vectoriales), con banda de bando a los pies.
- Agua animada: las olas avanzan y respiran, no solo cambian de brillo.
- `scripts/assets-check.mjs`: detecta sprites rotos por el COLOR medio (el caso del arbusto rojo).

## Hecho (tanda 18:16)
- Asalto con soldados 3D: el atacante marcha (acción walk), golpea (attack) y el defensor
  retrocede. Sustituye al combate vectorial cuando el motor de objetos está listo.
- Tutorial convertido en tira compacta (73 px) que se cierra sola a los 9 s.
- `scripts/medir-tanda.mjs`: comprueba marcador, tutorial y asalto 3D con MEDIDAS, sin capturas.

## Hecho (tanda 18:31)
- Menos océano: las costas crecen 2 casillas hacia el mar sin deformar la geografía.
  Medido: agua global 69,7 % -> 61,8 %, y en pantalla la tierra visible pasa del 40-46 % al
  55-57 %. Probado con 3 casillas (53-61 %, más variable) y se dejó en 2 por estabilidad.
- `scripts/medir-tierra.mjs`: mide qué porcentaje de la pantalla es tierra (medida, no impresión).

## Hecho (tanda 18:46)
- Soldados animados en reposo: avanzan su fotograma de `idle` y respiran. Bug encontrado al
  medirlo: se trataba el deltaTime de Pixi como milisegundos cuando va en FRAMES, así que la
  animación no avanzaba nunca.
- `scripts/medir-idle.mjs`: comprueba que los fotogramas cambian y que la altura varía.

## Hecho (tanda 19:05)
- Islotes eliminados: el mapa tenía 29 islas y 21 eran de 1-2 casillas (motas que parecían
  errores). Ahora 7 islas, ninguna menor de 3 casillas, y solo se pierden 27 casillas de tierra.
- Árboles integrados con el pastel: se subió exposición (1,15 → 1,45) y relleno del render.
  Medido: de r48 g64 b23 a r76 g97 b39, mucho más cerca del terreno (r143 g179 b135).
