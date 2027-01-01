# Cola de trabajo

**Regla de cada tanda**: implementar 2-3 cosas, pasar la batería (vitest, sim, stress,
full-check, P2P) y desplegar UNA vez. Nada a medias en producción.

## Hecho
- Jugar sin anfitrión (acción local en cola + aviso + reintento cada 10 s)
- Estadísticas al final, P2P con 3 jugadores, niebla opcional, tutorial, refuerzos caminando
- Balance de territorios, tropas sobre tierra, colores únicos, presencia, persistencia por sala
- Sonido sintetizado, asalto continuo, soldados con figura, bots que cierran partidas

## Pendiente (en orden)
- [ ] **Resincronización completa al volver el anfitrión**: el canal PeerJS no siempre se
      reabre; hoy las jugadas quedan en cola y se envían cuando vuelve la conexión.
      Siguiente intento: crear un peer nuevo con id distinto y reconectar con reintentos largos.
- [ ] **Modo espectador**: entrar a ver sin ocupar plaza.
- [ ] Reabrir sala conservando el rol de anfitrión al recargar (hoy reintenta 3 veces).
