# Pruebas visuales: cómo mirar sin reventar el contexto

## Regla de oro
Cada `view_image` mete una imagen en el contexto de la sesión y **se queda ahí**. En una sesión
larga se acumulan y llega un momento en que el proveedor rechaza la petición entera:

> 400 Total number of images exceeds the maximum allowed of 100

Eso tumbo una tanda automatica. No es un fallo de la red: es presupuesto de imagenes agotado.

## Cómo trabajar entonces
1. **Una captura por comprobación**, no una ráfaga de 3-4 tiempos. Si hace falta ver el
   movimiento, se comprueba con datos (`fx.children.length`) y se captura **un solo** fotograma.
2. **Recortar antes de mirar**: PIL para quedarse con la zona que importa.
3. **Borrar las capturas viejas** al empezar cada tanda:
   `rm -f /tmp/visual/*.png /tmp/*.png`
4. **Preferir números cuando el fallo es numérico**: encuadre, zoom, solapes y tamaños se miden
   con `getBoundingClientRect()` y no necesitan imagen. La imagen es para lo que SOLO se ve:
   estilo, legibilidad, fealdad.
5. Si el contexto ya va cargado, **terminar la tanda mirando como mucho 2 imágenes**.

## Qué sí hay que mirar siempre con los ojos
- Que el mapa llene la pantalla y no haya océano vacío de más.
- Que los números de tropas se lean.
- Que el marcador no tenga palabras pegadas.
- Que los sprites no parezcan manchas.

Todo lo demás, a base de medidas.

## Cómo lo aplica la tanda automática
El script de la tanda (`scripts/tanda.sh` si existe) debe:
- borrar `/tmp/visual/*.png` y `/tmp/*.png` al empezar
- mirar como máximo 2 capturas
- apoyarse en `scripts/visual-ligero.mjs` (medidas) para el resto

Si vuelve a fallar por «too many images», el aviso llegará otra vez: entonces hay que reducir
más el número de capturas, no reintentar igual.
