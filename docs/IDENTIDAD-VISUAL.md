# Identidad visual de Risky

> **Risk sereno: la conquista se juega con un mapa legible, pastel y sin ruido.**
> Polytopia explica el tablero; Monument Valley marca el tono. La fuente ejecutable de los
> colores es `src/visual-theme.js`; este documento explica las decisiones, no duplicar valores.

## Producto antes que decoración

1. **Primero se entiende la partida.** Dueño, tropas, selección y destinos deben leerse antes
   que árboles, rocks o reflejos.
2. **El arranque es para jugar, no para contemplarlo.** La vista de juego usa casillas de 30 px
   y centra el imperio. «Ver todo / Mi imperio» alterna con el mapa completo.
3. **Una sola información por elemento.** Cada ejército tiene un único contador; no se repite en
   una capa de etiquetas.
4. **La calma se mide.** Si un adorno compite con el territorio o reduce el contraste, se reduce
   o se elimina.

## Dirección de arte

- Superficie plana para terrain y agua; volumen pre-renderizado para objetos y soldados.
- Hexágonos con canto visible y bordes de territorio claros. La cara, sus aristas y el hit-test
  comparten `src/tile-geometry.js`; el grafo lógico no depende de la geometría del dibujo.
- Paleta pastel desaturada: arena, salvia y azul grisáceo. Nada fluorescente ni neón.
- Un sol cálido desde arriba a la izquierda; sombras suaves, nunca negras ni duras.
- Aire entre continentes y bosques agrupados, no decoración repartida uniformemente.
- Las facciones se identifican por color y por el disco bajo la unidad; no se tiñe el cuerpo del
  soldado porque el tinte multiplicativo borra sus rasgos.

## Color y contraste

`src/visual-theme.js` es la única fuente de `TERRAIN`, `WATER`, `FACTIONS` y `UI`.
`src/rules.js` exporta `COLORS` como alias de `FACTIONS` para no romper la lógica existente.

La interfaz usa las variantes oscuras de las facciones cuando lleva texto blanco. Los botones
principales buscan contraste WCAG AA (4,5:1); el texto sobre el mapa lleva contour oscuro.
No se introduce un color nuevo en un componente sin comprobar su contraste con el fondo real.

## Cámara

- **Vista de juego:** mínimo de 30 px por casilla cuando el mapa completo quedaría por debajo.
- **Vista general:** encuadre completo, útil para entender el reparto; sus contadores se limitan
  a un tamaño legible en vez de hacerse diminutos.
- **Retorno:** «Mi imperio» restaura la escala y el centro del jugador.
- El control flota sobre el mapa para no quitar ancho a Repartir/Atacar/Mover/Pasar.

Medición que fijó la decisión, sobre la misma partida en 390×844:

| encuadre | casilla | territorios en área útil | veredicto |
|---|---:|---:|---|
| completo | 6,3 px | 42/42 | ilegible para jugar |
| intermedio | 30 px | 13/42 | elegido: legible y con contexto |
| cercano | 46 px | 6/42 | demasiado fragmentado |

## Validación obligatoria

Antes de desplegar un cambio visual, en serie para no agotar la memoria del host:

```bash
npm test
npm run build
CHROME=/ruta/chrome node scripts/camera-check.mjs
CHROME=/ruta/chrome node scripts/visual-ligero.mjs
CHROME=/ruta/chrome node scripts/medir-tanda.mjs
CHROME=/ruta/chrome node scripts/medir-idle.mjs
CHROME=/ruta/chrome node scripts/full-check.mjs
CHROME=/ruta/chrome node scripts/p2p.mjs
node scripts/stress.mjs
```

`camera-check.mjs` usa toques reales en 360×740, 390×844 y 1360×820. Comprueba escala, ida y
vuelta del mapa completo, un contador por ejército, controles dentro del viewport y errores JS.

Para juzgar estilo hace falta mirar una captura; para encuadre, solapes y tamaños, medir. No se
acumulan capturas en el contexto: se recorta lo relevante y se borran las anteriores.

## Fuera de esta dirección

- Más soldados pequeños por territorio: ensucian el mapa; se mantiene una unidad grande.
- Teñir soldados para marcar el bando.
- Girar el mapa para rellenar una pantalla vertical.
- Aumentar el zoom sin ofrecer orientación ni retorno.
- Añadir efectos que compitan con tropas, fronteras o selección.
