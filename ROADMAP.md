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

## Siguiente

- [ ] Animación de conquista: la bandera del dueño ondea y el territorio cambia de color.
- [ ] Refuerzos visibles: las tropas nuevas *llegan* caminando desde la retaguardia.
- [ ] Niebla de guerra opcional (nubes que se disipan, como Chesstopia).
- [ ] Sonido: tambores al atacar, choque de armas, victoria.
- [ ] Tutorial de 3 pasos la primera vez.
- [ ] Estadísticas al final: territorios ganados, bajas, continentes.

## Deuda técnica

- [ ] `scripts/autoplay.mjs` debe correr 30+ turnos sin avisos (ahora 10 y limpio salvo algún caso).
- [ ] Unificar `centerOf`/`screenOf` para que ninguna prueba reimplemente la proyección.
- [ ] **Probar P2P en cada tanda** (dos navegadores completos: crear sala, entrar por enlace,
      ver los dos generales, jugar un turno cada uno y comprobar que el estado converge).
- [ ] P2P: reconexión si el invitado recarga; aviso claro si el anfitrión se cae.
- [ ] P2P: 3+ jugadores y espectador.
- [ ] Revisar equilibrio: territorios de 3–4 casillas frente a otros de 40.
