# Identidad visual de Risky

> Decidida para acabar con la mezcla sin criterio. Una sola dirección, aplicada a todo.

## La dirección: «atlas de guerra ilustrado»

Un mapa de campaña pintado a mano, visto en perspectiva, con objetos que tienen volumen real.
Ni juguete de plástico, ni vector plano, ni pixel art.

**La regla que lo unifica todo:** todo lo que tiene volumen es 3D pre-renderizado; todo lo que es
superficie (casilla, mar, costas) es pintura plana con textura. Nunca al revés.

## Qué queda prohibido a partir de ahora

- Mezclar un objeto dibujado a mano al lado de uno 3D en la misma capa.
- Colores puros y saturados (el `#e0443f` chillón, el `#95dc5e` fluorescente).
- Llamar «rombo» a un hexágono. Se dice hexágono, y el código debería llamarse igual.

## Paleta: desaturada y con peso

El terreno manda; las facciones son acentos, no fluorescentes.

### Terreno (base del mapa)

| clima | hierba | bosque | montaña | canto |
|-------|--------|--------|---------|-------|
| meadow | `#8fbf72` | `#79a862` | `#a3bd7e` | `#8a6b4a` |
| desert | `#dcc08a` | `#c9ab77` | `#cfae80` | `#b08a55` |
| jungle | `#6fa85c` | `#5c934c` | `#82a866` | `#7d6244` |
| stone | `#a8b98a` | `#93a878` | `#b3b9a6` | `#8d8275` |
| isles | `#86bd8c` | `#72ab7c` | `#9bbd8a` | `#c4b28c` |
| snow | `#dfe8ee` | `#d2dfe7` | `#dae4eb` | `#a8bfd0` |

### Agua (tres profundidades, no dos)

| zona | valor | uso |
|------|-------|-----|
| orilla | `#7cc4d9` | casilla que toca tierra |
| mar    | `#2f7ba8` | 1-2 casillas de la costa |
| océano | `#1d4f73` | mar abierto |

El agua tiene que leerse como **volumen**: oscurece al alejarse de la costa.

### Facciones (acentos, no neones)

| nombre | base | claro | oscuro |
|--------|------|-------|--------|
| Carmesí | `#b8433d` | `#d4726c` | `#7a2420` |
| Cobalto | `#35618f` | `#6d93bd` | `#1e3a57` |
| Jade | `#2e8b7d` | `#63b3a5` | `#1a574d` |
| Ámbar | `#c08a2e` | `#dfb35f` | `#7d5715` |
| Violeta | `#7a5a9e` | `#a98bc7` | `#4a3363` |
| Turquesa | `#2b8f96` | `#66bcc1` | `#155257` |

Ninguna facción puede acercarse al verde del terreno: por eso Jade es verde azulado y Cobalto es
azul grisáceo.

## Luz

Un solo sol, cálido, desde arriba a la izquierda. Sombra proyectada a la derecha. Sin excepciones:
si un objeto tiene luz de otro lado, se rehace.

## Casillas

Hexágono con **canto visible** (el `side` de la paleta, 2-3 px). Sin canto, el mapa parece una
manta de pegatinas. El canto es lo que da la sensación de relieve.

## Lo que hay que poder decir del juego en una frase

«Es un mapa de guerra pintado, con ejércitos de verdad encima.»

Si algo que se añade no encaja en esa frase, no entra.
