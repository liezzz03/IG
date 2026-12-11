# Bolos VR/AR

**Autoría:** [_Paula Lijun Nuez Hernández_](https://github.com/liezzz03) y [_Houyame Liazidi Daoudi_](https://github.com/SaturnAco)

**Repositorio:** [CodeSandbox](https://codesandbox.io/p/sandbox/pedantic-volhard-2vcvq7)

## Descripción del trabajo realizado

Juego de **bolos** en three.js con **WebXR**. Se puede jugar en **realidad virtual**, dentro de una bolera de ambiente retro con neones, o en **realidad aumentada**, con la pista colocada sobre el suelo real, tanto desde un **móvil/tablet** como desde unas **gafas Meta** con paso de cámara. La partida sigue las **reglas reales del bowling** (10 frames, strikes, semiplenos y décimo frame especial) y la física de la bola y los bolos se simula con **Ammo.js**.

### Modos de juego

| Modo | Dispositivo | Cómo se coloca la pista | Cómo se lanza |
|---|---|---|---|
| **VR** | Gafas VR | Fija, dentro de la sala de bolera | Agarrar la bola con el gatillo, balancear el brazo y soltar |
| **AR móvil/tablet** | Móvil o tablet con ARCore | Se toca sobre el suelo detectado (hit-test) | Botones ◀ ▶ para orientar y toque para lanzar |
| **AR en gafas** | Gafas Meta (paso de cámara) | Aparece delante de ti, sobre tu suelo | Igual que en VR, pero sin sala virtual |

### Mecánicas

1. **Lanzamiento en VR y en gafas:** con el gatillo se agarra la bola, se balancea el brazo hacia delante y se suelta. La velocidad sale del movimiento real de la mano en los últimos 150 ms. El **stick izquierdo** ajusta la dirección.
2. **Lanzamiento en móvil/tablet:** se toca para colocar la pista, los botones ◀ ▶ orientan la bola y un toque lanza.
3. **Soltar antes de tiempo:** si se suelta la bola sin impulso hacia delante, sale hacia atrás y manda a volar a un espectador.
4. **Puntuación oficial:** 10 frames con dos bolas cada uno, bonificación de strike (siguientes dos tiradas) y de semipleno (siguiente tirada), y hasta tres bolas en el décimo frame. El marcador muestra el resultado de cada frame con `X` (strike) y `/` (semipleno).
5. **Evaluación de los bolos:** pasados 5,5 segundos desde el lanzamiento, un bolo cuenta como derribado si está inclinado, ha caído por debajo de cierta altura o se ha salido de la pista. Los bolos caídos se retiran y, al terminar el frame, se recoloca el set completo.
6. **Celebraciones:** al hacer strike o semipleno, los espectadores y los jugadores de las pistas vecinas saltan con los brazos en alto y cruza la sala una **pancarta** ("¡STRIKE!" / "¡SEMIPLENO!"). La de strike lanza por los aires a los NPC que toca y la de semipleno los arrastra con ella. Después todos vuelven corriendo a su sitio.
7. **Fin de partida:** al terminar el décimo frame se muestra la puntuación final y se puede reiniciar.

### Cómo está hecho

- **Física con Ammo.js:** la bola es un `btSphereShape` de masa 3, los bolos son `btCylinderShape` de masa 0,2 y la pista, las canaletas, las paredes laterales y el fondo son cajas estáticas (`btBoxShape`). La simulación avanza con un paso fijo de 1/120 s para que los choques entre bolos sean estables.
- **Colocación de los bolos:** los 10 bolos se generan en triángulo (4 filas) con separación calculada con la altura de un triángulo equilátero (`SP * 0.866`).
- **Geometría de los bolos:** cada bolo es una `LatheGeometry` creada a partir de un perfil de revolución, con un anillo rojo (`TorusGeometry`) como detalle.
- **Lanzamiento con mando:** se guarda un historial de posiciones de la mano (en coordenadas locales de la pista) y al soltar se calcula la velocidad media de los últimos 150 ms. Si la componente hacia la pista supera un umbral, se lanza la bola con velocidad limitada y escalada. Si no, se activa el "tiro hacia atrás".
- **Detección del tipo de AR:** al abrir la sesión se comprueba `sess.domOverlayState`. Si existe, es un móvil/tablet y se usa el espacio de referencia `local`. Si no, son unas gafas y se usa `local-floor`.
- **AR en móvil/tablet:** se usa la API **hit-test** de WebXR con un rayo desde el visor. Un anillo marca el suelo detectado y, al tocar, la pista se coloca allí, orientada según hacia dónde mira la cámara. La interfaz es un **DOM overlay** con HTML.
- **AR en gafas:** no hay hit-test ni DOM overlay. La pista se coloca a 0,8 m delante del usuario, a la altura del suelo (`placeInFront()`), y el marcador se dibuja sobre la pista como en VR. El fondo de la escena es transparente para ver el entorno real.
- **Botones del mando izquierdo:** en gafas se leen los botones del `gamepad` del mando izquierdo. **X** reinicia la partida e **Y** recoloca la pista delante del usuario, con detección de flanco para que cada pulsación actúe una sola vez.
- **Marcador en 3D:** es un `Mesh` con una **`CanvasTexture`** que se redibuja solo cuando cambia el texto, con ajuste automático del tamaño de fuente para que siempre quepa.
- **Mandos:** `XRControllerModelFactory` muestra el modelo real de cada mando y el stick se lee desde el `gamepad` del `inputSource` izquierdo.
- **NPC procedurales:** espectadores y jugadores se construyen con cilindros y esferas (piernas, torso, cabeza, ojos y brazos con pivote). Tienen una pequeña máquina de estados (`idle`, `fly`, `down`, `wait`, `run`, `carried`) para volar, caer al suelo, esperar, volver corriendo y ser arrastrados por la pancarta.
- **Pistas vecinas:** cuatro pistas adicionales con sus propios bolos, donde un NPC lanza en bucle y los bolos desaparecen de forma aleatoria (con un 30 % de probabilidad de strike).
- **Sala de bolera (solo en VR):** moqueta, paredes, techo, cartel de neón, tubos de luz de colores, lámparas sobre cada pista, bancos, mesitas con lámpara, **bola de discoteca** giratoria, luces de colores que pulsan y **partículas de polvo** (`Points` con mezcla aditiva).
- **Texturas procedurales:** la madera de la pista, la moqueta, el cartel de neón y las pancartas de strike y semipleno se generan con **canvas 2D**, sin cargar ninguna imagen.
- **Iluminación y sombras:** `HemisphereLight` general, una `DirectionalLight` con sombras sobre la pista (`shadowMap` 1024×1024) y tres `PointLight` de color en la sala.
- **Panel de errores:** los errores de JavaScript y las promesas rechazadas se capturan y se muestran en pantalla (`showErr`), y el bucle de render va dentro de un `try/catch`. Así se pueden depurar fallos directamente en las gafas o el móvil, donde no hay consola a mano.
- **Dependencias por CDN:** three.js (r126) y Ammo.js (versión WASM de los ejemplos de three.js), cargados desde unpkg, sin necesidad de instalar ni compilar nada.

### Interfaz

- **VR y gafas:** panel 3D sobre la pista con el frame actual, la bola, los puntos, el resultado de cada frame y mensajes de ayuda ("Gatillo: agarrar la bola", "Balancea el brazo hacia delante y suelta"…).
- **AR móvil/tablet:** barra superior con el marcador, mensajes de ayuda en pantalla y botones **◀**, **Recolocar pista**, **Reiniciar**, **Salir** y **▶**.
- **Menú inicial** con las instrucciones de cada modo y los botones de acceso, que se deshabilitan si el dispositivo no lo admite.

## Controles

| Acción | VR | AR en gafas | AR móvil/tablet |
|---|---|---|---|
| Orientar la bola | Stick izquierdo | Stick izquierdo | `◀` / `▶` |
| Agarrar la bola | Gatillo | Gatillo | – |
| Lanzar | Balancear el brazo y soltar el gatillo | Balancear el brazo y soltar el gatillo | Tocar la pantalla |
| Colocar la pista | – | Botón `Y` (delante de ti) | Tocar sobre el anillo del suelo |
| Recolocar pista | – | Botón `Y` | Botón "Recolocar pista" |
| Reiniciar partida | Botón `X` o gatillo (al terminar) | Botón `X` o gatillo (al terminar) | Botón "Reiniciar" |
| Salir | Botón del visor | Botón del visor | Botón "Salir" |

## Estructura

- `index.html`: página de entrada, con la lógica del juego (física, pistas, NPC, modos VR/AR e interfaz).
- `styles.css`: estilos de la interfaz (menú inicial, marcador y botones del modo AR).
- `package.json`: configuración del proyecto para el entorno de CodeSandbox.

> Hay que servirlo por **HTTPS** (WebXR lo exige) y abrirlo desde un navegador compatible, por ejemplo Meta Quest Browser para VR o Chrome en Android para AR.

## Referencias

- three.js (`LatheGeometry`, `CanvasTexture`, `XRControllerModelFactory`, WebXR): <https://threejs.org/docs/>
- WebXR Device API (sesiones inmersivas, hit-test, DOM overlay): <https://immersive-web.github.io/webxr/>
- Ammo.js: <https://github.com/kripken/ammo.js>
- Bullet Physics (documentación de las clases que expone Ammo.js): <https://pybullet.org/Bullet/BulletFull/>
- Reglas de puntuación de los bolos: <https://es.wikipedia.org/wiki/Bolos>
- Scripts y ejemplos de la asignatura: texturas, iluminación, Ammo.js y WebXR.
- Claude como asistente de IA para realizar el proyecto.

---
_Proyecto académico para el curso 2026/2027._
