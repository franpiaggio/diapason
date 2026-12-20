# Diapasón

[Practicar en el navegador](https://franpiaggio.github.io/diapason/) · [Do mayor, paso 5 de 14](https://franpiaggio.github.io/diapason/?modo=arp&raiz=0&tipo=major&pos=0&paso=4) · [Do maj7, paso 8 de 16](https://franpiaggio.github.io/diapason/?modo=arp&raiz=0&tipo=maj7&pos=0&paso=7)

Explorá arpegios, escalas y acordes en una guitarra 3D. Tocá una nota en el mástil, en la tablatura o en la partitura para escucharla y ver la posición de la mano. El número naranja indica qué dedo usar.

## Cómo practicar

- Arrastrá el mástil para girarlo. Cambiá la cámara o activá la vista para zurdos.
- En **Acordes**, activá **Solo acorde** para escuchar un rasgueo de cuatro pulsos. Cambiá de tónica, tipo o posición para escucharlo de nuevo. Con **Repetir** podés dejarlo en bucle. Desactivá **Solo acorde** para volver al arpegio.
- Usá la barra espaciadora para reproducir o pausar y las flechas para recorrer las notas.
- Ajustá el tempo y activá el metrónomo. Para repetir un tramo, marcá el inicio y el final con **A–B**. Una tercera pulsación borra la selección.
- El botón de compartir copia un enlace a la posición actual con la tónica, el tempo, la cámara y la vista elegida.

Probá [La♭ mayor sin arpegio en la vista en ángulo](https://franpiaggio.github.io/diapason/?modo=chord&raiz=8&tipo=major&pos=0&cam=side&solo=1), [La menor con partitura](https://franpiaggio.github.io/diapason/?modo=scale&raiz=9&tipo=minor&vista=partitura) o [Do mayor abierto](https://franpiaggio.github.io/diapason/?modo=chord&raiz=0&tipo=major&pos=0).

## Desarrollo local

Desde la raíz del proyecto, con Node.js 22 o posterior, ejecutá lo siguiente.

```sh
npm ci
npm run dev
```

Abrí [localhost:4173](http://localhost:4173/). El servidor sólo expone `public/` en tu computadora. Recargá para ver los cambios. Si el puerto está ocupado, usá `PORT=4174 npm run dev`.

## Pruebas y publicación

```sh
npm test
npm run build
```

Las pruebas cubren 967 combinaciones de ejercicio, tonalidad y posición. También verifican los movimientos de la mano, la notación, los recursos y las respuestas del servidor.

La compilación genera `docs/index.html` con los sonidos, el código y las fuentes integrados. Podés abrirlo directamente sin conexión. Para publicar cambios, subí las fuentes y la carpeta `docs/` actualizada a `main`. En **Settings → Pages**, elegí **Deploy from a branch**, rama **main**, carpeta **/docs**.

## Créditos

- Digitaciones adaptadas de [Acordate](https://github.com/franpiaggio/acordate).
- Malla derivada de [WebXR Input Profiles](https://github.com/immersive-web/webxr-input-profiles), MIT. Aviso completo en `public/src/mano/malla.js`.
- Guitarra de nylon de MusyngKite, vía [midi-js-soundfonts](https://github.com/gleitz/midi-js-soundfonts), [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Se ajusta la afinación durante la reproducción.
- Contornos de [Bravura](https://github.com/steinbergmedia/bravura), Steinberg, e [Inter](https://rsms.me/inter/), SIL OFL 1.1. Avisos en `public/src/simbolos.js` y `public/assets/Inter-LICENSE.txt`.
