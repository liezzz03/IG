import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls";
import GUI from "lil-gui";

const AUTOR = "Paula Lijun Nuez Hernández";
const DATOS = "src/datos/";
const SPRITES = "src/sprites/"; // se descargan con src/datos/descargar-sprites.mjs
const TEX = {
  dia: "src/texturas/2k_earth_daymap.jpg",
  noche: "src/texturas/2k_earth_nightmap.jpg",
  tierra: "src/texturas/relieve_tierra.jpg", // elevación de la tierra (mar = 0)
  bati: "src/texturas/relieve_batimetria.jpg", // elevación + batimetría
};
const INICIO_MS = Date.UTC(2016, 8, 2); // 2-sep-2016 00:00 (hora local de cada avistamiento)
const R = 100; // radio de la tierra en unidades de escena
const DEG = Math.PI / 180;

//  POKÉDEX (generación 1): nombre y tipo principal
const NOMBRES = (
  "-,Bulbasaur,Ivysaur,Venusaur,Charmander,Charmeleon,Charizard,Squirtle,Wartortle,Blastoise," +
  "Caterpie,Metapod,Butterfree,Weedle,Kakuna,Beedrill,Pidgey,Pidgeotto,Pidgeot,Rattata,Raticate,Spearow,Fearow," +
  "Ekans,Arbok,Pikachu,Raichu,Sandshrew,Sandslash,Nidoran♀,Nidorina,Nidoqueen,Nidoran♂,Nidorino,Nidoking," +
  "Clefairy,Clefable,Vulpix,Ninetales,Jigglypuff,Wigglytuff,Zubat,Golbat,Oddish,Gloom,Vileplume,Paras,Parasect," +
  "Venonat,Venomoth,Diglett,Dugtrio,Meowth,Persian,Psyduck,Golduck,Mankey,Primeape,Growlithe,Arcanine," +
  "Poliwag,Poliwhirl,Poliwrath,Abra,Kadabra,Alakazam,Machop,Machoke,Machamp,Bellsprout,Weepinbell,Victreebel," +
  "Tentacool,Tentacruel,Geodude,Graveler,Golem,Ponyta,Rapidash,Slowpoke,Slowbro,Magnemite,Magneton,Farfetch'd," +
  "Doduo,Dodrio,Seel,Dewgong,Grimer,Muk,Shellder,Cloyster,Gastly,Haunter,Gengar,Onix,Drowzee,Hypno,Krabby," +
  "Kingler,Voltorb,Electrode,Exeggcute,Exeggutor,Cubone,Marowak,Hitmonlee,Hitmonchan,Lickitung,Koffing,Weezing," +
  "Rhyhorn,Rhydon,Chansey,Tangela,Kangaskhan,Horsea,Seadra,Goldeen,Seaking,Staryu,Starmie,Mr. Mime,Scyther," +
  "Jynx,Electabuzz,Magmar,Pinsir,Tauros,Magikarp,Gyarados,Lapras,Ditto,Eevee,Vaporeon,Jolteon,Flareon,Porygon," +
  "Omanyte,Omastar,Kabuto,Kabutops,Aerodactyl,Snorlax,Articuno,Zapdos,Moltres,Dratini,Dragonair,Dragonite," +
  "Mewtwo,Mew"
).split(",");

// tipos (el orden define el índice que usa el shader)
const TIPOS = [
  { cod: "nor", nombre: "Normal", color: "#A8A878" },
  { cod: "fir", nombre: "Fuego", color: "#F08030" },
  { cod: "wat", nombre: "Agua", color: "#6890F0" },
  { cod: "ele", nombre: "Eléctrico", color: "#F8D030" },
  { cod: "gra", nombre: "Planta", color: "#78C850" },
  { cod: "ice", nombre: "Hielo", color: "#98D8D8" },
  { cod: "fig", nombre: "Lucha", color: "#C03028" },
  { cod: "poi", nombre: "Veneno", color: "#A040A0" },
  { cod: "gro", nombre: "Tierra", color: "#E0C068" },
  { cod: "fly", nombre: "Volador", color: "#A890F0" },
  { cod: "psy", nombre: "Psíquico", color: "#F85888" },
  { cod: "bug", nombre: "Bicho", color: "#A8B820" },
  { cod: "roc", nombre: "Roca", color: "#B8A038" },
  { cod: "gho", nombre: "Fantasma", color: "#705898" },
  { cod: "dra", nombre: "Dragón", color: "#7038F8" },
  { cod: "dar", nombre: "Siniestro", color: "#705848" },
  { cod: "ste", nombre: "Acero", color: "#B8B8D0" },
  { cod: "fai", nombre: "Hada", color: "#EE99AC" },
];

