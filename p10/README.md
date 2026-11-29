# Prado soleado

**Autoría:** [_Paula Lijun Nuez Hernández_](https://github.com/liezzz03)

**Demo/Repositorio:** [CodeSandbox](https://codesandbox.io/p/sandbox/escena-inicio-vr-ig-forked-tw7pts)


## Descripción del trabajo realizado

Escena de realidad virtual con WebXR y three.js: un prado soleado rodeado de montañas, con árboles, arbustos, flores, un estanque y unos objetos que se pueden coger con las manos. La escena se puede transformar con los mandos: se pueden plantar nuevos elementos, moverse por el terreno y cambiar el momento del día.

El punto de partida fue la escena de inicio de la asignatura (suelo, árboles sencillos, tres objetos agarrables y un láser). Sobre ella se ha hecho lo siguiente:

- **Entorno:** cielo con degradado azul y disco solar propio (shader), nubes que se desplazan, montañas lejanas con cimas nevadas, niebla atmosférica, estanque con piedras, rocas, hierba y cientos de flores repartidas con instancias.
- **Árboles y arbustos:** modelados con geometrías deformadas con ruido, con tronco, ramas y copas en varios verdes.
- **Brisa:** la hierba, las flores y las hojas se mueven con el viento mediante un shader. El viento tiene ráfagas, y los árboles y arbustos también se balancean.
- **Ambiente:** partículas de polen flotando y sombras suaves proyectadas por el sol.

### Mecánicas

- **Plantar:** se previsualiza una planta semitransparente en el punto del suelo al que se apunta con el mando izquierdo y se coloca al confirmar. Aparece con una pequeña animación de rebote.
- **Tipos de planta:** arbusto, árbol o ramillete de flores.
- **Tamaño:** antes de colocar la planta se puede agrandar o reducir con el stick.
- **Deshacer:** elimina la última planta colocada.
- **Teletransporte:** el jugador se desplaza al punto del suelo que señala el mando izquierdo.
- **Giro:** giros de 30° a izquierda o derecha, sin giro continuo para evitar mareos.
- **Día y atardecer:** transición suave en la que cambian los colores del cielo, la posición y el color del sol, la luz ambiental, la niebla y el tono de las nubes.
- **Objetos agarrables:** un cilindro de madera, una caja y una esfera con la textura de la Tierra. Se cogen con el mando derecho acercándolo y manteniendo el gatillo. Con el mando izquierdo se puede traer un objeto señalado hasta la mano.

## Controles

| Acción | Control |
|---|---|
| Mostrar la previsualización de la planta | Mando izquierdo, botón X |
| Colocar la planta en el punto señalado | Mando izquierdo, botón X (segunda pulsación) |
| Cancelar la previsualización | Mando izquierdo, botón Y |
| Deshacer la última planta | Mando izquierdo, botón Y (sin previsualización activa) |
| Cambiar el tipo de planta (arbusto, árbol, flores) | Mando derecho, botón A |
| Agrandar o reducir la planta antes de colocarla | Mando izquierdo, stick adelante o atrás |
| Teletransportarse al punto señalado | Mando izquierdo, gatillo |
| Girar 30° | Mando derecho, stick izquierda o derecha |
| Cambiar entre día y atardecer | Mando derecho, botón B |
| Coger un objeto | Mando derecho, acercarlo y mantener el gatillo |
| Traer un objeto señalado a la mano | Mando izquierdo, botón de agarre (grip) |

## Estructura

```
.
├── index.html # Escena, lógica de los mandos y todos los efectos
├── style.css # Estilos mínimos de la plantilla
├── package.json # Dependencias de la plantilla
└── README.md
```

Todo el código de la escena está en `index.html`, organizado en este orden: render y cámara, mundo (cielo, luces, suelo, vegetación, montañas, nubes), controles y bucle de animación.

Para probarlo en local hay que servir la carpeta desde un servidor (`npm start`), ya que las texturas y los módulos se cargan desde internet.

## Referencias

- [three.js](https://threejs.org/) r126, incluidos los módulos `VRButton` y `XRControllerModelFactory`.
- [Texturas de los ejemplos de three.js](https://github.com/mrdoob/three.js/tree/dev/examples/textures): hierba, madera, caja y mapa de la Tierra.
- [WebXR Device API](https://developer.mozilla.org/es/docs/Web/API/WebXR_Device_API) y su perfil de mandos `xr-standard` (MDN).

---
_Proyecto académico para el curso 2026/2027._
