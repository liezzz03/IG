# Stickman Runner

**Autoría:** [_Paula Lijun Nuez Hernández_](https://github.com/liezzz03)

**Vídeo de captura:** [vídeo](demo.mp4)

**Demo/Repositorio:** [CodeSandbox](https://codesandbox.io/p/sandbox/naughty-wilbur-nydznn)

https://github.com/user-attachments/assets/13832207-8f37-4541-b6ff-2a810a5343b5

En x2, el enlace del *vídeo de captura* lleva al original.

## Descripción del trabajo realizado

Juego de plataformas en three.js protagonizado por un **stickman** que debe recorrer un nivel de **7 tramos**, cada uno terminado en una bandera. El jugador puede **dibujar con el ratón** para crear puentes y rampas sobre los huecos, y la tinta es **sólida para la física**: el stickman camina sobre ella y los objetos que caen del cielo chocan contra ella, así que también sirve de escudo.

El juego combina **Ammo.js** (colisiones, cajas, rayos de suelo) y **tween.js** (animaciones de banderas, paredes, cámara, cartel de victoria y ambiente).

### Mecánicas

1. **Tinta:** se dibuja manteniendo el clic izquierdo. La tinta es limitada (barra en el panel) y se recupera al deshacer un trazo o al llegar a una bandera.
2. **Huecos:** hay que cruzarlos con puentes dibujados o saltando.
3. **Paredes agrietadas:** se rompen lanzándoles una caja con suficiente velocidad (el stickman coge la caja, se la pone sobre la cabeza y la lanza).
4. **Torres:** plataformas altas que obligan a dibujar rampas o a combinar salto y tinta.
5. **Lluvia de objetos:** tras la primera bandera empiezan a caer bolas y bloques. Antes de cada caída aparece un **aviso** (franja roja con "!") en la zona de impacto. Los que tocan suelo, tinta o caja desaparecen sin hacer daño.
6. **Banderas y dificultad:** cada bandera es un punto de control (restaura vidas y tinta). Con cada una cae más cantidad, más rápido y más grande, y el cielo pasa de día soleado a tormenta.
7. **Vidas:** 3 vidas. Si se pierden o se cae al agua, el stickman vuelve a la última bandera.
8. **Meta:** al llegar a la última bandera, el stickman levanta los brazos y **salta celebrando** mientras aparece el cartel de victoria.

### Cómo está hecho

- **Física con Ammo.js (en 2D sobre un motor 3D):** todos los cuerpos usan `setLinearFactor` y `setAngularFactor` para quedar bloqueados en el plano XY, de modo que el juego es 2D aunque la física sea 3D.
- **La tinta como objeto físico:** el trazo se divide en **segmentos de 0,3 unidades**. Cada segmento es un `Mesh` más un `btBoxShape` estático colocado y rotado según la dirección del trazo, con un pequeño solape para que no queden huecos. La posición del ratón se convierte a coordenadas del mundo con un `Raycaster` que corta un plano en z = 0. Cada segmento consume tinta según su longitud, y se pueden deshacer trazos (la tinta se devuelve).
- **Stickman:** cápsula (`btCapsuleShape`) con fricción 0 y rotación bloqueada, movida directamente por velocidad. El cuerpo gráfico está hecho con cilindros y esferas, y las piernas y brazos cuelgan de **pivotes** que se balancean al caminar, saltar o llevar una caja.
- **Detección de suelo con rayos:** `rayTest` con tres rayos bajo los pies y una máscara de colisión que ignora al jugador y a los objetos que caen, para poder saltar solo cuando se pisa algo.
- **Grupos de colisión:** los objetos que caen (`FALL_GROUP`) chocan con el suelo, la tinta y las cajas, pero no con el jugador. El golpe al stickman se comprueba aparte por distancia, lo que permite quitar una vida sin que el cuerpo reaccione con un empujón físico.
- **Bandera que ondea y cambia de color:** la tela es un `PlaneGeometry` con varios segmentos cuyos vértices se desplazan cada fotograma con una onda sinusoidal (más amplitud lejos del mástil). Al pasar el stickman, el color cambia de rojo a verde y un tween (`Back.Out` con `yoyo`) agranda y encoge la tela.
- **Tweens usados (tween.js):** pulso de las banderas, giro del anillo de la meta, fragmentos de las paredes al romperse (salen despedidos, giran y se encogen), desaparición de los objetos caídos, destello rojo al recibir un golpe, aparición y desvanecimiento de los mensajes, oscurecimiento del ambiente al subir la dificultad, balanceo de los árboles, transición de cámara 2D↔3D, cartel de victoria elástico (`Elastic.Out`) y salto de celebración (`yoyo` + `repeat(Infinity)`).
- **Texturas procedurales:** todas las texturas (hierba, tierra, piedra, ladrillo, oro, meteoritos...) se generan con **canvas 2D** y una semilla, sin cargar imágenes. Se usa un generador de números pseudoaleatorio para que sean reproducibles.
- **Iluminación y sombras:** `HemisphereLight` más `DirectionalLight` con sombras (`shadowMap` 2048×2048) que sigue al jugador.
- **Doble aspecto 2D/3D:** el juego empieza en un estilo **blanco y negro plano** (materiales `MeshBasicMaterial`) y puede cambiar a una vista **3D texturizada**. La vista 2D se consigue aplastando el mundo en z (`world.scale.z = 0.02`), y la transición anima a la vez la cámara y esa escala.
- **Escenario:** montañas y nubes con **parallax**, sol, agua, árboles que se mecen y **hierba con viento** (`InstancedMesh`, cada brizna con su fase). Cuando la dificultad sube aparece lluvia.
- **Nivel generado por código:** `generateLevel()` construye el recorrido a partir de una lista de tramos (`PLAN`) con combinaciones de huecos, paredes y torres, y coloca las cajas y las banderas.

### Interfaz

- **Panel (arriba a la izquierda):** bandera actual, vidas, vista, tiempo, barra de tinta, barra de recorrido y si se lleva una caja, junto con los controles y un botón para cambiar de vista.
- **Mensajes:** avisos al llegar a cada bandera, al quedarse sin vidas, etc.
- **Cartel de victoria** con el tiempo final.
- **Marca de autoría** en pantalla.

## Controles

| Acción | Control |
|---|---|
| Mover | `A` / `D` |
| Saltar | `W` / `Espacio` |
| Dibujar | Clic izquierdo (mantener) |
| Deshacer trazo / borrar todo | `Z` / `C` |
| Coger / soltar caja | `F` |
| Lanzar caja | `E` |
| Cambiar vista 2D / 3D | `V` o botón del panel |
| Rotar cámara (en 3D) | Clic derecho (arrastrar) · rueda para zoom |
| Reiniciar partida | `R` |

## Estructura

- `index.html`: página de entrada.
- `script_49_stickman.js`: toda la lógica (nivel, física, dibujo, jugador, tweens, escenario e interfaz).
- `package.json`: dependencias (`three`, `ammojs-typed`, `@tweenjs/tween.js`) y scripts de Parcel (`npm start`, `npm run build`).

## Referencias

- three.js (`Raycaster`, `InstancedMesh`, `OrbitControls`, `CanvasTexture`): <https://threejs.org/docs/>
- tween.js: <https://github.com/tweenjs/tween.js>
- Ammo.js (`ammojs-typed`): <https://github.com/kripken/ammo.js> · <https://github.com/giniedp/ammojs-typed>
- Bullet Physics (documentación de las clases que expone Ammo.js): <https://pybullet.org/Bullet/BulletFull/>
- Scripts y ejemplos de la asignatura: texturas, iluminación, tween.js y Ammo.js.
- Asistente de IA: usé **Gemini** como apoyo puntual. La [conversación](https://share.gemini.google/HYfi89XoTAlz) es una reconstrucción de las preguntas que se hizo puesto que se perdió la original.

---
_Proyecto académico para el curso 2026/2027._