// tipo principal de cada especie (índice 0 sin usar)
const TIPO_PRINCIPAL = (
  "x gra gra gra fir fir fir wat wat wat bug bug bug bug bug bug nor nor nor nor nor nor nor " +
  "poi poi ele ele gro gro poi poi poi poi poi poi fai fai fir fir nor nor poi poi gra gra gra bug bug bug bug " +
  "gro gro nor nor wat wat fig fig fir fir wat wat wat psy psy psy fig fig fig gra gra gra wat wat roc roc roc " +
  "fir fir wat wat ele ele nor nor nor wat wat poi poi wat wat gho gho gho roc psy psy wat wat ele ele gra gra " +
  "gro gro fig fig nor poi poi gro gro nor gra nor wat wat wat wat wat wat psy bug ice ele fir bug nor wat wat " +
  "wat nor nor wat ele fir nor roc roc roc roc roc nor ice ele fir dra dra dra psy psy"
).split(" ");

//  ESTADO
let scene, renderer, camera, orbit, globo, matAtmos, gui;
let luzAmbiente, luzCamara, luzSol;
let texDia = null,
  texNoche = null;
const cacheRelieve = {};
let texNegra; // textura 1x1 negra: "sin relieve" para los shaders
let meta, N, LAT, LON, T, ID; // datos cargados
let tMax = 1;
let listo = false;
const conteoEspecie = new Uint32Array(256);
const conteoTipo = new Uint32Array(TIPOS.length);
const tipoDeId = new Uint8Array(256);

let capaPuntos, matPuntos; // capa 1: todos los avistamientos
let capaSprites = null; // capa 2: especie elegida
let matSprites;
let selT = null; // tiempos de la especie elegida (para contar visibles)

let simTime = 0;
let vuelo = null;
const clock = new THREE.Clock();
const texLoader = new THREE.TextureLoader();
const cacheSprites = {};
const vA = new THREE.Vector3();
const vB = new THREE.Vector3();

const params = {
  especie: 0,
  tipo: -1,
  reproducir: true,
  velocidad: 240, // minutos de datos por segundo real
  modo: 0, // 0 ventana deslizante, 1 acumulado, 2 todo
  ventana: 180, // minutos
  instante: 0,
  lugar: -1,
  mapa: "dia", // dia | noche | sol
  horaSol: 12, // hora UTC para la posición del Sol (modo "sol")
  fuenteRelieve: "tierra", // tierra | bati | ninguno
  relieve: 1.5, // exageración del relieve (unidades de escena)
  brillo: 0.75,
  tamano: 3.2,
  tamanoSprite: 34,
  atenuar: 0.12,
  aditivo: false,
};

// Uniforms compartidos por las dos capas de datos
const U = {
  uNow: { value: 0 },
  uWindow: { value: 180 },
  uMode: { value: 0 },
  uPx: { value: 1 },
  uRef: { value: 150 },
  uElev: { value: null }, // mapa de elevación (el mismo que usa la esfera)
  uScale: { value: params.relieve },
  uLift: { value: 0.2 },
};

const ui = crearInterfaz();

// latitud/longitud (grados). coincide con el mapeado de uv de SphereGeometry: lon 0 en +X, lon 90°E en -Z, norte en +Y.
function latLonToVec3(lat, lon, r, out) {
  const la = lat * DEG;
  const lo = lon * DEG;
  return out.set(
    r * Math.cos(la) * Math.cos(lo),
    r * Math.sin(la),
    -r * Math.cos(la) * Math.sin(lo)
  );
}

