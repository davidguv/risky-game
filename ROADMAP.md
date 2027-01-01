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
- Bots jugables en cualquier mapa; partidas que ya no se quedan en bucle (60/60 terminan)

## Pendiente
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
