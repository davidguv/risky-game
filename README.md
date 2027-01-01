# Risky 🦞🌍

**Risk clásico, entre navegadores, sin servidor de juego.** Interfaz y dinámicas al estilo
[Chesstopia](https://github.com/lusob/chesstopia): mapa isométrico low-poly, botones de goma y
todo pensado para el móvil. El P2P sigue la receta de [a-pachas](https://github.com/lusob/a-pachas)
y [cauce](https://github.com/lusob/cauce): PeerJS Cloud para el empalme, WebRTC con DTLS para los
datos y TURN público cuando la red no deja abrir el paso.

Juega: https://davidguv.github.io/risky-game/

## Qué hay dentro

- **Tablero clásico**: 42 territorios, 6 continentes, adyacencias del Risk de mesa (incluidos
  Alaska–Kamchatka y Brasil–África del Norte) y fichas sobre la silueta real de Natural Earth.
- **Reglas completas**: reparto inicial 20/25/30/35/40 tropas por jugador, refuerzos
  (territorios/3, mínimo 3) más bonus de continente, ataque con hasta 3 dados contra 2, conquista
  y ocupación, una maniobra de movimiento por turno, cartas (cambio 4/6/8/10/12/15…) y victoria
  por conquista total.
- **Salas por enlace**: el anfitrión crea la partida (`?s=CODIGO`), comparte el enlace y es la
  única fuente de verdad (dados, cartas y orden de acciones). Hasta 6 generales.
- **Móvil primero**: un dedo panea, dos dedos hacen zoom, doble toque acerca; HUD translúcido y
  bandeja de acciones flotante.
- **Modo en solitario**: juega contra 1–5 rivales con IA (fácil, normal, difícil) que usan las
  mismas reglas, los mismos dados y las mismas acciones que tú. No necesita red: perfecto para
  practicar o para comprobar que todo funciona.
- Sin cuentas, sin anuncios y sin backend. La partida vive en los navegadores.

## Cómo se juega

1. Escribe tu nombre, elige color y crea la partida.
2. Comparte el enlace: cada rival entra con el código.
3. El anfitrión pulsa **Comenzar**: el mundo se reparte al azar.
4. Cada turno: coloca refuerzos, ataca a los vecinos y haz una maniobra de movimiento.
5. Gana quien se quede con todos los territorios.

O pulsa **Jugar solo contra la máquina** y elige rivales y nivel. Los bots juegan con
`src/bot.js`: misma API de acciones que un humano, así que no pueden hacer nada que no puedas tú.

## Desarrollo

```bash
npm install
npm run dev      # esbuild en watch + servidor estático en 8080
npm test         # vitest: tablero, reparto, reducer, batallas
npm run build    # bundle minificado a app.js + copia de estilos (sin compilar nada más)
npm run e2e      # Playwright: dos navegadores, crear sala y entrar
```

### Estructura

```
index.html, styles.css, app.js   # sitio publicado tal cual (sin paso de compilación en Pages)
src/
  app.js           escenas, salas, turnos y diálogos
  rules.js         reducer determinista del Risk clásico (compartido por todos los clientes)
  board.js         42 territorios, continentes y adyacencias
  board-render.js  tablero isométrico con PixiJS (mar, isla low-poly, fichas)
  net.js           sesión P2P: PeerJS + WebRTC, sync del anfitrión y ICE con TURN público
  bot.js           rivales con IA (fácil/normal/difícil) sobre el mismo reducer
  hud.js, ui.js    HUD estilo Chesstopia, hojas modales y combate
  icons.js         iconos SVG propios (sin emojis del sistema)
tools/build-map.mjs  genera src/world-map.js desde Natural Earth 110m (dominio público)
vendor/peerjs.min.js PeerJS (MIT) vendorizado
```

### Cómo funciona el P2P

- Cada navegador tiene un id anónimo; el anfitrión reserva `risky-<código>` en PeerJS Cloud y cada
  invitado usa un id propio y se conecta a él.
- Al abrirse el canal de datos, el anfitrión envía la lista completa de acciones (`sync`); a partir
  de ahí, cada acción nueva (`{from, action}`) viaja al resto y todos la reducen en el mismo orden.
- STUN públicos y TURN de VDO.Ninja como relé cuando es necesario; si cambias de red, con un
  candado de `iceRestart` el navegador puede atascarse: basta recargar y entrar al mismo enlace.

## Despliegue en GitHub Pages

1. `npm run build` deja `app.js`, `styles.css` y `.nojekyll` listos en la raíz.
2. Sube la raíz del repositorio a la rama `main`.
3. **Settings → Pages → Deploy from a branch → main / (root)**.
4. Debe servirse por HTTPS (GitHub Pages ya lo hace): WebRTC y el portapapeles lo exigen.

## Licencias

Código bajo MIT. PeerJS (MIT) en `vendor/`. Silueta de continentes: Natural Earth (dominio
público). Tipografía Baloo 2 (SIL OFL) vía Google Fonts.