//  INTERFAZ
function crearInterfaz() {
  const css = `
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #02030a; color: #fff; font-family: Monospace, monospace; }
    canvas { display: block; position: fixed; top: 0; left: 0; z-index: 0; }
    #ui-titulo { position: fixed; top: 10px; left: 0; width: 100%; text-align: center; text-shadow: 0 0 4px #000; pointer-events: none; z-index: 5; }
    #ui-titulo .t1 { font-size: 18px; font-weight: bold; }
    #ui-titulo .t2 { font-size: 12px; opacity: 0.85; }
    #ui-titulo .t3 { font-size: 15px; font-weight: bold; margin-top: 4px; color: #ffe27a; }
    #ui-titulo .t4 { font-size: 12px; opacity: 0.9; }
    #ui-ayuda { position: fixed; top: 12px; left: 12px; width: 280px; background: rgba(0,0,0,0.6); border-radius: 8px; padding: 6px 12px; font-size: 12px; line-height: 1.5; z-index: 5; }
    #ui-ayuda summary { cursor: pointer; font-weight: bold; }
    #ui-ayuda kbd { background: #333; border-radius: 3px; padding: 0 4px; }
    #ui-ficha { position: fixed; left: 12px; bottom: 12px; width: 300px; background: rgba(0,0,0,0.72); border: 1px solid #555; border-radius: 8px; padding: 8px 14px 10px; font-size: 13px; line-height: 1.4; z-index: 5; pointer-events: none; }
    #ui-ficha h3 { margin: 2px 0 4px; font-size: 14px; }
    #ui-ficha p { margin: 4px 0; }
    #ui-ficha .cab { display: flex; align-items: center; gap: 10px; }
    #ui-ficha img { width: 72px; height: 72px; image-rendering: pixelated; }
    #ui-ficha .horas { display: flex; align-items: flex-end; gap: 1px; height: 42px; margin-top: 6px; }
    #ui-ficha .horas i { flex: 1; background: #8fd3ff; min-height: 1px; }
    #ui-ficha .eje { display: flex; justify-content: space-between; font-size: 10px; opacity: 0.7; }
    #ui-ficha .nota { color: #8a8a8a; font-size: 11px; }
    #ui-leyenda { position: fixed; right: 12px; bottom: 12px; background: rgba(0,0,0,0.65); border-radius: 8px; padding: 6px 10px; font-size: 12px; z-index: 5; }
    #ui-leyenda .tit { font-weight: bold; margin-bottom: 4px; }
    #ui-leyenda .fila { display: flex; align-items: center; gap: 6px; cursor: pointer; padding: 1px 4px; border-radius: 4px; }
    #ui-leyenda .fila:hover { background: rgba(255,255,255,0.12); }
    #ui-leyenda .fila.activo { background: rgba(255,255,255,0.25); }
    #ui-leyenda .col { width: 11px; height: 11px; border-radius: 50%; display: inline-block; }
    #ui-leyenda .num { margin-left: auto; opacity: 0.7; padding-left: 10px; }
    #ui-cargando { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; background: #02030a; z-index: 20; font-size: 16px; text-align: center; padding: 20px; }
  `;
  const estilo = document.createElement("style");
  estilo.textContent = css;
  document.head.appendChild(estilo);

  function crear(tag, id, html) {
    const e = document.createElement(tag);
    e.id = id;
    if (html) e.innerHTML = html;
    document.body.appendChild(e);
    return e;
  }

  const titulo = crear(
    "div",
    "ui-titulo",
    '<div class="t1">Pokémon GO · avistamientos en el mundo</div>' +
      '<div class="t2">' +
      AUTOR +
      '<div class="t3"></div><div class="t4"></div>'
  );
  const ayuda = crear(
    "details",
    "ui-ayuda",
    `<summary>Controles (clic para plegar)</summary>
     Ratón: arrastrar = girar la Tierra · rueda = zoom<br>
     Acércate a un lugar (menú «Ir a») para ver el relieve<br>
     <kbd>Espacio</kbd> pausa · <kbd>←</kbd>/<kbd>→</kbd> ±1 h · <kbd>1</kbd>/<kbd>2</kbd>/<kbd>3</kbd> modo temporal<br>
     Leyenda (abajo a la derecha): clic en un tipo para filtrarlo`
  );
  ayuda.open = true;
  const ficha = crear("div", "ui-ficha");
  const leyenda = crear("div", "ui-leyenda");
  const cargando = crear("div", "ui-cargando", "Cargando avistamientos…");
  return {
    reloj: titulo.querySelector(".t3"),
    visibles: titulo.querySelector(".t4"),
    ficha,
    leyenda,
    cargando,
  };
}

//  CARGA DE DATOS
function cargarDatos() {
  const pBin = fetch(DATOS + "pokemon.bin").then((r) => {
    if (!r.ok)
      throw new Error(
        "No se encuentra " + DATOS + "pokemon.bin (" + r.status + ")"
      );
    return r.arrayBuffer();
  });
  const pMeta = fetch(DATOS + "meta.json").then((r) => {
    if (!r.ok)
      throw new Error(
        "No se encuentra " + DATOS + "meta.json (" + r.status + ")"
      );
    return r.json();
  });
  Promise.all([pBin, pMeta])
    .then((res) => {
      procesarDatos(res[0], res[1]);
      iniciarVisualizacion();
      ui.cargando.remove();
    })
    .catch((e) => {
      console.error(e);
      ui.cargando.textContent = "Error al cargar los datos: " + e.message;
    });
}

// formato de pokemon.bin --> ver src/datos/preparar_datos.py
function procesarDatos(buf, metaJson) {
  meta = metaJson;
  N = new Uint32Array(buf, 0, 1)[0];
  let off = 4;
  LAT = new Float32Array(buf, off, N);
  off += 4 * N;
  LON = new Float32Array(buf, off, N);
  off += 4 * N;
  T = new Uint16Array(buf, off, N);
  off += 2 * N;
  ID = new Uint8Array(buf, off, N);
  tMax = meta.tmax;

  for (let id = 1; id <= 151; id++) {
    const idx = TIPOS.findIndex((t) => t.cod === TIPO_PRINCIPAL[id]);
    tipoDeId[id] = idx < 0 ? 0 : idx;
  }
  for (let i = 0; i < N; i++) {
    conteoEspecie[ID[i]]++;
    conteoTipo[tipoDeId[ID[i]]]++;
  }
}

