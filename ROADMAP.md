# Cola de trabajo

**Regla de cada tanda**: antes de publicar, (1) partida en solitario de 12+ turnos con clics
reales, (2) prueba P2P con dos navegadores, (3) tests de reglas en verde. Nada se despliega
sin las tres.

## En curso

- [ ] **Soldados y tropas reales sobre el mapa**: cada territorio muestra sus tropas como
      figuras (no un banderín con número). Al atacar, las figuras del atacante *avanzan*
      por la frontera hacia el territorio enemigo y se resuelve el choque visualmente.
- [ ] **Sin dados**: el combate se representa con las tropas que caen y retroceden
      (empujón, destello, baja). Móvil primero: nada de ventanas con dados.
- [ ] **Muñecos más realistas**: soldado low-poly con casco, cuerpo, brazos, piernas y
      armas por tribu/color; varias poses (en formación, marchando, combate).

## Feedback del 1-ene (prioridad alta)

- [ ] **Ninguna zona sin color**: hoy los territorios sin dueño se pintan con el tono del continente y
      el verde se confunde con el bosque. Todos los territorios deben llevar color de dueño visible
      desde el reparto, y el terreno debe distinguirse del tinte (borde + saturación distinta).
- [ ] **Soldados más realistas**: proporciones humanas, piernas y brazos articulados en la pose,
      casco con visera, capa y escudo con emblema por tribu; sombra propia y escala por zoom.
- [ ] **Ritmo de ataque mucho más fluido**: hoy cada ronda vuelve a preguntar «¿seguir?» y corta el
      juego. Debe ser un combate continuo: se lanza el asalto, las rondas se resuelven seguidas con
      animación corta y el jugador solo decide cuándo retirarse (botón siempre a mano), con opción
      «asalto automático» que resuelve hasta conquistar o quedarse sin tropas.
- [ ] Resumen de bajas por asalto en una línea, no una ventana por ronda.

- [ ] **Efectos sonoros** (prioridad alta): audio sintetizado con WebAudio, sin ficheros ni
      licencias. Tambores al empezar turno, choque de armas y gritos al asaltar, fanfarria al
      conquistar, campanas al perder territorio, tic al colocar refuerzos. Botón de silencio
      persistente y respeto por el silencio del sistema. Nada de música hasta tener todo lo demás.

## Feedback 1-ene (tarde)

- [ ] **Colores únicos**: dos jugadores no pueden compartir color. Al entrar se asigna el primero
  libre; el color elegido se respeta si está disponible y, si no, se avisa.
- [ ] **Presencia P2P visible**: indicador de «estás en línea» y lista de rivales con su estado
  (en línea / ausente), última vez visto. Ping periódico y expiración.
- [ ] **Sala reutilizable**: misma sala entre días. El anfitrión reabre el código existente y los
  demás vuelven a entrar sin crear partida nueva.
- [ ] **Estado en localStorage sincronizado** (como a-pachas): la partida se guarda en el
  navegador y se recupera al volver; los clientes intercambian lo que les falta al coincidir.
  Debe funcionar con el anfitrión cerrado (cada uno guarda su copia y converge al reconectar).

## Siguiente

- [ ] Animación de conquista: la bandera del dueño ondea y el territorio cambia de color.
- [ ] Refuerzos visibles: las tropas nuevas *llegan* caminando desde la retaguardia.
- [ ] Niebla de guerra opcional (nubes que se disipan, como Chesstopia).
- [ ] Sonido: tambores al atacar, choque de armas, victoria.
- [ ] Tutorial de 3 pasos la primera vez.
- [ ] Estadísticas al final: territorios ganados, bajas, continentes.

## Herramientas de prueba (hecho)

- [x] `scripts/sim.mjs`: banco en Node puro, sin navegador. 20 partidas en ~1 s con 40 MB.
      Valida adyacencia, dados, invariantes (tropas, dueños, fases) y final de partida.
- [x] `?test=1&fast=1`: API de pruebas en la app para pruebas visuales cortas.
- [x] Los bots insisten hasta conquistar (antes hacían una ronda suelta y no cerraban partidas).

## Deuda técnica

- [ ] `scripts/autoplay.mjs` debe correr 30+ turnos sin avisos (ahora 10 y limpio salvo algún caso).
- [ ] Unificar `centerOf`/`screenOf` para que ninguna prueba reimplemente la proyección.
- [ ] **Probar P2P en cada tanda** (dos navegadores completos: crear sala, entrar por enlace,
      ver los dos generales, jugar un turno cada uno y comprobar que el estado converge).
- [ ] P2P: reconexión si el invitado recarga; aviso claro si el anfitrión se cae.
- [ ] P2P: 3+ jugadores y espectador.
- [ ] Revisar equilibrio: territorios de 3–4 casillas frente a otros de 40.
