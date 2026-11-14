# Ilusión óptica de rombos con shaders de fragmentos

**Autoría:** [_Paula Lijun Nuez Hernández_](https://github.com/liezzz03)

**Demo/Repositorio:**

![GIF](/p8/shader/shader.gif)

[Editor de The Book of Shaders](http://editor.thebookofshaders.com/) | [CodeSandbox](https://codesandbox.io/p/sandbox/8cvf5r)

## Descripción del trabajo realizado

*Shader* de fragmentos con un **patrón generativo y dinámico** que reproduce una **ilusión óptica**: rombos concéntricos en blanco y negro con un círculo central cuyas franjas están desfasadas medio periodo respecto a las del exterior, y un punto rojo de fijación en el centro. Todo se calcula con matemáticas en cada píxel, sin imágenes ni texturas, y las franjas se desplazan con el tiempo (`u_time`): las de fuera del círculo en un sentido y las de dentro en el contrario.

## Motivación

Mi primera idea fue hacer una **postimagen** (*afterimage*): mirar fijamente el centro de un patrón saturado durante unos segundos y, al cambiar a un fondo neutro, seguir viendo el patrón con los colores invertidos. Se podía resolver con dos fases controladas por `u_time` (patrón y fondo blanco).

Después decidí hacer otro tipo de efecto, el de las **ilusiones ópticas de patrones**, en las que una imagen estática o con poco movimiento parece moverse, girar o flotar. Me quedé con una composición de rombos concéntricos en blanco y negro con un círculo central desfasado y un punto de fijación, porque con muy pocas operaciones consigue un efecto visual llamativo, lo que encaja bien con la restricción de *tiny code*.

## Código

**Nota sobre la precisión:** el editor da el error `No precision specified for (float)` si no se declara la precisión, por eso el código empieza con `precision mediump float;`.

### Versión minificada (para el editor)

Pegar en el [editor de The Book of Shaders](http://editor.thebookofshaders.com/).

```glsl
precision mediump float;
uniform vec2 u_resolution;
uniform float u_time;
void main(){
vec2 p=(gl_FragCoord.xy*2.-u_resolution)/u_resolution.y;
float r=length(p),s=step(r,.8);
float x=(abs(p.x)+abs(p.y))*12.+u_time*.9*(1.-2.*s)+s*.5;
vec3 c=vec3(smoothstep(.2,.3,abs(fract(x)-.5)));
gl_FragColor=vec4(r<.012?vec3(1,0,0):c,1);
}
```

### Versión legible (comentada)

```glsl
// ilusión óptica de rombos concéntricos con círculo central desfasado
precision mediump float; // el editor exige indicar la precisión de float
uniform vec2 u_resolution; // tamaño del lienzo en píxeles
uniform float u_time; // segundos desde el inicio

void main(){
  // coordenadas centradas en (0,0), de -1 a 1 en vertical, corregidas por la proporción de pantalla
  vec2 p = (gl_FragCoord.xy*2. - u_resolution) / u_resolution.y;

  // r: distancia al centro (para el círculo y el punto rojo)
  // s: 1.0 dentro del círculo de radio 0.8, 0.0 fuera
  float r = length(p), s = step(r, .8);

  // distancia "de taxi" |x|+|y|: sus curvas de nivel son rombos
  // *12. = nº de franjas. Fuera del círculo el patrón se desplaza en un sentido y dentro en el contrario (1-2s vale +1 o -1).
  // +s*.5 desfasa media franja dentro del círculo y crea el borde visible.
  float x = (abs(p.x)+abs(p.y))*12. + u_time*.9*(1.-2.*s) + s*.5;

  // franjas blancas y negras de igual grosor, con borde suavizado
  vec3 c = vec3(smoothstep(.2, .3, abs(fract(x)-.5)));

  // punto rojo de fijación en el centro, el resto en blanco y negro
  gl_FragColor = vec4(r < .012 ? vec3(1,0,0) : c, 1);
}
```

## Cómo verlo

1. Abrir el [editor de The Book of Shaders](http://editor.thebookofshaders.com/)
2. Borrar el código de ejemplo y pegar la versión minificada (o la comentada)

## Referencias

- Patricio Gonzalez Vivo y Jen Lowe, [*The Book of Shaders*](https://thebookofshaders.com): coordenadas normalizadas, funciones de modelado (`step`, `smoothstep`, `fract`, `abs`) y dibujo con algoritmos
- [Editor de The Book of Shaders](http://editor.thebookofshaders.com/)
- Guion de la asignatura sobre *shaders* (Introducción a los Gráficos, S9), basado en *The Book of Shaders*
- Geometría del taxista (distancia de Manhattan), <https://en.wikipedia.org/wiki/Taxicab_geometry>