//  ESCENA: GLOBO, ATMÓSFERA, ESTRELLAS, LUCES, CÁMARA
function iniciarEscena() {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(
    45,
    window.innerWidth / window.innerHeight,
    1,
    4000
  );
  latLonToVec3(30, -30, 260, camera.position); // atlántico norte -> se ven América y Europa

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x02030a);
  document.body.appendChild(renderer.domElement);
  U.uPx.value = renderer.getPixelRatio();

  // cámara orbital alrededor de la Tierra -> arrastrar gira el globo
  orbit = new OrbitControls(camera, renderer.domElement);
  orbit.enableDamping = true;
  orbit.enablePan = false;
  orbit.maxDistance = 700;
  orbit.minDistance = R + params.relieve + 2.5;
  orbit.addEventListener("start", () => {
    vuelo = null;
  });

  texNegra = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  texNegra.needsUpdate = true;
  U.uElev.value = texNegra;

  globo = new THREE.Mesh(
    new THREE.SphereGeometry(R, 720, 360),
    new THREE.MeshPhongMaterial({
      color: 0xffffff,
      shininess: 6,
      specular: 0x111111,
    })
  );
  scene.add(globo);

  matAtmos = new THREE.ShaderMaterial({
    uniforms: { uVis: { value: 1 } },
    vertexShader: `
      varying vec3 vN;
      void main() {
        vN = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float uVis;
      varying vec3 vN;
      void main() {
        float i = pow(max(0.65 - dot(vN, vec3(0.0, 0.0, 1.0)), 0.0), 2.0);
        gl_FragColor = vec4(0.3, 0.6, 1.0, 1.0) * i * uVis;
      }`,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  scene.add(
    new THREE.Mesh(new THREE.SphereGeometry(R * 1.12, 64, 32), matAtmos)
  );

  // estrellas de fondo
  const nEst = 2500;
  const pe = new Float32Array(nEst * 3);
  const dir = new THREE.Vector3();
  for (let i = 0; i < nEst; i++) {
    dir.randomDirection().multiplyScalar(1500);
    pe[3 * i] = dir.x;
    pe[3 * i + 1] = dir.y;
    pe[3 * i + 2] = dir.z;
  }
  const ge = new THREE.BufferGeometry();
  ge.setAttribute("position", new THREE.BufferAttribute(pe, 3));
  scene.add(
    new THREE.Points(
      ge,
      new THREE.PointsMaterial({
        color: 0xffffff,
        size: 1.5,
        sizeAttenuation: false,
      })
    )
  );

  // luces: ambiente + "linterna" de la cámara (para ver el relieve) + sol (modo día y noche)
  luzAmbiente = new THREE.AmbientLight(0xffffff, 0.5);
  luzCamara = new THREE.DirectionalLight(0xffffff, 0.75);
  luzSol = new THREE.DirectionalLight(0xfff4e0, 0);
  scene.add(luzAmbiente, luzCamara, luzSol);
  actualizarSol();

  // texturas de la Tierra
  cargarTextura(TEX.dia, true, (t) => {
    texDia = t;
    aplicarModoMapa();
  });
  cargarTextura(TEX.noche, true, (t) => {
    texNoche = t;
    aplicarModoMapa();
  });
  aplicarRelieve();
  aplicarModoMapa();

  window.addEventListener("resize", () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    U.uPx.value = renderer.getPixelRatio();
  });
}

function cargarTextura(url, esColor, alCargar) {
  texLoader.load(
    url,
    (t) => {
      if (esColor) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      alCargar(t);
    },
    undefined,
    () => console.warn("No se encontró la textura " + url)
  );
}

// día/noche
function aplicarModoMapa() {
  const m = globo.material;
  const modo = params.mapa;
  m.map = (modo === "noche" ? texNoche : texDia) || null;
  if (modo === "sol") {
    m.emissiveMap = texNoche || null;
    m.emissive.set(0xffffff);
    m.emissiveIntensity = 0.9;
  } else {
    m.emissiveMap = null;
    m.emissive.set(0x000000);
  }
  luzAmbiente.intensity = modo === "sol" ? 0.08 : modo === "noche" ? 0.85 : 0.5;
  luzCamara.intensity = modo === "sol" ? 0 : modo === "noche" ? 0.3 : 0.75;
  luzSol.intensity = modo === "sol" ? 1.4 : 0;
  m.needsUpdate = true;
  actualizarBrillo();
}

function actualizarBrillo() {
  const m = globo.material;
  const b = m.map ? params.brillo : 0.06;
  m.color.setRGB(b, b, b);
}

// el sol está sobre la longitud (12 - hora UTC)*15°, con la declinación de principios de septiembre
function actualizarSol() {
  latLonToVec3(6, (12 - params.horaSol) * 15, 1000, luzSol.position);
}

// relieve
function aplicarRelieve() {
  const f = params.fuenteRelieve;
  const m = globo.material;
  if (f === "ninguno") {
    m.displacementMap = null;
    m.bumpMap = null;
    m.needsUpdate = true;
    U.uElev.value = texNegra;
    return;
  }
  if (!cacheRelieve[f]) {
    cargarTextura(TEX[f], false, (t) => {
      cacheRelieve[f] = t;
      if (params.fuenteRelieve === f) aplicarRelieve();
    });
    return;
  }
  const t = cacheRelieve[f];
  m.displacementMap = t;
  m.bumpMap = t;
  m.needsUpdate = true;
  U.uElev.value = t;
}

//  CAPA 1: TODOS LOS AVISTAMIENTOS (puntos por tipo, filtrado temporal en GPU)
const GLSL_TIEMPO = `
  float age = uNow - aTime;
  float fade = 1.0;
  bool vis = true;
  if (uMode < 0.5) { vis = age >= 0.0 && age <= uWindow; fade = 1.0 - age / uWindow; }
  else if (uMode < 1.5) { vis = age >= 0.0; fade = mix(1.0, 0.45, clamp(age / 2880.0, 0.0, 1.0)); }
`;

