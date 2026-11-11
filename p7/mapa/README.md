# Pokémon GO: avistamientos en el mundo con three.js

**Autoría:** [_Paula Lijun Nuez Hernández_](https://github.com/liezzz03)

**Vídeo de captura:**[vídeo](/p7/mapa/m-pokemon.mp4)

**Demo/Repositorio:** 

![GIF](/p7/mapa/m-pokemon.gif)

[CodeSandbox](https://codesandbox.io/p/sandbox/lively-shadow-6j6gnc)

## Descripción del trabajo realizado

Visualización en three.js de **296.021 avistamientos reales de Pokémon GO** sobre un **globo terráqueo con relieve**. Cada avistamiento tiene posición (latitud y longitud), hora local de aparición y especie. La animación recorre el periodo de datos y muestra qué Pokémon aparecen, dónde y cuándo.

El dibujo se hace en **dos capas combinadas**:

1. **Todos los avistamientos como puntos** coloreados por el tipo principal de la especie (agua azul, fuego naranja, planta verde...). Es la capa que enseña el patrón general: dónde se concentran los avistamientos y qué tipos dominan en cada zona.
2. **La especie elegida como sprites**: al elegir una especie en el panel, sus avistamientos pasan a dibujarse con la imagen del propio Pokémon. El resto de puntos se atenúan para dar contexto.

### Cómo está hecho

- **Globo con relieve (terrenos y mapas geográficos):** una `SphereGeometry` de 720×360 segmentos con `MeshPhongMaterial`, textura de día y de noche, y un **mapa de elevación** (GEBCO) aplicado como `displacementMap` (desplaza los vértices) y como `bumpMap` (sombreado fino del relieve), igual que en el ejercicio de terrenos de clase pero sobre una esfera. El relieve está exagerado y se puede ajustar. Se puede elegir entre elevación solo de tierra o con batimetría.
- **Día, noche y Sol real:** tres texturas posibles. En "Día y noche (Sol)" una luz direccional coloca el Sol según la hora UTC elegida (con la declinación de principios de septiembre) y la textura de noche se usa como mapa emisivo: aparecen las luces de las ciudades en la cara oscura.
- **Latitud/longitud a esfera:** cada avistamiento se coloca con `x = r·cos(lat)·cos(lon)`, `y = r·sin(lat)`, `z = -r·cos(lat)·sin(lon)`, que coincide con el mapeado uv de `SphereGeometry`. Así textura, relieve y datos quedan alineados.
- **Los datos se apoyan en el relieve:** el vertex shader de las dos capas muestrea **el mismo mapa de elevación** y eleva cada punto sobre el terreno, así que al acercarse a una zona montañosa los avistamientos siguen la superficie.
- **Rendimiento:** los ~300.000 puntos son un único `THREE.Points` con un `ShaderMaterial`. Cada punto lleva como atributos su hora de aparición, su especie y su tipo, y el filtrado temporal (ventana deslizante, acumulado o todo) y el color se calculan **en la GPU** con un uniform `uNow`. Así no se recorre ningún array en JavaScript en cada fotograma.
- **Sprites:** otro `THREE.Points` solo con las posiciones de la especie elegida. El fragment shader dibuja la imagen del Pokémon en cada punto (`gl_PointCoord`). Si falta el archivo del sprite se dibuja un círculo con el color del tipo y el número.
- **Datos binarios:** el dataset original (~400 MB en `.arff`) se convierte con `src/datos/preparar_datos.py` en un `pokemon.bin` de 3 MB (float32 y uint16 ordenados por tiempo), que el navegador carga con `fetch` y usa directamente como `TypedArray`. La ordenación temporal permite contar los avistamientos visibles con búsqueda binaria.
- **Cámara:** `OrbitControls` alrededor de la Tierra (arrastrar gira el globo). La velocidad de giro y de zoom y el plano `near` se adaptan a la altura sobre la superficie, para poder acercarse mucho sin perder precisión. El menú "Ir a" hace un vuelo suave a ciudades con muchos avistamientos sin atravesar el globo.
- **Ficha de la especie:** número, tipo, total de avistamientos, histograma por hora local del día y zona más activa.

### Interfaz

- **Panel (lil-gui):** especie, ir a una ciudad, reproducción, velocidad, modo temporal, ventana, instante; textura de la Tierra (día, noche, día y noche), hora UTC del Sol, tipo de relieve, exageración del relieve y brillo; tamaños, opacidad y mezcla aditiva.
- **Leyenda de tipos** (abajo a la derecha): un clic sobre un tipo filtra solo ese tipo.
- **Ficha** (abajo a la izquierda): resumen de los datos o estadísticas de la especie elegida.
- **Título con reloj** (arriba): fecha y hora local del instante mostrado y avistamientos en pantalla.

## Sobre los datos con el que esta hecho

- **Fuente:** Kaggle, [«Predict'em All»](https://www.kaggle.com/semioniy/predictemall) (usuario SemionKorchevskiy). Son avistamientos recogidos de mapas de la comunidad poco después del lanzamiento del juego. Revisa la licencia en la ficha del dataset.
- **Periodo:** solo del **2 al 8 de septiembre de 2016** (unos 6 días, la mayoría entre el 3 y el 6). Niantic no publica datos abiertos de avistamientos, así que no existe un conjunto más reciente.
- **Contenido:** 296.021 avistamientos, 144 especies de la primera generación y 98 zonas horarias. Se concentran en EE. UU., Canadá y Europa.
- **Hora local:** las horas son las **locales de cada avistamiento**, no UTC. La animación muestra, por tanto, el ritmo del día "en cada lugar" a la vez.
- **La columna `city` del dataset es una zona horaria** (por ejemplo, `New_York` agrupa todo el este de EE. UU.), así que no se usa para localizar nada. Los lugares del menú "Ir a" son ciudades reales con coordenadas aproximadas, y se cuentan los avistamientos a menos de ~55 km.
- **Tipos:** se muestra el tipo principal según la Pokédex actual (por ejemplo, Clefairy aparece como Hada, aunque en 2016 el juego aún no tenía ese tipo).

## Controles

| Acción | Control |
|---|---|
| Girar la Tierra y zoom | Arrastrar · rueda (acércate para ver el relieve) |
| Pausa / reproducir | `Espacio` |
| Retroceder / avanzar 1 hora de datos | `←` / `→` |
| Modo temporal: ventana / acumulado / todo | `1` / `2` / `3` |
| Elegir especie, ir a una ciudad, textura y relieve | Panel de la derecha |
| Filtrar por tipo | Clic en la leyenda |

## Estructura

- `src/pokemon-mapa.js`: toda la lógica (escena, shaders, interfaz).
- `src/datos/pokemon.bin` y `meta.json`: datos ya preparados.
- `src/texturas/`: texturas de día y de noche, y mapas de elevación (`relieve_tierra.jpg`, `relieve_batimetria.jpg`).
- `src/datos/preparar_datos.py`: convierte `300k.arff` en los archivos de `src/datos/` (`python src/datos/preparar_datos.py 300k.arff src/datos`).
- `src/datos/descargar-sprites.mjs`: descarga los sprites.

## Referencias

- Dataset: Kaggle, «Predict'em All», <https://www.kaggle.com/semioniy/predictemall>
- Sprites de los Pokémon: repositorio de PokéAPI, <https://github.com/PokeAPI/sprites>
- Texturas de la Tierra (día y noche): Solar System Scope, <https://www.solarsystemscope.com/textures/> (CC BY 4.0)
- Mapas de elevación (GEBCO) usados como `displacementMap`: NASA Visible Earth, <https://visibleearth.nasa.gov/images/73934/topography>, y la variante con batimetría, <https://sbcode.net/threejs/displacmentmap/> (ambas fuentes citadas en el ejercicio de terrenos de clase). Reescalados a 4096×2048 y 2576×1288 en escala de grises.
- three.js (`Points`, `ShaderMaterial`, `OrbitControls`): <https://threejs.org/docs/>
- `lil-gui`: <https://lil-gui.georgealways.com/>
- Scripts de la asignatura (S8): terrenos con `displacementMap` (`script_21_terreno.js`), transformación de latitud/longitud (`Map2Range`) y animación temporal de datos (Sitycleta).

---
_Pokémon y Pokémon GO son marcas de sus respectivos propietarios (Nintendo, Creatures Inc., GAME FREAK inc. y Niantic). Este es un proyecto académico sin ánimo de lucro y sin ninguna relación con ellos._
