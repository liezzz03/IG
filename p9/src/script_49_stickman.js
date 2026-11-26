import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls";
import * as TWEEN from "@tweenjs/tween.js";
import Ammo from "ammojs-typed";

//constantes
const AUTOR = "Paula Lijun Nuez Hernández";
const GRAVITY = -20;
const MOVE_SPEED = 6;
const JUMP_SPEED = 9.5;
const PLAYER_R = 0.3; //radio cápsula
const PLAYER_H = 0.8; //altura parte cilíndrica
const PLAYER_HALF = PLAYER_H / 2 + PLAYER_R; //del centro a los pies
const PLAYER_GROUP = 4; //grupos de colisión (filtran rayo de suelo y objetos que caen)
const FALL_GROUP = 8;
const CRATE = 0.8;
const HOLD_Y = PLAYER_HALF + CRATE / 2 + 0.08;
const THROW_X = 12;
const THROW_Y = 5;
const SEG_STEP = 0.3;
const LINE_THICK = 0.22;
const LINE_DEPTH = 1.6;
const FALL_Y = -9; //el agua está en y = -8
const DEPTH = 4; //profundidad de plataformas y paredes
const BREAK_SPEED = 5;
const MAX_LIVES = 3;
const INK_MAX = 45;
const WARN_TIME = 1.2;
const FLAT = 0.02; //escala en z del mundo en vista 2D
const TILE = 2; //unidades de mundo por repetición de textura

// tramos del nivel: cada uno acaba en una bandera y combina más obstáculos
const PLAN = [
  ["gap"],
  ["wall"],
  ["tower"],
  ["gap", "wall"],
  ["tower", "gap"],
  ["wall", "wall"],
  ["gap", "tower", "wall"],
];
const level = { platforms: [], walls: [], crates: [], flags: [] };

function generateLevel() {
  let x = -16; //cursor
  //añade suelo y devuelve dónde empieza
  const ground = (len) => {
    level.platforms.push({ x: x + len / 2, y: -0.5, w: len, h: 1 });
    x += len;
    return x - len;
  };
  level.platforms.push({ x: -16.5, y: 3, w: 1, h: 7, kind: "stone" });
  level.crates.push([-11.5, 0.4]);
  ground(12);
  PLAN.forEach((obstacles, k) => {
    ground(6);
    for (const o of obstacles) {
      if (o === "gap") {
        x += Math.min(7, 5.8 + k * 0.2);
        ground(5);
      } else if (o === "wall") {
        const s = ground(9);
        level.crates.push([s + 1.5, 0.4], [s + 2.7, 0.4]);
        level.walls.push({ x: s + 5.5, y: 7, w: 1, h: 14 });
      } else {
        const h = Math.min(6, 3 + k * 0.4);
        ground(3);
        level.platforms.push({
          x: x + 3,
          y: (h - 1) / 2,
          w: 6,
          h: h + 1,
          kind: "stone",
        });
        x += 6;
        ground(3);
      }
    }
    level.flags.push({ x: ground(8) + 4, y: 0 });
  });
}

// estado global
let camera, scene, world, renderer, controls, sun, hemi;
const clock = new THREE.Clock();
let physicsWorld, tmpTr, tmpV, tmpQ, V_ZERO, V_LINEAR, V_ANGULAR;
let rayFrom, rayTo;
let hasRayMask = false;
let playerBody, stick;
let crates = [];
let walls = [];
let fallers = [];
let warnings = [];
let held = null;
const pPos = new THREE.Vector3();
const checkpoint = new THREE.Vector3(-14, 1, 0); //última bandera
const bounds = { minX: -16, maxX: 200 };
let facing = 1;
let grounded = false;
let jumpCd = 0;
let walkPhase = 0;
let hop = 0;
let diff = 0; //banderas superadas = dificultad
let lives = MAX_LIVES;
let invuln = 0;
let won = false;
let elapsed = 0;
let fallTimer = 0;
let msgTween = null;

// dibujo
let strokes = [];
let currentStroke = null;
let ink = INK_MAX;
let drawing = false;
let lastPoint = null;
const mouse = new THREE.Vector2();
const raycaster = new THREE.Raycaster();
const drawPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const hitPoint = new THREE.Vector3();
const unitBox = new THREE.BoxGeometry(1, 1, 1);
let cursor;

// cámara y estilo
let view3D = false; //modo de cámara
let is2D = true; //estilo visual actual (blanco y negro plano)
const OFFSET_2D = new THREE.Vector3(0, 0, 18);
const saved3D = new THREE.Vector3(9, 7, 15);
let viewTween = null;
// registro de objetos con doble aspecto (3D texturizado / 2D blanco y negro)
let styled = [];
const keys = {};
const hud = {};
const flat = { depthTest: false, depthWrite: false };
const M2_BLACK = new THREE.MeshBasicMaterial({ color: 0x000000, ...flat });
const M2_WHITE = new THREE.MeshBasicMaterial({ color: 0xffffff, ...flat });
const mat2 = (color) =>
  new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, ...flat });
// texturas y materiales 3D (se generan en start)
const TEX = {};
const texCache = new Map();
const matCache = new Map();
let INK3D, FRAG3D, skyCanvas, skyTex, crackTex, warnTex;

// texturas procedurales
function rng(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function srgb(t) {
  if ("colorSpace" in t) t.colorSpace = THREE.SRGBColorSpace;
  else t.encoding = THREE.sRGBEncoding;
  return t;
}

function canvasTex(size, seed, draw) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  draw(g, size, rng(seed));
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return srgb(t);
}