// eleva el punto sobre el relieve
const GLSL_ELEVAR = `
  float alt = texture2D(uElev, aUV).r * uScale + uLift;
  vec3 pe = position + normalize(position) * alt;
`;

function hex2vec3(hex) {
  const c = parseInt(hex.slice(1), 16);
  // valores sRGB tal cual (el ShaderMaterial no hace conversión de color)
  return new THREE.Vector3(
    ((c >> 16) & 255) / 255,
    ((c >> 8) & 255) / 255,
    (c & 255) / 255
  );
}

function crearCapaPuntos() {
  const pos = new Float32Array(N * 3);
  const aUV = new Float32Array(N * 2);
  const aTime = new Float32Array(N);
  const aId = new Float32Array(N);
  const aType = new Float32Array(N);
  const p = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    latLonToVec3(LAT[i], LON[i], R, p);
    pos[3 * i] = p.x;
    pos[3 * i + 1] = p.y;
    pos[3 * i + 2] = p.z;
    aUV[2 * i] = (LON[i] + 180) / 360;
    aUV[2 * i + 1] = (LAT[i] + 90) / 180;
    aTime[i] = T[i];
    aId[i] = ID[i];
    aType[i] = tipoDeId[ID[i]];
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aUV", new THREE.BufferAttribute(aUV, 2));
  geo.setAttribute("aTime", new THREE.BufferAttribute(aTime, 1));
  geo.setAttribute("aId", new THREE.BufferAttribute(aId, 1));
  geo.setAttribute("aType", new THREE.BufferAttribute(aType, 1));

  matPuntos = new THREE.ShaderMaterial({
    uniforms: Object.assign({}, U, {
      uSize: { value: params.tamano },
      uDim: { value: params.atenuar },
      uSel: { value: 0 },
      uTipo: { value: -1 },
      uPalette: { value: TIPOS.map((t) => hex2vec3(t.color)) },
    }),
    vertexShader: `
      uniform float uNow, uWindow, uMode, uSize, uPx, uRef, uDim, uSel, uTipo, uScale, uLift;
      uniform sampler2D uElev;
      uniform vec3 uPalette[${TIPOS.length}];
      attribute vec2 aUV;
      attribute float aTime, aId, aType;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        ${GLSL_TIEMPO}
        bool esSel = uSel > 0.5 && abs(aId - uSel) < 0.5;
        bool atenuado = (uSel > 0.5 && !esSel) || (uTipo > -0.5 && abs(aType - uTipo) > 0.5);
        if (!vis || esSel) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 0.0;
          vColor = vec3(0.0);
          vAlpha = 0.0;
          return;
        }
        ${GLSL_ELEVAR}
        vec4 mv = modelViewMatrix * vec4(pe, 1.0);
        gl_Position = projectionMatrix * mv;
        float k = clamp(uRef / max(-mv.z, 0.001), 0.6, 4.0);
        gl_PointSize = min(uSize * uPx * k * (atenuado ? 0.7 : 1.0), 120.0);
        vColor = uPalette[int(aType + 0.5)];
        vAlpha = fade * (atenuado ? uDim : 1.0);
      }`,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5 || vAlpha <= 0.001) discard;
        gl_FragColor = vec4(vColor, vAlpha * smoothstep(0.5, 0.25, d));
      }`,
    transparent: true,
    depthTest: true, // el globo tapa los puntos del otro lado
    depthWrite: false,
  });

  capaPuntos = new THREE.Points(geo, matPuntos);
  capaPuntos.renderOrder = 1;
  capaPuntos.frustumCulled = false;
  scene.add(capaPuntos);
}

//  CAPA 2: SPRITES DE LA ESPECIE ELEGIDA
function crearMaterialSprites() {
  matSprites = new THREE.ShaderMaterial({
    uniforms: Object.assign({}, U, {
      uSize: { value: params.tamanoSprite },
      uMap: { value: null },
    }),
    vertexShader: `
      uniform float uNow, uWindow, uMode, uSize, uPx, uRef, uScale, uLift;
      uniform sampler2D uElev;
      attribute vec2 aUV;
      attribute float aTime;
      varying float vAlpha;
      void main() {
        ${GLSL_TIEMPO}
        if (!vis) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 0.0;
          vAlpha = 0.0;
          return;
        }
        ${GLSL_ELEVAR}
        vec4 mv = modelViewMatrix * vec4(pe, 1.0);
        gl_Position = projectionMatrix * mv;
        float k = clamp(uRef / max(-mv.z, 0.001), 0.6, 4.0);
        gl_PointSize = min(uSize * uPx * k, 160.0);
        vAlpha = 0.3 + 0.7 * fade;
      }`,
    fragmentShader: `
      uniform sampler2D uMap;
      varying float vAlpha;
      void main() {
        vec4 tex = texture2D(uMap, vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y));
        if (tex.a < 0.1 || vAlpha <= 0.001) discard;
        gl_FragColor = vec4(tex.rgb, tex.a * vAlpha);
      }`,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
}

// Si falta el archivo del sprite se dibuja un círculo con el color del tipo y el número
function spriteDeRespaldo(id) {
  const c = document.createElement("canvas");
  c.width = c.height = 96;
  const g = c.getContext("2d");
  g.fillStyle = TIPOS[tipoDeId[id]].color;
  g.beginPath();
  g.arc(48, 48, 42, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = 6;
  g.strokeStyle = "#ffffff";
  g.stroke();
  g.fillStyle = "#000000";
  g.font = "bold 34px Monospace";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(String(id), 48, 50);
  return new THREE.CanvasTexture(c);
}

function texturaSprite(id, alCargar) {
  if (cacheSprites[id]) {
    alCargar(cacheSprites[id]);
    return;
  }
  texLoader.load(
    SPRITES + id + ".png",
    (t) => {
      cacheSprites[id] = t;
      alCargar(t);
    },
    undefined,
    () => {
      console.info(
        "Sprite " +
          id +
          " no encontrado, se usa un círculo"
      );
      cacheSprites[id] = spriteDeRespaldo(id);
      alCargar(cacheSprites[id]);
    }
  );
}

function seleccionarEspecie(id) {
  params.especie = id;
  matPuntos.uniforms.uSel.value = id;
  if (capaSprites) {
    scene.remove(capaSprites);
    capaSprites.geometry.dispose();
    capaSprites = null;
    selT = null;
  }
  if (id > 0) {
    let c = 0;
    for (let i = 0; i < N; i++) if (ID[i] === id) c++;
    const pos = new Float32Array(c * 3);
    const aUV = new Float32Array(c * 2);
    const aTime = new Float32Array(c);
    selT = new Uint16Array(c);
    const p = new THREE.Vector3();
    let k = 0;
    for (let i = 0; i < N; i++) {
      if (ID[i] !== id) continue;
      latLonToVec3(LAT[i], LON[i], R, p);
      pos[3 * k] = p.x;
      pos[3 * k + 1] = p.y;
      pos[3 * k + 2] = p.z;
      aUV[2 * k] = (LON[i] + 180) / 360;
      aUV[2 * k + 1] = (LAT[i] + 90) / 180;
      aTime[k] = T[i];
      selT[k] = T[i];
      k++;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aUV", new THREE.BufferAttribute(aUV, 2));
    geo.setAttribute("aTime", new THREE.BufferAttribute(aTime, 1));
    capaSprites = new THREE.Points(geo, matSprites);
    capaSprites.renderOrder = 2;
    capaSprites.frustumCulled = false;
    capaSprites.visible = false; // hasta que llegue la imagen del sprite
    scene.add(capaSprites);
    const esta = capaSprites;
    texturaSprite(id, (t) => {
      if (capaSprites !== esta) return; // el usuario ya eligió otra especie
      matSprites.uniforms.uMap.value = t;
      esta.visible = true;
    });
  }
  actualizarFicha(id);
}

//  FICHA, LEYENDA Y RELOJ
function fmt(n) {
  return n.toLocaleString("es-ES");
}
function pad3(n) {
  return ("00" + n).slice(-3);
}

function actualizarFicha(id) {
  const f = ui.ficha;
  if (id === 0) {
    const especies = conteoEspecie.reduce((a, c) => a + (c > 0 ? 1 : 0), 0);
    f.innerHTML =
      "<h3>Resumen de los datos</h3>" +
      "<p>" +
      fmt(N) +
      " avistamientos · " +
      especies +
      " especies</p>" +
      "<p>Del 2 al 8 de septiembre de 2016 (hora local de cada lugar).</p>" +
      '<p class="nota">Elige una especie en el panel de la derecha para ver su sprite sobre el globo.</p>';
    return;
  }
  // Estadísticas de la especie: hora del día y zona más activa
  const horas = new Uint32Array(24);
  const lug = new Uint32Array(meta.lugares.length);
  for (let i = 0; i < N; i++) {
    if (ID[i] !== id) continue;
    horas[((T[i] % 1440) / 60) | 0]++;
    for (let k = 0; k < meta.lugares.length; k++) {
      const L = meta.lugares[k];
      const dx = LON[i] - L.lon;
      const dy = LAT[i] - L.lat;
      if (dx * dx + dy * dy < 0.25) {
        lug[k]++;
        break;
      }
    }
  }
  let hMax = 0,
    kMax = -1;
  for (let h = 1; h < 24; h++) if (horas[h] > horas[hMax]) hMax = h;
  for (let k = 0; k < lug.length; k++)
    if (kMax < 0 || lug[k] > lug[kMax]) kMax = k;
  const maxBarra = Math.max.apply(null, Array.from(horas));
  const barras = Array.from(horas)
    .map(
      (v) => '<i style="height:' + Math.round((100 * v) / maxBarra) + '%"></i>'
    )
    .join("");
  const tipo = TIPOS[tipoDeId[id]];
  f.innerHTML =
    '<div class="cab"><img src="' +
    SPRITES +
    id +
    '.png" onerror="this.style.display=\'none\'">' +
    "<div><h3>#" +
    pad3(id) +
    " " +
    NOMBRES[id] +
    "</h3>" +
    'Tipo principal: <span style="color:' +
    tipo.color +
    '">' +
    tipo.nombre +
    "</span><br>" +
    fmt(conteoEspecie[id]) +
    " avistamientos (" +
    ((100 * conteoEspecie[id]) / N).toFixed(1).replace(".", ",") +
    " %)</div></div>" +
    '<div class="horas">' +
    barras +
    "</div>" +
    '<div class="eje"><span>0 h</span><span>6 h</span><span>12 h</span><span>18 h</span><span>23 h</span></div>' +
    "<p>Hora local más frecuente: " +
    hMax +
    ":00-" +
    (hMax + 1) +
    ":00" +
    (kMax >= 0 && lug[kMax] > 0
      ? "<br>Zona más activa: " + meta.lugares[kMax].nombre
      : "") +
    "</p>";
}

function crearLeyenda() {
  const l = ui.leyenda;
  l.innerHTML = '<div class="tit">Tipo principal</div>';
  TIPOS.forEach((t, i) => {
    if (conteoTipo[i] === 0) return;
    const fila = document.createElement("div");
    fila.className = "fila";
    fila.dataset.tipo = i;
    fila.innerHTML =
      '<span class="col" style="background:' +
      t.color +
      '"></span>' +
      t.nombre +
      '<span class="num">' +
      fmt(conteoTipo[i]) +
      "</span>";
    fila.addEventListener("click", () => {
      params.tipo = params.tipo === i ? -1 : i;
      actualizarLeyenda();
    });
    l.appendChild(fila);
  });
}

function actualizarLeyenda() {
  matPuntos.uniforms.uTipo.value = params.tipo;
  ui.leyenda.querySelectorAll(".fila").forEach((f) => {
    f.classList.toggle("activo", Number(f.dataset.tipo) === params.tipo);
  });
}

// Primer índice con valor > x en un array ordenado
function primeroMayor(arr, x) {
  let lo = 0,
    hi = arr.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (arr[m] <= x) lo = m + 1;
    else hi = m;
  }
  return lo;
}

function contarVisibles(arr) {
  if (params.modo === 2) return arr.length;
  const fin = primeroMayor(arr, simTime);
  if (params.modo === 1) return fin;
  return fin - primeroMayor(arr, simTime - params.ventana);
}

function actualizarReloj() {
  const minuto = Math.floor(simTime);
  if (params.modo === 2) {
    ui.reloj.textContent = "Todos los avistamientos (2-8 sep 2016)";
  } else {
    const d = new Date(INICIO_MS + minuto * 60000);
    ui.reloj.textContent =
      d.toLocaleString("es-ES", {
        timeZone: "UTC",
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }) + " (hora local)";
  }
  let txt = fmt(contarVisibles(T)) + " avistamientos en pantalla";
  if (selT)
    txt += " · " + fmt(contarVisibles(selT)) + " de " + NOMBRES[params.especie];
  ui.visibles.textContent = txt;
}

//  ir a un lugar
function volarA(indice) {
  if (indice < 0) {
    vuelo = { dir: camera.position.clone().normalize(), dist: 260, t: 0 };
    return;
  }
  const L = meta.lugares[indice];
  vuelo = {
    dir: latLonToVec3(L.lat, L.lon, 1, new THREE.Vector3()),
    dist: R + 6 + params.relieve,
    t: 0,
  };
}

//  GUI (lil-gui)
function crearGUI() {
  gui = new GUI({ title: "Controles" });

  const opEspecie = { "— ninguna (todas por tipo) —": 0 };
  for (let id = 1; id <= 151; id++) {
    if (conteoEspecie[id] > 0)
      opEspecie[
        pad3(id) + " " + NOMBRES[id] + " (" + fmt(conteoEspecie[id]) + ")"
      ] = id;
  }
  gui
    .add(params, "especie", opEspecie)
    .name("Especie (sprite)")
    .onChange(seleccionarEspecie);

  const opLugar = { "Mundo entero": -1 };
  meta.lugares.forEach((l, i) => {
    opLugar[l.nombre + " (" + fmt(l.n) + ")"] = i;
  });
  gui.add(params, "lugar", opLugar).name("Ir a").onChange(volarA);

  const fT = gui.addFolder("Tiempo");
  fT.add(params, "reproducir").name("Reproducir");
  fT.add(params, "velocidad", 10, 1500, 10).name("Velocidad (min/s)");
  fT.add(params, "modo", {
    "Ventana deslizante": 0,
    Acumulado: 1,
    "Todo el periodo": 2,
  }).name("Modo");
  fT.add(params, "ventana", 30, 1440, 10).name("Ventana (min)");
  fT.add(params, "instante", 0, tMax, 1)
    .name("Instante (min)")
    .listen()
    .onChange((v) => {
      simTime = v;
    });

  const fE = gui.addFolder("Tierra");
  fE.add(params, "mapa", {
    Día: "dia",
    Noche: "noche",
    "Día y noche (Sol)": "sol",
  })
    .name("Textura")
    .onChange(aplicarModoMapa);
  fE.add(params, "horaSol", 0, 24, 0.1)
    .name("Hora UTC del Sol")
    .onChange(actualizarSol);
  fE.add(params, "fuenteRelieve", {
    "Solo tierra": "tierra",
    "Con batimetría": "bati",
    "Sin relieve": "ninguno",
  })
    .name("Relieve")
    .onChange(aplicarRelieve);
  fE.add(params, "relieve", 0, 6, 0.1).name("Exageración del relieve");
  fE.add(params, "brillo", 0.2, 1.5, 0.01)
    .name("Brillo del mapa")
    .onChange(actualizarBrillo);

  const fV = gui.addFolder("Puntos");
  fV.add(params, "tamano", 1, 10, 0.1).name("Tamaño de punto");
  fV.add(params, "tamanoSprite", 12, 90, 1).name("Tamaño de sprite");
  fV.add(params, "atenuar", 0, 0.6, 0.01).name("Opacidad del resto");
  fV.add(params, "aditivo")
    .name("Mezcla aditiva (brillo)")
    .onChange((v) => {
      matPuntos.blending = v ? THREE.AdditiveBlending : THREE.NormalBlending;
      matPuntos.needsUpdate = true;
    });
}

function actualizarGUI() {
  gui.controllersRecursive().forEach((c) => c.updateDisplay());
}

//  ARRANQUE Y BUCLE
function iniciarVisualizacion() {
  crearCapaPuntos();
  crearMaterialSprites();
  crearLeyenda();
  crearGUI();
  actualizarFicha(0);
  listo = true;

  window.addEventListener("keydown", (e) => {
    const t = e.target.tagName;
    if (t === "INPUT" || t === "SELECT" || t === "TEXTAREA") return;
    if (e.code === "Space") {
      params.reproducir = !params.reproducir;
      e.preventDefault();
    } else if (e.code === "ArrowRight") simTime = Math.min(tMax, simTime + 60);
    else if (e.code === "ArrowLeft") simTime = Math.max(0, simTime - 60);
    else if (e.code === "Digit1") params.modo = 0;
    else if (e.code === "Digit2") params.modo = 1;
    else if (e.code === "Digit3") params.modo = 2;
    else return;
    actualizarGUI();
  });
}

function animar() {
  requestAnimationFrame(animar);
  const dt = Math.min(clock.getDelta(), 0.1);

  if (listo) {
    if (params.reproducir && params.modo !== 2) {
      simTime += dt * params.velocidad;
      const fin = tMax + (params.modo === 0 ? params.ventana : 0);
      if (simTime > fin) simTime = 0;
    }
    params.instante = simTime;
    U.uNow.value = simTime;
    U.uWindow.value = params.ventana;
    U.uMode.value = params.modo;
    matPuntos.uniforms.uSize.value = params.tamano;
    matPuntos.uniforms.uDim.value = params.atenuar;
    matSprites.uniforms.uSize.value = params.tamanoSprite;
    actualizarReloj();
  }

  // relieve
  globo.material.displacementScale = params.relieve;
  globo.material.bumpScale = params.relieve;
  U.uScale.value = params.relieve;
  U.uLift.value = 0.15 + 0.06 * params.relieve;
  orbit.minDistance = R + params.relieve + 2.5;

  // interpola la dirección y la distancia por separado (no cruza el globo)
  if (vuelo) {
    vuelo.t += dt;
    const a = 1 - Math.pow(0.002, dt);
    const d = camera.position.length();
    vA.copy(camera.position).normalize().lerp(vuelo.dir, a);
    if (vA.lengthSq() < 1e-6) vA.copy(vuelo.dir);
    vA.normalize();
    camera.position.copy(vA).multiplyScalar(d + (vuelo.dist - d) * a);
    if (vuelo.t > 3.5) vuelo = null;
  }

  // la cámara se adapta a la altura sobre la superficie: near, giro y zoom más finos al acercarse
  const dist = camera.position.length();
  const altura = Math.max(dist - R, 0.5);
  camera.near = THREE.MathUtils.clamp(altura * 0.08, 0.02, 40);
  camera.updateProjectionMatrix();
  orbit.rotateSpeed = THREE.MathUtils.clamp(altura / (R * 1.2), 0.03, 1.0);
  orbit.zoomSpeed = THREE.MathUtils.clamp(altura / 50, 0.15, 1.5);
  matAtmos.uniforms.uVis.value = THREE.MathUtils.clamp(
    (dist - R * 1.12) / (R * 0.25),
    0,
    1
  );
  orbit.update();

  // "linterna" de la cámara, algo desplazada (arriba-izquierda) para que se note el relieve
  camera.updateMatrixWorld();
  vA.setFromMatrixColumn(camera.matrixWorld, 0); // derecha de la cámara
  vB.setFromMatrixColumn(camera.matrixWorld, 1); // arriba de la cámara
  luzCamara.position
    .copy(camera.position)
    .addScaledVector(vA, -dist * 0.3)
    .addScaledVector(vB, dist * 0.3);

  renderer.render(scene, camera);
}

iniciarEscena();
cargarDatos();
animar();
