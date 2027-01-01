# Cola de trabajo

**Regla de cada tanda**: implementar 2-3 cosas, pasar la batería (vitest, sim, stress,
full-check, P2P) y desplegar UNA vez. Nada a medias en producción.

## Hecho
- Niebla de guerra opcional, tutorial de 3 pasos, refuerzos que caminan
- Balance de territorios (41:1 → 16:1), tropas siempre sobre tierra
- Colores únicos, presencia P2P, persistencia por sala, continuar partida
- Sonido sintetizado, asalto continuo sin dados, soldados con figura
- Bots que cierran partidas, banco de pruebas en Node

## Pendiente (en orden)
- [ ] **Estadísticas al final de partida**: territorios ganados, bajas infligidas/recibidas,
      continentes, turnos. Se guardan por sala y se ven en la pantalla de victoria.
- [ ] **P2P con 3-4 jugadores** (hoy probado con 2): verificar que todos convergen.
- [ ] **Modo espectador**: entrar a ver sin jugar.
- [ ] Reanudar partida con el anfitrión cerrado (cada uno juega su copia y converge al volver).