//puntitos claros y oscuros para dar grano
function grain(g, s, r, n, amp) {
  for (let i = 0; i < n; i++) {
    const v = (r() - 0.5) * 2 * amp;
    g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`;
    g.fillRect(r() * s, r() * s, 1 + r() * 3, 1 + r() * 3);
  }
}

function buildTextures() {
  const paint = (g, s, c) => {
    g.fillStyle = c;
    g.fillRect(0, 0, s, s);
  };
  const line = (g, pts) => {
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
    g.stroke();
  };
  const solid = (c, seed) =>
    canvasTex(128, seed, (g, s, r) => {
      paint(g, s, c);
      grain(g, s, r, 1500, 0.25);
    });
  //filas de bloques desplazadas, con tonos al azar
  const blocks = (seed, rows, cols, mortar, tone) =>
    canvasTex(256, seed, (g, s, r) => {
      paint(g, s, mortar);
      const bh = s / rows;
      const bw = s / cols;
      for (let row = 0; row < rows; row++) {
        for (let col = -1; col <= cols; col++) {
          g.fillStyle = tone(r);
          const x = col * bw + (row % 2) * (bw / 2) + 2;
          g.fillRect(x, row * bh + 2, bw - 4, bh - 4);
        }
      }
      grain(g, s, r, 3000, 0.2);
    });

  TEX.grass = canvasTex(256, 1, (g, s, r) => {
    paint(g, s, "#4f9b3b");
    grain(g, s, r, 3000, 0.25);
    for (let i = 0; i < 600; i++) {
      const x = r() * s;
      const y = r() * s;
      g.strokeStyle = r() < 0.5 ? "#3a7a2b" : "#7cc65c";
      line(g, [
        [x, y],
        [x + (r() - 0.5) * 5, y - 4 - r() * 8],
      ]);
    }
  });
  TEX.dirt = canvasTex(256, 2, (g, s, r) => {
    paint(g, s, "#7a5232");
    grain(g, s, r, 4000, 0.3);
    for (let i = 0; i < 30; i++) {
      g.fillStyle = r() < 0.5 ? "#9b9087" : "#5a3e26";
      g.beginPath();
      g.ellipse(r() * s, r() * s, 2 + r() * 5, 2 + r() * 4, r() * 3, 0, 6.28);
      g.fill();
    }
  });
  TEX.stone = blocks(3, 4, 2, "#4c4e52", (r) => {
    const v = 120 + r() * 40;
    return `rgb(${v},${v + 2},${v + 6})`;
  });
  TEX.brick = blocks(
    4,
    8,
    4,
    "#d6c8b4",
    (r) => `rgb(${150 + r() * 40},${70 + r() * 25},${50 + r() * 20})`
  );
  TEX.wood = canvasTex(256, 5, (g, s, r) => {
    for (let i = 0; i < 4; i++) {
      const v = 175 + r() * 35;
      g.fillStyle = `rgb(${v},${v * 0.68},${v * 0.3})`;
      g.fillRect(0, i * 64, s, 64);
      g.fillStyle = "#6a4216";
      g.fillRect(0, i * 64, s, 3);
    }
    g.strokeStyle = "#7b4c1b";
    g.lineWidth = 18;
    g.strokeRect(9, 9, s - 18, s - 18);
    g.lineWidth = 14;
    line(g, [
      [10, 10],
      [s - 10, s - 10],
    ]);
    line(g, [
      [s - 10, 10],
      [10, s - 10],
    ]);
    grain(g, s, r, 1500, 0.15);
  });
  TEX.meteor = canvasTex(256, 7, (g, s, r) => {
    paint(g, s, "#3d2a24");
    grain(g, s, r, 3500, 0.25);
    g.shadowColor = "#ff5500";
    g.shadowBlur = 8;
    g.strokeStyle = "#ff8a1e";
    for (let i = 0; i < 14; i++) {
      g.lineWidth = 2 + r() * 2;
      const pts = [[r() * s, r() * s]];
      for (let k = 0; k < 4; k++) {
        const p = pts[k];
        pts.push([p[0] + (r() - 0.5) * 60, p[1] + (r() - 0.5) * 60]);
      }
      line(g, pts);
    }
  });
  TEX.hazard = canvasTex(256, 8, (g, s, r) => {
    paint(g, s, "#777b82");
    for (let k = -s, i = 0; k < 2 * s; k += 48, i++) {
      g.fillStyle = i % 2 ? "#1d1d1d" : "#f2c200";
      g.beginPath();
      g.moveTo(k, 0);
      g.lineTo(k + 24, 0);
      g.lineTo(k + 24 - s, s);
      g.lineTo(k - s, s);
      g.fill();
    }
    g.strokeStyle = "#222";
    g.lineWidth = 16;
    g.strokeRect(8, 8, s - 16, s - 16);
    grain(g, s, r, 2000, 0.2);
  });
  TEX.ink = solid("#26262b", 6);
  TEX.gold = solid("#e7b923", 9);
  //grietas de las paredes (decal transparente de 1 x 14)
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 896;
  const g = c.getContext("2d");
  const r = rng(11);
  g.strokeStyle = "#14100c";
  g.lineWidth = 5;
  let x = 32;
  const pts = [[x, 0]];
  for (let y = 0; y < 896; y += 48) {
    x = Math.max(10, Math.min(54, x + (r() - 0.5) * 45));
    pts.push([x, y + 48]);
  }
  line(g, pts);
  g.lineWidth = 3;
  for (let y = 60; y < 896; y += 110) {
    line(g, [
      [32, y],
      [8 + r() * 48, y + 25],
      [8 + r() * 48, y + 55],
    ]);
  }
  crackTex = srgb(new THREE.CanvasTexture(c));
  //el "!" del aviso de objetos que caen
  const w = document.createElement("canvas");
  w.width = w.height = 64;
  const wg = w.getContext("2d");
  wg.fillStyle = "#fff";
  wg.font = "bold 60px sans-serif";
  wg.textAlign = "center";
  wg.fillText("!", 32, 54);
  warnTex = srgb(new THREE.CanvasTexture(w));
  //cielo en degradado: se repinta al subir la dificultad
  skyCanvas = document.createElement("canvas");
  skyCanvas.width = 2;
  skyCanvas.height = 256;
  skyTex = srgb(new THREE.CanvasTexture(skyCanvas));
}

//textura con repetición concreta (clon, para no deformarla en cada tamaño)
function tiled(name, rx, ry) {
  const key = `${name}|${rx.toFixed(2)}|${ry.toFixed(2)}`;
  if (!texCache.has(key)) {
    const t = TEX[name].clone();
    t.repeat.set(rx, ry);
    t.needsUpdate = true;
    texCache.set(key, t);
  }
  return texCache.get(key);
}

function stdMat(name, rx, ry, extra) {
  const key = `${name}|${rx}|${ry}|${extra ? JSON.stringify(extra) : ""}`;
  if (!matCache.has(key)) {
    const map = tiled(name, rx, ry);
    const m = { map, bumpMap: map, bumpScale: 0.5, roughness: 0.9, ...extra };
    matCache.set(key, new THREE.MeshStandardMaterial(m));
  }
  return matCache.get(key);
}

//seis materiales de una caja con la repetición adecuada en cada cara
function boxMats(top, side, w, h, d) {
  const m = (n, u, v) => stdMat(n, u / TILE, v / TILE);
  return [
    m(side, d, h),
    m(side, d, h),
    m(top, w, d),
    m(side, w, d),
    m(side, w, h),
    m(side, w, h),
  ];
}

// registro de doble aspecto 3D/2D
function reg(mesh, mat3d, mat2d, order, outline, mode) {
  const e = { mesh, mat3d, mat2d, order, outline, mode };
  styled.push(e);
  applyStyle(e);
  return e;
}

function applyStyle(e) {
  e.mesh.material = is2D ? e.mat2d : e.mat3d;
  e.mesh.renderOrder = is2D ? e.order : 0;
  if (e.outline) e.outline.visible = is2D;
  if (e.mode) e.mesh.visible = (e.mode === "2d") === is2D;
}

function unreg(mesh) {
  styled = styled.filter((e) => e.mesh !== mesh);
}

function setStyle2D(on) {
  is2D = on;
  scene.background = on ? new THREE.Color(0xffffff) : skyTex;
  cursor.material.color.setHex(on ? 0x000000 : 0xff5533);
  styled.forEach(applyStyle);
}

//gráficos
function initGraphics() {
  scene = new THREE.Scene();
  world = new THREE.Group(); //todo lo del juego; se aplasta en z para la vista 2D
  world.scale.z = FLAT;
  scene.add(world);

  camera = new THREE.PerspectiveCamera(
    60,
    window.innerWidth / window.innerHeight,
    0.1,
    500
  );
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  document.body.appendChild(renderer.domElement);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.enabled = false;
  controls.minDistance = 6;
  controls.maxDistance = 45;
  controls.maxPolarAngle = Math.PI * 0.9;
  //solo se orbita con el botón derecho; el izquierdo es para dibujar
  controls.mouseButtons = {
    LEFT: null,
    MIDDLE: THREE.MOUSE.DOLLY,
    RIGHT: THREE.MOUSE.ROTATE,
  };
  controls.target.set(-14, 2.5, 0);
  camera.position.copy(controls.target).add(OFFSET_2D);
  controls.update();

  hemi = new THREE.HemisphereLight(0xffffff, 0x8a7a66, 0.85);
  sun = new THREE.DirectionalLight(0xffffff, 0.9);
  sun.castShadow = true;
  const d = 24;
  Object.assign(sun.shadow.camera, {
    left: -d,
    right: d,
    top: d,
    bottom: -d,
    near: 1,
    far: 90,
  });
  sun.shadow.mapSize.set(2048, 2048);
  scene.add(hemi, sun, sun.target); //el sol sigue al jugador

  cursor = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0x000000, depthTest: false })
  );
  cursor.renderOrder = 50;
  cursor.visible = false;
  world.add(cursor);

  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
}

// física
function initPhysics() {
  const conf = new Ammo.btDefaultCollisionConfiguration();
  physicsWorld = new Ammo.btDiscreteDynamicsWorld(
    new Ammo.btCollisionDispatcher(conf),
    new Ammo.btDbvtBroadphase(),
    new Ammo.btSequentialImpulseConstraintSolver(),
    conf
  );
  physicsWorld.setGravity(new Ammo.btVector3(0, GRAVITY, 0));

  tmpTr = new Ammo.btTransform();
  tmpV = new Ammo.btVector3(0, 0, 0);
  tmpQ = new Ammo.btQuaternion(0, 0, 0, 1);
  V_ZERO = new Ammo.btVector3(0, 0, 0);
  V_LINEAR = new Ammo.btVector3(1, 1, 0); //se mueve en x e y, no en z
  V_ANGULAR = new Ammo.btVector3(0, 0, 1); //solo gira alrededor de z
  rayFrom = new Ammo.btVector3(0, 0, 0);
  rayTo = new Ammo.btVector3(0, 0, 0);

  const test = new Ammo.ClosestRayResultCallback(rayFrom, rayTo);
  hasRayMask = typeof test.set_m_collisionFilterMask === "function";
  Ammo.destroy(test);
}

function createRigid(shape, mass, pos, rotZ, group, mask) {
  tmpTr.setIdentity();
  tmpTr.setOrigin(new Ammo.btVector3(pos.x, pos.y, pos.z));
  const z = Math.sin((rotZ || 0) / 2);
  tmpTr.setRotation(new Ammo.btQuaternion(0, 0, z, Math.cos((rotZ || 0) / 2)));
  const ms = new Ammo.btDefaultMotionState(tmpTr);
  const inertia = new Ammo.btVector3(0, 0, 0);
  if (mass > 0) shape.calculateLocalInertia(mass, inertia);
  const info = new Ammo.btRigidBodyConstructionInfo(mass, ms, shape, inertia);
  const body = new Ammo.btRigidBody(info);
  body.setLinearFactor(V_LINEAR);
  body.setAngularFactor(V_ANGULAR);
  if (mass > 0) body.setActivationState(4);
  if (group === undefined) physicsWorld.addRigidBody(body);
  else physicsWorld.addRigidBody(body, group, mask);
  return body;
}

function box(w, h, d) {
  const shape = new Ammo.btBoxShape(new Ammo.btVector3(w / 2, h / 2, d / 2));
  shape.setMargin(0.03);
  return shape;
}

function teleport(body, x, y) {
  tmpTr.setIdentity();
  tmpV.setValue(x, y, 0);
  tmpTr.setOrigin(tmpV);
  tmpQ.setValue(0, 0, 0, 1);
  tmpTr.setRotation(tmpQ);
  body.setWorldTransform(tmpTr);
  body.setLinearVelocity(V_ZERO);
  body.setAngularVelocity(V_ZERO);
  body.activate(true);
}

function setVel(body, x, y) {
  tmpV.setValue(x, y, 0);
  body.setLinearVelocity(tmpV);
}

// construcción del nivel
function addPlatform(p) {
  const mats =
    p.kind === "stone"
      ? boxMats("stone", "stone", p.w, p.h, DEPTH)
      : boxMats("grass", "dirt", p.w, p.h, DEPTH);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(p.w, p.h, DEPTH), mats);
  mesh.position.set(p.x, p.y, 0);
  mesh.castShadow = mesh.receiveShadow = true;
  reg(mesh, mats, M2_BLACK, 0);
  world.add(mesh);
  createRigid(box(p.w, p.h, DEPTH), 0, mesh.position, 0);
}

function addCrate(x, y) {
  const geo = new THREE.BoxGeometry(CRATE, CRATE, CRATE);
  const mesh = new THREE.Mesh(geo, stdMat("wood", 1, 1));
  mesh.position.set(x, y, 0);
  mesh.castShadow = mesh.receiveShadow = true;

  //aspecto 2D: borde negro grueso, relleno blanco y una X
  const outline = new THREE.Group();
  const hull = new THREE.Mesh(geo, M2_BLACK);
  hull.scale.setScalar(1.14);
  hull.renderOrder = 2.5;
  outline.add(hull);
  for (const a of [Math.PI / 4, -Math.PI / 4]) {
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(CRATE * 1.25, 0.07, 0.02),
      M2_BLACK
    );
    bar.rotation.z = a;
    bar.position.z = CRATE / 2 + 0.02;
    bar.renderOrder = 3.5;
    outline.add(bar);
  }
  mesh.add(outline);
  reg(mesh, mesh.material, M2_WHITE, 3, outline);
  world.add(mesh);

  const body = createRigid(box(CRATE, CRATE, CRATE), 1, mesh.position, 0);
  body.setFriction(0.8);
  crates.push({ mesh, body, x0: x, y0: y, thrownAt: -1e9, speedBefore: 0 });
}

function addWall(def) {
  const geo = new THREE.BoxGeometry(def.w, def.h, DEPTH);
  const mats = boxMats("brick", "brick", def.w, def.h, DEPTH);
  const mesh = new THREE.Mesh(geo, mats);
  mesh.position.set(def.x, def.y, 0);
  mesh.castShadow = mesh.receiveShadow = true;

  const outline = new THREE.Group();
  const hull = new THREE.Mesh(geo, M2_BLACK);
  hull.scale.set((def.w + 0.2) / def.w, (def.h + 0.2) / def.h, 1);
  hull.renderOrder = 0.5;
  outline.add(hull);
  mesh.add(outline);
  reg(mesh, mats, M2_WHITE, 1, outline);

  //grietas en las dos caras
  const c3 = new THREE.MeshBasicMaterial({
    map: crackTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const c2 = new THREE.MeshBasicMaterial({
    map: crackTex,
    transparent: true,
    ...flat,
  });
  for (const side of [1, -1]) {
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(def.w, def.h), c3);
    decal.position.z = side * (DEPTH / 2 + 0.01);
    decal.rotation.y = side < 0 ? Math.PI : 0;
    mesh.add(decal);
    reg(decal, c3, c2, 1.5);
  }
  world.add(mesh);
  const body = createRigid(box(def.w, def.h, DEPTH), 0, mesh.position, 0);
  walls.push({ def, mesh, body, alive: true });
}

//banderas: la última es la meta (con anillo dorado giratorio en 3D)
function createFlag(f, i) {
  const last = i === level.flags.length - 1;
  const g = new THREE.Group();
  g.position.set(f.x, f.y, 0);
  const metal = new THREE.MeshStandardMaterial({
    color: 0x555555,
    metalness: 0.6,
    roughness: 0.4,
  });
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.9, 0.9, 0.06, 24),
    stdMat("gold", 1, 1)
  );
  disc.position.y = 0.03;
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 1.8, 8),
    metal
  );
  pole.position.y = 0.9;
  pole.castShadow = true;

  //la tela cuelga de un pivote en el mástil para poder ondearla
  const pivot = new THREE.Group();
  pivot.position.y = 1.5;
  const geo = new THREE.PlaneGeometry(0.9, 0.5, 10, 3);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xe63946,
    side: THREE.DoubleSide,
    roughness: 0.8,
  });
  const cloth = new THREE.Mesh(geo, mat);
  cloth.position.x = 0.45;
  cloth.castShadow = true;
  cloth.userData.base = geo.attributes.position.array.slice();
  pivot.add(cloth);
  g.add(disc, pole, pivot);
  reg(disc, disc.material, M2_BLACK, 1.2);
  reg(pole, metal, M2_BLACK, 1.2);
  reg(cloth, mat, mat2(0x000000), 1.3);

  if (last) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.75, 0.04, 8, 32),
      stdMat("gold", 1, 1)
    );
    ring.position.y = 0.9;
    const glow = new THREE.PointLight(0xffd23f, 1.5, 9);
    glow.position.y = 1.2;
    g.add(ring, glow);
    reg(ring, ring.material, ring.material, 0, null, "3d");
    new TWEEN.Tween({ a: 0 })
      .to({ a: Math.PI * 2 }, 2500)
      .repeat(Infinity)
      .onUpdate((o) => (ring.rotation.y = o.a))
      .start();
  }
  world.add(g);
  Object.assign(f, { cloth, pivot, mat, reached: false });
}

//ondeo de las telas (vértices del plano)
function animateFlags(t) {
  for (const f of level.flags) {
    const pos = f.cloth.geometry.attributes.position;
    const base = f.cloth.userData.base;
    for (let i = 0; i < pos.count; i++) {
      const u = base[i * 3] + 0.45; //0..0.9 desde el mástil
      const w = Math.sin(u * 7 - t * 5);
      pos.setY(i, base[i * 3 + 1] + (w * 0.035 * u) / 0.9);
      pos.setZ(i, (w * 0.08 * u) / 0.9);
    }
    pos.needsUpdate = true;
    f.cloth.geometry.computeVertexNormals();
  }
}

// stickman
function createPlayer() {
  playerBody = createRigid(
    new Ammo.btCapsuleShape(PLAYER_R, PLAYER_H),
    2,
    checkpoint,
    0,
    PLAYER_GROUP,
    -1
  );
  playerBody.setAngularFactor(V_ZERO);
  playerBody.setFriction(0);

  const m3 = new THREE.MeshStandardMaterial({
    color: 0x111111,
    roughness: 0.6,
  });
  const group = new THREE.Group();
  const part = (geo, y) => {
    const m = new THREE.Mesh(geo, m3);
    m.position.y = y;
    m.castShadow = true;
    reg(m, m3, M2_BLACK, 10);
    return m;
  };
  //extremidad colgando de un pivote (para balancearla)
  const limb = (len, r, y) => {
    const pivot = new THREE.Group();
    pivot.position.y = y;
    pivot.add(part(new THREE.CylinderGeometry(r, r, len, 8), -len / 2));
    group.add(pivot);
    return pivot;
  };
  group.add(
    part(new THREE.CylinderGeometry(0.045, 0.045, 0.42, 8), 0.86),
    part(new THREE.SphereGeometry(0.16, 16, 12), 1.2)
  );
  const eye = new THREE.Mesh(
    new THREE.SphereGeometry(0.04, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  eye.position.set(0.09, 1.23, 0.11);
  reg(eye, eye.material, M2_WHITE, 11);
  group.add(eye);

  stick = {
    group,
    legL: limb(0.65, 0.045, 0.65),
    legR: limb(0.65, 0.045, 0.65),
    armL: limb(0.45, 0.04, 1.05),
    armR: limb(0.45, 0.04, 1.05),
  };
  world.add(group);
}

// entrada
function initInput() {
  window.addEventListener("keydown", (e) => {
    keys[e.code] = true;
    if (e.code === "Space") e.preventDefault();
    if (e.repeat) return;
    if (e.code === "KeyF") toggleHold();
    if (e.code === "KeyE" && held && !won) release(true);
    if (e.code === "KeyV") toggleView();
    if (e.code === "KeyR") location.reload(); //reinicia la partida
    if (e.code === "KeyC") clearDrawings();
    if (e.code === "KeyZ") undoStroke();
  });
  window.addEventListener("keyup", (e) => (keys[e.code] = false));
  window.addEventListener("blur", () => {
    for (const k in keys) keys[k] = false;
    drawing = false;
  });

  const el = renderer.domElement;
  el.addEventListener("contextmenu", (e) => e.preventDefault());
  el.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    drawing = true;
    lastPoint = null;
    currentStroke = [];
    strokes.push(currentStroke);
    el.setPointerCapture(e.pointerId);
    updatePointer(e);
  });
  el.addEventListener("pointermove", updatePointer);
  el.addEventListener("pointerup", () => {
    drawing = false;
    lastPoint = null;
    if (currentStroke && !currentStroke.length) strokes.pop();
    currentStroke = null;
  });
  el.addEventListener("pointerleave", () => (cursor.visible = false));
  hud.btn.addEventListener("click", (e) => {
    toggleView();
    e.target.blur();
  });
}

function updatePointer(e) {
  mouse.set(
    (e.clientX / window.innerWidth) * 2 - 1,
    -(e.clientY / window.innerHeight) * 2 + 1
  );
  raycaster.setFromCamera(mouse, camera);
  cursor.visible = !!raycaster.ray.intersectPlane(drawPlane, hitPoint);
  if (!cursor.visible) return;
  cursor.position.copy(hitPoint);
  const c = is2D ? 0x000000 : 0xff5533;
  cursor.material.color.setHex(ink > 0.3 ? c : 0x888888);

  if (!drawing || won) return;
  if (!lastPoint) {
    lastPoint = hitPoint.clone();
    return;
  }
  let guard = 0;
  while (lastPoint.distanceTo(hitPoint) >= SEG_STEP && guard++ < 20) {
    const dir = hitPoint.clone().sub(lastPoint).setLength(SEG_STEP);
    const next = lastPoint.clone().add(dir);
    if (!addSegment(lastPoint, next)) break;
    lastPoint = next;
  }
}

// dibujo
function addSegment(a, b) {
  const len = a.distanceTo(b);
  if (ink < len) return false;
  ink -= len;
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const sx = len + 0.12; //pequeño solape para que no queden grietas

  const mesh = new THREE.Mesh(unitBox, INK3D);
  mesh.scale.set(sx, LINE_THICK, LINE_DEPTH);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.rotation.z = angle;
  mesh.castShadow = mesh.receiveShadow = true;
  world.add(mesh);
  reg(mesh, INK3D, M2_BLACK, 4);

  const body = createRigid(
    box(sx, LINE_THICK, LINE_DEPTH),
    0,
    mesh.position,
    angle
  );
  currentStroke.push({ mesh, body, len });
  return true;
}

function removeSegment(s) {
  physicsWorld.removeRigidBody(s.body);
  world.remove(s.mesh);
  unreg(s.mesh);
  ink = Math.min(INK_MAX, ink + s.len);
}

function undoStroke() {
  const idx = strokes.length - 1 - (drawing ? 1 : 0);
  if (idx >= 0) strokes.splice(idx, 1)[0].forEach(removeSegment);
}

function clearDrawings() {
  for (const st of strokes) st.forEach(removeSegment);
  strokes = drawing ? [(currentStroke = [])] : [];
  ink = INK_MAX;
}

//coger, soltar y lanzar cajas
function toggleHold() {
  if (won) return;
  if (held) return release(false);
  let best = null;
  let bd = 2.2;
  for (const c of crates) {
    const d = Math.hypot(
      c.mesh.position.x - pPos.x,
      c.mesh.position.y - pPos.y
    );
    if (d < bd) {
      bd = d;
      best = c;
    }
  }
  if (!best) return;
  held = best;
  held.body.setAngularFactor(V_ZERO);
  teleport(held.body, pPos.x, pPos.y + HOLD_Y);

  //tween: "pop" visual al recoger
  new TWEEN.Tween({ s: 1.35 })
    .to({ s: 1 }, 350)
    .easing(TWEEN.Easing.Back.Out)
    .onUpdate((o) => held && held.mesh.scale.setScalar(o.s))
    .onComplete(() => held && held.mesh.scale.setScalar(1))
    .start();
}

function release(throwIt) {
  const c = held;
  held = null;
  c.mesh.scale.setScalar(1);
  c.body.setAngularFactor(V_ANGULAR);
  const v = playerBody.getLinearVelocity();
  if (throwIt) {
    c.thrownAt = performance.now();
    setVel(c.body, facing * THROW_X + v.x() * 0.5, THROW_Y);
  } else setVel(c.body, v.x(), v.y());
}

//la caja persigue un punto sobre la cabeza mediante velocidad
function updateHeld() {
  if (!held) return;
  const o = held.body.getWorldTransform().getOrigin();
  const clamp = (v) => Math.max(-30, Math.min(30, v));
  setVel(
    held.body,
    clamp((pPos.x - o.x()) * 18),
    clamp((pPos.y + HOLD_Y - o.y()) * 18)
  );
  held.body.setAngularVelocity(V_ZERO);
}

// paredes que se rompen
function breakWall(w) {
  w.alive = false;
  physicsWorld.removeRigidBody(w.body);
  world.remove(w.mesh);
  styled = styled.filter((e) => e.mesh.parent !== w.mesh && e.mesh !== w.mesh);
  const { x, y, w: bw, h: bh } = w.def;
  const fw = bw / 2;
  const fh = bh / 8;
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 8; j++) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(fw, fh, DEPTH * 0.9),
        is2D ? M2_BLACK : FRAG3D
      );
      m.renderOrder = 6;
      m.castShadow = true;
      const sx = x - bw / 2 + fw * (i + 0.5);
      const sy = y - bh / 2 + fh * (j + 0.5);
      const v = [
        (i - 0.5) * 6 + Math.random() * 3 - 1.5,
        2 + Math.random() * 5,
      ];
      const vz = (Math.random() - 0.5) * 8;
      const rot = (Math.random() - 0.5) * 8;
      world.add(m);
      //tween: los fragmentos salen despedidos, giran y se encogen
      new TWEEN.Tween({ t: 0 })
        .to({ t: 1 }, 1100)
        .onUpdate((o) => {
          const t = o.t * 1.1;
          m.position.set(sx + v[0] * t, sy + v[1] * t - 9 * t * t, vz * t);
          m.rotation.set(rot * t, rot * t * 0.5, rot * t);
          m.scale.setScalar(Math.max(0.01, 1 - o.t * o.t));
        })
        .onComplete(() => {
          world.remove(m);
          m.geometry.dispose();
        })
        .start();
    }
  }
}

//una caja lanzada con velocidad suficiente que toca una pared agrietada la rompe
function updateBreakables() {
  const now = performance.now();
  for (const c of crates) {
    if (c === held || now - c.thrownAt > 3000) continue;
    const v = c.body.getLinearVelocity();
    if (Math.max(c.speedBefore, Math.hypot(v.x(), v.y())) < BREAK_SPEED)
      continue;
    const m = CRATE / 2 + 0.3;
    for (const w of walls) {
      const near =
        Math.abs(c.mesh.position.x - w.def.x) < w.def.w / 2 + m &&
        Math.abs(c.mesh.position.y - w.def.y) < w.def.h / 2 + m;
      if (w.alive && near) breakWall(w);
    }
  }
}

//objs que caen del cielo
//la dificultad sube con cada bandera superada
function fallConfig() {
  return {
    every: Math.max(0.9, 3.6 - 0.45 * diff),
    speed: 3 + diff * 1.1,
    size: 1 + diff * 0.04,
    max: 5 + diff * 2,
  };
}

//primero un aviso (franja + "!") donde va a caer; el objeto cae al terminar
function addWarning() {
  const aim = Math.random() < 0.45; //a veces apunta justo sobre el jugador
  const x = THREE.MathUtils.clamp(
    pPos.x + (Math.random() - 0.5) * (aim ? 3 : 20),
    bounds.minX,
    bounds.maxX
  );
  const stripMat = new THREE.MeshBasicMaterial({
    color: 0xff2020,
    transparent: true,
    opacity: 0.2,
    ...flat,
  });
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 120), stripMat);
  strip.position.set(x, 10, 0);
  strip.renderOrder = 7;
  const spMat = new THREE.SpriteMaterial({
    map: warnTex,
    color: 0xff2020,
    ...flat,
  });
  const sp = new THREE.Sprite(spMat);
  sp.renderOrder = 8;
  world.add(strip, sp);
  warnings.push({ x, t: 0, strip, stripMat, sp, spMat });
}

function updateWarnings(dt) {
  for (const w of warnings) {
    w.t += dt;
    const col = is2D ? 0x000000 : 0xff2020;
    w.stripMat.color.setHex(col);
    w.spMat.color.setHex(col);
    const pulse = 0.5 + 0.5 * Math.sin(w.t * 18);
    w.stripMat.opacity = 0.1 + 0.16 * pulse;
    w.spMat.opacity = 0.65 + 0.35 * pulse;
    w.sp.scale.setScalar(1.6 + 0.4 * pulse);
    //siempre en la parte alta de la pantalla
    w.sp.position.set(w.x, controls.target.y + 7.5, 0);
  }
  warnings = warnings.filter((w) => {
    if (w.t < WARN_TIME) return true;
    spawnFaller(w.x);
    world.remove(w.strip, w.sp);
    w.strip.geometry.dispose();
    return false;
  });
}

function spawnFaller(x) {
  const cfg = fallConfig();
  if (won || fallers.filter((f) => !f.dying).length >= cfg.max) return;
  const ball = Math.random() < 0.6;
  const base = cfg.size * (0.4 + Math.random() * 0.3);
  const s = base * 1.7; //lado del bloque
  const outline = new THREE.Group();
  let mesh, shape, ring;
  if (ball) {
    const m = stdMat("meteor", 1, 1, { emissive: 0x401800 });
    mesh = new THREE.Mesh(new THREE.SphereGeometry(base, 20, 14), m);
    shape = new Ammo.btSphereShape(base);
    ring = new THREE.RingGeometry(base * 0.5, base * 0.68, 28);
  } else {
    mesh = new THREE.Mesh(
      new THREE.BoxGeometry(s, s, s),
      stdMat("hazard", 1, 1)
    );
    shape = box(s, s, s);
    ring = new THREE.RingGeometry(s * 0.38, s * 0.5, 4);
    ring.rotateZ(Math.PI / 4);
  }
  //aspecto 2D: bola o bloque negro con un aro blanco
  const aro = new THREE.Mesh(ring, M2_WHITE);
  aro.position.z = (ball ? base : s / 2) + 0.01;
  aro.renderOrder = 5.5;
  outline.add(aro);
  mesh.add(outline);
  mesh.position.set(x, pPos.y + 15 + Math.random() * 5, 0);
  mesh.castShadow = true;
  world.add(mesh);
  reg(mesh, mesh.material, M2_BLACK, 5, outline);

  const body = createRigid(
    shape,
    1,
    mesh.position,
    Math.random() * 3,
    FALL_GROUP,
    ~PLAYER_GROUP
  );
  body.setRestitution(0.25);
  const ivx = (Math.random() - 0.5) * 0.6;
  const ivy = -cfg.speed * (0.7 + Math.random() * 0.6);
  setVel(body, ivx, ivy);
  tmpV.setValue(0, 0, (Math.random() - 0.5) * 6);
  body.setAngularVelocity(tmpV);
  fallers.push({
    mesh,
    body,
    hitR: ball ? base : s * 0.71,
    age: 0,
    dying: false,
    pvx: ivx,
    pvy: ivy,
    landed: false,
    landT: 0,
  });
}

function killFaller(f) {
  if (f.dying) return;
  f.dying = true;
  physicsWorld.removeRigidBody(f.body);
  f.body = null;
  new TWEEN.Tween({ s: 1 })
    .to({ s: 0.01 }, 250)
    .onUpdate((o) => f.mesh.scale.setScalar(o.s))
    .onComplete(() => {
      world.remove(f.mesh);
      unreg(f.mesh);
      f.mesh.geometry.dispose();
      fallers = fallers.filter((x) => x !== f);
    })
    .start();
}

function updateFallers(dt) {
  updateWarnings(dt);
  if (diff > 0 && !won) {
    fallTimer -= dt;
    if (fallTimer <= 0) {
      addWarning();
      fallTimer = fallConfig().every * (0.6 + Math.random() * 0.8);
    }
  }
  for (const f of fallers) {
    if (f.dying) continue;
    f.age += dt;
    const p = f.mesh.position;
    if (f.age > 10 || p.y < FALL_Y - 6) {
      killFaller(f);
      continue;
    }
    //ha tocado suelo, tinta o caja: desaparece enseguida y ya no hace daño
    const v = f.body.getLinearVelocity();
    const vx = v.x();
    const vy = v.y();
    const dv = Math.hypot(vx - f.pvx, vy - f.pvy);
    const still = f.age > 0.8 && Math.hypot(vx, vy) < 0.6;
    if (!f.landed && ((f.age > 0.15 && dv > 1.2) || still)) f.landed = true;
    f.pvx = vx;
    f.pvy = vy;
    if (f.landed) {
      f.landT += dt;
      if (f.landT > 0.25) killFaller(f);
      continue;
    }
    //impacto con el stickman (el objeto no choca físicamente con él)
    const hit =
      Math.abs(p.x - pPos.x) < f.hitR + 0.3 &&
      Math.abs(p.y - pPos.y) < PLAYER_HALF + f.hitR;
    if (hit && !won) {
      killFaller(f);
      hitPlayer();
    }
  }
}

function hitPlayer() {
  if (invuln > 0) return;
  lives--;
  invuln = 1.8;
  if (held) release(false);
  new TWEEN.Tween({ o: 0.8 })
    .to({ o: 0 }, 500)
    .onUpdate((v) => (hud.flash.style.opacity = v.o))
    .start();
  if (lives > 0) {
    setVel(playerBody, playerBody.getLinearVelocity().x(), 7); //salto por el golpe
    return;
  }
  lives = MAX_LIVES;
  respawn();
  showMessage("¡Sin vidas!", "Vuelves a la última bandera");
}

//vuelve a la última bandera
function respawn() {
  if (held) release(false);
  teleport(playerBody, checkpoint.x, checkpoint.y);
}

// control del pnj
function checkGround() {
  if (!hasRayMask) return Math.abs(playerBody.getLinearVelocity().y()) < 0.05;
  const o = playerBody.getWorldTransform().getOrigin();
  for (const ox of [-0.2, 0, 0.2]) {
    rayFrom.setValue(o.x() + ox, o.y() - 0.55, 0);
    rayTo.setValue(o.x() + ox, o.y() - PLAYER_HALF - 0.12, 0);
    const cb = new Ammo.ClosestRayResultCallback(rayFrom, rayTo);
    //ignora al jugador y a los objetos que caen
    cb.set_m_collisionFilterMask(~(PLAYER_GROUP | FALL_GROUP));
    physicsWorld.rayTest(rayFrom, rayTo, cb);
    const hit = cb.hasHit();
    Ammo.destroy(cb);
    if (hit) return true;
  }
  return false;
}

function updatePlayer(dt) {
  grounded = checkGround();
  jumpCd -= dt;
  invuln -= dt;

  const v = playerBody.getLinearVelocity();
  let vx = v.x();
  let vy = v.y();
  const dir = won ? 0 : (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  if (dir !== 0) {
    facing = dir;
    vx = grounded
      ? dir * MOVE_SPEED
      : vx + (dir * MOVE_SPEED - vx) * Math.min(1, 10 * dt);
  } else {
    vx = grounded ? 0 : vx * (1 - Math.min(1, 3 * dt));
    if (grounded && vy <= 0) vy = 0; //evita resbalar en rampas dibujadas
  }
  if (!won && (keys.KeyW || keys.Space) && grounded && jumpCd <= 0) {
    vy = JUMP_SPEED;
    jumpCd = 0.2;
  }
  setVel(playerBody, vx, vy);

  if (pPos.y < FALL_Y) respawn();
  for (const c of crates) {
    if (c.mesh.position.y < FALL_Y - 4) {
      if (held === c) release(false);
      teleport(c.body, c.x0, c.y0);
    }
  }
}

//sincronía física -> gráficos
function syncMesh(mesh, body) {
  body.getMotionState().getWorldTransform(tmpTr);
  const p = tmpTr.getOrigin();
  const q = tmpTr.getRotation();
  mesh.position.set(p.x(), p.y(), p.z());
  mesh.quaternion.set(q.x(), q.y(), q.z(), q.w());
}

function syncMeshes() {
  for (const c of crates) syncMesh(c.mesh, c.body);
  for (const f of fallers) if (!f.dying) syncMesh(f.mesh, f.body);
  const o = playerBody.getWorldTransform().getOrigin();
  pPos.set(o.x(), o.y(), 0);
}

function animateStickman(dt) {
  const vx = playerBody.getLinearVelocity().x();
  const k = Math.min(1, 15 * dt);
  const moving = grounded && Math.abs(vx) > 0.3;
  if (moving) walkPhase += dt * 12;
  const sw = Math.sin(walkPhase);
  const up = held || won;

  const legT = !grounded ? 0.55 : moving ? sw * 0.8 : 0;
  const armT = up ? 2.7 : !grounded ? 1.2 : moving ? -sw * 0.7 : 0.1;
  const s = stick;
  const ease = (o, t) => (o.rotation.z += (t - o.rotation.z) * k);
  ease(s.legL, legT);
  ease(s.legR, !grounded ? -0.55 : -legT);
  ease(s.armL, armT);
  ease(s.armR, up ? -2.7 : !grounded ? -1.2 : moving ? sw * 0.7 : -0.1);

  s.group.scale.x = facing;
  s.group.position.set(pPos.x, pPos.y - PLAYER_HALF + hop, 0);
  //parpadeo mientras es invulnerable tras un golpe
  s.group.visible = invuln <= 0 || Math.floor(invuln * 10) % 2 === 0;
}

// banderas, 
function checkFlags() {
  if (won) return;
  level.flags.forEach((f, i) => {
    const near = Math.abs(pPos.x - f.x) < 1 && Math.abs(pPos.y - 0.7) < 1.2;
    if (f.reached || !near) return;
    f.reached = true;
    diff = i + 1;
    if (diff === level.flags.length) return win();
    //punto de control: vidas y tinta completas, y la lluvia se intensifica
    checkpoint.set(f.x, 1, 0);
    lives = MAX_LIVES;
    clearDrawings();
    f.mat.color.setHex(0x2a9d8f);
    new TWEEN.Tween({ s: 1 })
      .to({ s: 1.7 }, 400)
      .easing(TWEEN.Easing.Back.Out)
      .yoyo(true)
      .repeat(1)
      .onUpdate((o) => f.pivot.scale.setScalar(o.s))
      .start();
    setMood(diff / (level.flags.length - 1));
    showMessage(
      `Bandera ${diff}/${level.flags.length}`,
      "Punto de control guardado. ¡Ahora cae más!"
    );
  });
}

function win() {
  won = true;
  if (held) release(false);
  hud.winTime.textContent = `Tiempo: ${elapsed.toFixed(1)} s`;
  hud.win.style.display = "block";
  //tweens: cartel elástico y salto de celebración
  new TWEEN.Tween({ s: 0 })
    .to({ s: 1 }, 900)
    .easing(TWEEN.Easing.Elastic.Out)
    .onUpdate((o) => {
      hud.win.style.transform = `translate(-50%, -50%) scale(${o.s})`;
    })
    .start();
  new TWEEN.Tween({ h: 0 })
    .to({ h: 0.5 }, 320)
    .easing(TWEEN.Easing.Quadratic.Out)
    .yoyo(true)
    .repeat(Infinity)
    .onUpdate((o) => (hop = o.h))
    .start();
}

// vistas
function toggleView() {
  if (viewTween) viewTween.stop();
  const cur = camera.position.clone().sub(controls.target);
  const to3D = !view3D;
  const dest = to3D ? saved3D : OFFSET_2D;
  if (!to3D) saved3D.copy(cur); //recuerda el ángulo elegido
  view3D = to3D;
  controls.enabled = false;
  hud.vista.textContent = view3D ? "3D" : "2D";
  //al ir a 3D se ponen las texturas enseguida; al ir a 2D, a mitad de la transición
  if (to3D) setStyle2D(false);

  const o = { x: cur.x, y: cur.y, z: cur.z, f: world.scale.z };
  viewTween = new TWEEN.Tween(o)
    .to({ x: dest.x, y: dest.y, z: dest.z, f: to3D ? 1 : FLAT }, 1000)
    .easing(TWEEN.Easing.Cubic.InOut)
    .onUpdate((_, k) => {
      camera.position
        .copy(controls.target)
        .add(new THREE.Vector3(o.x, o.y, o.z));
      world.scale.z = Math.max(FLAT, o.f); //el mundo se aplasta / se infla en z
      if (!to3D && !is2D && k > 0.5) setStyle2D(true);
    })
    .onComplete(() => {
      if (!to3D && !is2D) setStyle2D(true);
      controls.enabled = view3D;
    })
    .start();
}

function updateCamera(dt) {
  const want = new THREE.Vector3(pPos.x, pPos.y + 1.5, 0);
  const delta = want.sub(controls.target).multiplyScalar(1 - Math.exp(-6 * dt));
  controls.target.add(delta);
  camera.position.add(delta);
  controls.update();
  for (const p of parallax) {
    p.obj.position.x = p.x0 + controls.target.x * p.f;
    p.obj.position.y = p.y0 + controls.target.y * 0.9;
  }
  sun.target.position.set(pPos.x, pPos.y, 0);
  sun.position.set(pPos.x - 10, pPos.y + 30, 20);
}

// en 3D: sol, nubes, montañas con parallax, agua, árboles y hierba al viento, lluvia
// en 2D: las mismas formas como siluetas grises
let backdrop, decor, cloudMat, sunMat, rain;
let parallax = [];
let sceneryAnim = [];
let mood = 0; //0 = día soleado, 1 = tormenta
const dummy = new THREE.Object3D();

function radialTex(stops, size = 128) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  const gr = g.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2
  );
  stops.forEach(([p, a]) => gr.addColorStop(p, `rgba(255,255,255,${a})`));
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  return srgb(new THREE.CanvasTexture(c));
}

//cielo y nubes cambian de día a tormenta según la dificultad
function paintSky(m) {
  const g = skyCanvas.getContext("2d");
  const gr = g.createLinearGradient(0, 0, 0, 256);
  const col = (a, b) =>
    "#" + new THREE.Color(a).lerp(new THREE.Color(b), m).getHexString();
  gr.addColorStop(0, col("#8fcfff", "#4a5566"));
  gr.addColorStop(1, col("#e9f7ff", "#98a3b3"));
  g.fillStyle = gr;
  g.fillRect(0, 0, 2, 256);
  skyTex.needsUpdate = true;
  cloudMat.color.setHex(0xffffff).lerp(new THREE.Color(0x4a5260), m);
  sunMat.opacity = 1 - m;
  rain.visible = m > 0.6;
}

//tween: la atmósfera se oscurece suavemente al pasar una bandera
function setMood(target) {
  new TWEEN.Tween({ m: mood })
    .to({ m: target }, 1500)
    .onUpdate((o) => {
      mood = o.m;
      paintSky(mood);
    })
    .start();
}

function addMountains(c3d, c2d, order, z, f, y0, hMin, hMax, seed) {
  const r = rng(seed);
  const shape = new THREE.Shape();
  shape.moveTo(-250, -80);
  shape.lineTo(-250, hMin);
  for (let x = -250; x < 250; x += 8 + r() * 10) {
    shape.lineTo(x, hMin + r() * (hMax - hMin));
  }
  shape.lineTo(250, -80);
  const m3 = new THREE.MeshBasicMaterial({
    color: c3d,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), m3);
  mesh.position.z = z;
  backdrop.add(mesh);
  parallax.push({ obj: mesh, f, x0: 0, y0 });
  reg(mesh, m3, mat2(c2d), order);
}

function buildScenery() {
  backdrop = new THREE.Group();
  decor = new THREE.Group();
  scene.add(backdrop);
  world.add(decor);
  const glow = radialTex([
    [0, 1],
    [0.25, 0.6],
    [1, 0],
  ]);
  addMountains(0x9fc4e8, 0xc9c9c9, -29, -78, 0.96, -40, 14, 42, 5);
  addMountains(0x7fae8f, 0x8f8f8f, -27, -58, 0.9, -36, 8, 26, 17);

  //sol: resplandor en 3D, disco negro en 2D
  sunMat = new THREE.SpriteMaterial({
    map: glow,
    color: 0xfff2b0,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sunS = new THREE.Sprite(sunMat);
  const disc = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glow,
      color: 0,
      alphaTest: 0.5,
      transparent: false,
      ...flat,
    })
  );
  disc.scale.set(24, 24, 1);
  for (const s of [sunS, disc]) {
    backdrop.add(s);
    parallax.push({ obj: s, f: 0.97, x0: 30, y0: 20 });
  }
  reg(sunS, sunMat, sunMat, -30, null, "3d");
  reg(disc, disc.material, disc.material, -30, null, "2d");
  sceneryAnim.push((t) => sunS.scale.setScalar(50 + Math.sin(t * 0.8) * 2.5));

  //nubes a la deriva (en 2D, siluetas gris claro recortadas)
  const cloudTex = radialTex([
    [0, 0.85],
    [1, 0],
  ]);
  cloudMat = new THREE.SpriteMaterial({
    map: cloudTex,
    transparent: true,
    depthWrite: false,
  });
  const cloud2D = new THREE.SpriteMaterial({
    map: cloudTex,
    color: 0xdcdcdc,
    alphaTest: 0.35,
    transparent: false,
    ...flat,
  });
  const layer = new THREE.Group();
  backdrop.add(layer);
  parallax.push({ obj: layer, f: 0.88, x0: 0, y0: 0 });
  const clouds = [];
  for (let k = 0; k < 12; k++) {
    const c = new THREE.Sprite(cloudMat);
    const w = 14 + Math.random() * 18;
    c.scale.set(w, w * 0.5, 1);
    c.position.set(
      -140 + Math.random() * 280,
      6 + Math.random() * 18,
      -35 - Math.random() * 35
    );
    c.userData.v = 0.4 + Math.random() * 1.2;
    layer.add(c);
    clouds.push(c);
    reg(c, cloudMat, cloud2D, -28);
  }
  sceneryAnim.push((t, dt) => {
    for (const c of clouds) {
      c.position.x += c.userData.v * dt * (1 + 3 * mood);
      if (c.position.x > 150) c.position.x = -150;
    }
  });

  //lluvia que sigue a la cámara (aparece al subir la dificultad)
  const n = 420;
  const arr = new Float32Array(n * 6);
  const sp = [];
  for (let k = 0; k < n; k++) {
    const x = (Math.random() - 0.5) * 56;
    const y = -18 + Math.random() * 40;
    const z = -14 + Math.random() * 24;
    arr.set([x, y, z, x - 0.12, y - 0.9, z], k * 6);
    sp.push(24 + Math.random() * 10);
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute("position", new THREE.BufferAttribute(arr, 3));
  const r3 = new THREE.LineBasicMaterial({
    color: 0xaac4ff,
    transparent: true,
    opacity: 0.55,
  });
  const r2 = new THREE.LineBasicMaterial({
    color: 0x222222,
    transparent: true,
    opacity: 0.5,
    ...flat,
  });
  rain = new THREE.LineSegments(rg, r3);
  rain.frustumCulled = false;
  rain.visible = false;
  backdrop.add(rain);
  parallax.push({ obj: rain, f: 1, x0: 0, y0: 0 });
  reg(rain, r3, r2, 7);
  let flash = 4;
  sceneryAnim.push((t, dt) => {
    if (!rain.visible) return;
    for (let k = 0; k < n; k++) {
      arr[k * 6 + 1] -= sp[k] * dt;
      arr[k * 6 + 4] -= sp[k] * dt;
      if (arr[k * 6 + 1] < -18) {
        arr[k * 6 + 1] += 40;
        arr[k * 6 + 4] += 40;
      }
    }
    rg.attributes.position.needsUpdate = true;
    //tween: relámpagos con la tormenta fuerte
    if (mood > 0.8 && (flash -= dt) < 0) {
      flash = 4 + Math.random() * 6;
      new TWEEN.Tween({ v: 0 })
        .to({ v: 1 }, 70)
        .yoyo(true)
        .repeat(3)
        .onUpdate((o) => (hemi.intensity = 0.85 + o.v * 2.6))
        .onComplete(() => (hemi.intensity = 0.85))
        .start();
    }
  });

  //agua bajo el nivel: plano con olas en 3D, franja ondulante en 2D
  const minX = bounds.minX - 30;
  const width = bounds.maxX - minX + 30;
  const cx = minX + width / 2;
  const wGeo = new THREE.PlaneGeometry(width, 40, 140, 10);
  const wMat = new THREE.MeshStandardMaterial({
    color: 0x2a7fbf,
    roughness: 0.25,
    metalness: 0.1,
    transparent: true,
    opacity: 0.9,
  });
  const water = new THREE.Mesh(wGeo, wMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(cx, -8, 0);
  const base = wGeo.attributes.position.array.slice();
  const w2Geo = new THREE.PlaneGeometry(width, 20, 140, 1);
  const water2D = new THREE.Mesh(w2Geo, mat2(0xd8d8d8));
  water2D.position.set(cx, -18, 0); //borde superior en y = -8
  decor.add(water, water2D);
  reg(water, wMat, wMat, 0, null, "3d");
  reg(water2D, water2D.material, water2D.material, -3, null, "2d");
  sceneryAnim.push((t) => {
    const pos = wGeo.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const x = base[k * 3];
      const y = base[k * 3 + 1];
      pos.setZ(
        k,
        Math.sin(x * 0.5 + t * 2) * 0.25 + Math.cos(y * 0.7 + t * 1.6) * 0.2
      );
    }
    pos.needsUpdate = true;
    wGeo.computeVertexNormals();
    const p2 = w2Geo.attributes.position;
    for (let k = 0; k <= 140; k++) {
      p2.setY(k, 10 + Math.sin(p2.getX(k) * 0.5 + t * 2) * 0.25);
    }
    p2.needsUpdate = true;
  });

  //árboles (tween: se mecen) y hierba (instancias) sobre el césped
  const trunk = new THREE.MeshStandardMaterial({
    color: 0x6b4423,
    roughness: 1,
  });
  const leaf = new THREE.MeshStandardMaterial({
    color: 0x3f8f3a,
    roughness: 0.9,
  });
  const treeSil = mat2(0xbdbdbd);
  const blades = [];
  for (const p of level.platforms.filter((p) => p.kind !== "stone")) {
    for (let k = 0; k < Math.floor(p.w / 7); k++) {
      const x = p.x - p.w / 2 + 2 + (k + Math.random() * 0.6) * 7;
      const free = [...level.walls, ...level.flags].every(
        (o) => Math.abs(o.x - x) > 2
      );
      if (!free || x < -12) continue;
      const tree = new THREE.Group();
      const parts = [
        [new THREE.CylinderGeometry(0.12, 0.2, 1.3, 8), trunk, 0.65],
        [new THREE.ConeGeometry(0.95, 1.7, 9), leaf, 2.0],
        [new THREE.ConeGeometry(0.7, 1.4, 9), leaf, 2.9],
      ];
      for (const [geo, mat, y] of parts) {
        const m = new THREE.Mesh(geo, mat);
        m.position.y = y;
        m.castShadow = true;
        reg(m, mat, treeSil, -2);
        tree.add(m);
      }
      tree.scale.setScalar(0.8 + Math.random() * 0.6);
      tree.position.set(x, p.y + p.h / 2, -1 - Math.random() * 0.8);
      decor.add(tree);
      new TWEEN.Tween({ a: -0.04 })
        .to({ a: 0.04 }, 1800 + Math.random() * 1500)
        .easing(TWEEN.Easing.Sinusoidal.InOut)
        .yoyo(true)
        .repeat(Infinity)
        .delay(Math.random() * 1000)
        .onUpdate((o) => (tree.rotation.z = o.a))
        .start();
    }
    for (let k = 0; k < p.w * 5; k++) {
      blades.push({
        x: p.x - p.w / 2 + 0.2 + Math.random() * (p.w - 0.4),
        y: p.y + p.h / 2,
        z:
          Math.random() < 0.5
            ? -1.9 + Math.random() * 1.4
            : 0.5 + Math.random() * 1.4,
        h: 0.35 + Math.random() * 0.45,
        ph: Math.random() * 6.28,
      });
    }
  }
  const bg = new THREE.ConeGeometry(0.05, 1, 4);
  bg.translate(0, 0.5, 0); //la base en el origen
  const gMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.8,
  });
  const grass = new THREE.InstancedMesh(bg, gMat, blades.length);
  const col = new THREE.Color();
  blades.forEach((b, k) => {
    grass.setColorAt(
      k,
      col.setHSL(0.27 + Math.random() * 0.07, 0.55, 0.28 + Math.random() * 0.15)
    );
  });
  grass.frustumCulled = false;
  decor.add(grass);
  reg(grass, gMat, mat2(0x7a7a7a), -1);
  sceneryAnim.push((t) => {
    //viento: cada brizna se inclina con una fase distinta
    blades.forEach((b, k) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.z =
        Math.sin(t * 1.7 + b.ph) * 0.18 + Math.sin(t * 0.5 + b.x * 0.2) * 0.1;
      dummy.scale.set(1, b.h, 1);
      dummy.updateMatrix();
      grass.setMatrixAt(k, dummy.matrix);
    });
    grass.instanceMatrix.needsUpdate = true;
  });
  paintSky(0);
}

//interfaz (HUD)
function createHUD() {
  const style = document.createElement("style");
  style.textContent = `
    html, body { margin: 0; padding: 0; overflow: hidden; font-family: sans-serif; }
    #hud { position: fixed; top: 12px; left: 12px; width: 300px; padding: 10px 14px; background: rgba(255,255,255,0.88); border-radius: 8px; font-size: 13px; line-height: 1.5; user-select: none; z-index: 10; }
    #hud h3 { margin: 0 0 6px; }
    #hud ul { margin: 8px 0; padding-left: 16px; }
    #hud button { cursor: pointer; }
    #hud .fila { display: flex; align-items: center; gap: 6px; }
    #hud .barra { display: inline-block; width: 140px; height: 10px; background: #ccc; border-radius: 5px; overflow: hidden; }
    #hud .barra span { display: block; height: 100%; }
    #hud .vidas { color: #d62839; letter-spacing: 2px; }
    #marca { position: fixed; right: 18px; bottom: 14px; z-index: 10; pointer-events: none; font: bold 18px sans-serif; color: #111; background: rgba(255,255,255,0.75); padding: 6px 14px; border-radius: 8px; }
    #win { display: none; position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%) scale(0); padding: 24px 48px; text-align: center; background: rgba(255,255,255,0.94); border: 4px solid #e63946; border-radius: 16px; z-index: 20; font-family: sans-serif; }
    #win h1 { margin: 0 0 8px; color: #e63946; }
    #msg { position: fixed; top: 14px; left: 50%; transform: translateX(-50%); text-align: center; background: rgba(0,0,0,0.72); color: #fff; padding: 8px 22px; border-radius: 10px; z-index: 12; pointer-events: none; opacity: 0; font-family: sans-serif; max-width: 55vw; }
    #msg b { display: block; font-size: 20px; }
    #flash { position: fixed; inset: 0; background: rgba(220,0,0,0.4); opacity: 0; pointer-events: none; z-index: 15; }
  `;
  document.head.appendChild(style);

  const add = (id, html) => {
    const d = document.createElement("div");
    d.id = id;
    d.innerHTML = html;
    document.body.appendChild(d);
    return d;
  };
  const panel = add(
    "hud",
    `<h3>Stickman Runner</h3>
    <div class="fila">Bandera: <b class="ban"></b> · Vidas: <b class="vidas"></b></div>
    <div class="fila">Vista: <b class="vista">2D</b> · Tiempo: <b class="tiempo"></b></div>
    <div class="fila">Tinta: <span class="barra"><span class="tinta" style="background:#2b2b2b"></span></span></div>
    <div class="fila">Recorrido: <span class="barra"><span class="prog" style="background:#2a9d8f"></span></span></div>
    <div class="fila">Llevando caja: <b class="llevando"></b></div>
    <ul>
      <li><b>A / D</b> mover · <b>W / Espacio</b> saltar</li>
      <li><b>Clic izq. (mantener)</b> dibujar: ¡la tinta te protege de lo que cae!</li>
      <li><b>Z</b> deshacer trazo · <b>C</b> borrar todo</li>
      <li><b>F</b> coger / soltar caja · <b>E</b> lanzarla (rompe paredes agrietadas)</li>
      <li><b>V</b> cambiar 2D / 3D · <b>Clic dcho.</b> rotar (3D)</li>
      <li><b>R</b> reiniciar la partida</li>
    </ul>
    <button class="btn">Cambiar vista 2D / 3D</button>
    <div style="margin-top:6px;font-size:11px;color:#555">Autor: ${AUTOR}</div>`
  );
  hud.win = add(
    "win",
    `<h1>¡Meta alcanzada!</h1><p class="tiempo"></p><p>Pulsa <b>R</b> para jugar de nuevo</p>`
  );
  hud.msg = add("msg", `<b></b><span></span>`);
  hud.flash = add("flash", "");
  const q = (s) => panel.querySelector(s);
  Object.assign(hud, {
    ban: q(".ban"),
    vidas: q(".vidas"),
    vista: q(".vista"),
    tiempo: q(".tiempo"),
    tinta: q(".tinta"),
    prog: q(".prog"),
    llevando: q(".llevando"),
    btn: q(".btn"),
    winTime: hud.win.querySelector(".tiempo"),
  });
}

function showMessage(title, sub) {
  hud.msg.querySelector("b").textContent = title;
  hud.msg.querySelector("span").textContent = sub || "";
  if (msgTween) msgTween.stop();
  hud.msg.style.opacity = 1;
  msgTween = new TWEEN.Tween({ o: 1 })
    .to({ o: 0 }, 700)
    .delay(4500)
    .onUpdate((v) => (hud.msg.style.opacity = v.o))
    .start();
}

function updateHUD() {
  const total = level.flags.length;
  hud.ban.textContent = `${diff}/${total}`;
  hud.vidas.textContent = "♥".repeat(lives) + "♡".repeat(MAX_LIVES - lives);
  hud.tiempo.textContent = elapsed.toFixed(1) + " s";
  hud.tinta.style.width = (ink / INK_MAX) * 100 + "%";
  hud.llevando.textContent = held ? "sí" : "no";
  const goal = level.flags[total - 1].x;
  hud.prog.style.width =
    Math.max(0, Math.min(1, (pPos.x + 14) / (goal + 14))) * 100 + "%";
}

function showError(err) {
  const box = document.createElement("pre");
  box.style.cssText =
    "position:fixed;right:12px;top:12px;max-width:50vw;max-height:80vh;overflow:auto;background:#300;color:#fff;padding:10px;font-size:12px;z-index:99;white-space:pre-wrap";
  box.textContent = "ERROR: " + (err && err.stack ? err.stack : err);
  document.body.appendChild(box);
}

// bucle de animación
function animationLoop() {
  requestAnimationFrame(animationLoop);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!won) elapsed += dt;

  updatePlayer(dt);
  updateHeld();
  for (const c of crates) {
    const v = c.body.getLinearVelocity();
    c.speedBefore = Math.hypot(v.x(), v.y());
  }
  physicsWorld.stepSimulation(dt, 10);
  syncMeshes();
  updateBreakables();
  updateFallers(dt);
  checkFlags();
  animateStickman(dt);
  animateFlags(clock.elapsedTime);
  for (const f of sceneryAnim) f(clock.elapsedTime, dt);

  TWEEN.update();
  updateCamera(dt);
  updateHUD();
  renderer.render(scene, camera);
}

// inicio
function start() {
  window.addEventListener("error", (e) => showError(e.error || e.message));
  createHUD(); //primero la interfaz, para poder mostrar errores en pantalla
  try {
    buildTextures();
    INK3D = stdMat("ink", 1, 1);
    FRAG3D = stdMat("brick", 0.3, 0.3);
    initGraphics();
    initPhysics();
    generateLevel();
    bounds.maxX = Math.max(...level.platforms.map((p) => p.x + p.w / 2)) - 1;
    level.platforms.forEach(addPlatform);
    level.walls.forEach(addWall);
    level.crates.forEach(([x, y]) => addCrate(x, y));
    level.flags.forEach(createFlag);
    createPlayer();
    buildScenery();
    initInput();
    setStyle2D(true); //se empieza en vista 2D
    showMessage(
      "Llega a la última bandera",
      "Cada bandera guarda tu avance, pero sube la dificultad"
    );
    animationLoop();
  } catch (err) {
    showError(err);
    throw err;
  }
}

Ammo(Ammo).then(start);
