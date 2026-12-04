import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { createSkyDome, fbm, paintTexture, seededRandom, tileNoise, useStudioLight } from "../../../shared/three/look.js";
import { distanceFromDelay, SOUND_M_PER_S, thunderDelay } from "../../../shared/storm.js";

const UNITS_PER_KM = 2.6; // 들판을 줄여 그린다: 1km = 2.6칸
const SOUND_UNITS = (SOUND_M_PER_S / 1000) * UNITS_PER_KM; // 소리가 화면에서 1초에 가는 칸
const HOUSE_X = 9;
const RULER_Z = 2.2; // 거리 눈금은 집 앞쪽 땅에 깐다
const CLOUD_BASE = 7; // 구름 밑면 (약 2.7km)
const CLOUD_SHIFT = -1.3; // 번개 친 곳보다 구름 가운데가 조금 왼쪽에 있다
const MAX_CHARGES = 12;
const CHARGE_TIME = 2.6; // 전기가 쌓이는 화면 시간
const LEADER_TIME = 1.1; // 계단 길이 내려오는 시간 (실제는 0.01초쯤이지만 보이게 늘렸다)
const REST = 2.4; // 천둥을 들은 뒤 다음 번개까지

/* 집: 가운데가 HOUSE_X, 앞면이 +z */
const WALL_W = 2.4;
const WALL_H = 1.5;
const WALL_D = 1.9;
const ROOF_H = 0.85;
const ROOF_LEN = WALL_W * 1.14;
const ROD_LX = 0.75;
const ROD_BASE = WALL_H + ROOF_H;
const ROD_TOP = ROD_BASE + 0.95;
const HOUSE_K = 1.4; // 집 전체를 이만큼 키워 그린다
const ROD_X = HOUSE_X + ROD_LX * HOUSE_K; // 피뢰침 끝의 세상 좌표
const ROD_Y = ROD_TOP * HOUSE_K;

const BODIES = {
  charges: {
    id: "charges",
    title: "⚡ 구름 속 + 와 − 전기",
    text: "쌘비구름 속에서는 센 바람을 타고 작은 얼음 알갱이가 올라가고, 무거운 싸락우박은 내려가며 서로 부딪혀요. 이때 전기가 나뉘어 얼음 알갱이는 +, 싸락우박은 − 전기를 띠어요. 그래서 구름 위쪽엔 +, 아래쪽엔 − 가 모이고, 그 아래 땅에는 − 전기에 끌려 + 전기가 모여요.",
  },
  rod: {
    id: "rod",
    title: "📍 피뢰침",
    text: "지붕 위 뾰족한 쇠막대와 땅속까지 이어진 굵은 전선이에요. 번개가 집에 떨어지면 전기가 이 길을 따라 땅으로 빠져나가 집과 사람이 안전해요. 270여 년 전 벤저민 프랭클린이 처음 생각해 냈어요.",
  },
  window: {
    id: "observer",
    title: "👀 창가에서 세는 아이",
    text: "번쩍하는 순간부터 천둥이 들릴 때까지 초를 세어요. 소리는 3초에 약 1km 가니까, 센 초를 3으로 나누면 번개까지 거리(km)예요. 천둥이 들릴 만큼 가깝다면 건물 안에 있어야 안전해요.",
  },
};

/* ---------------- 질감 ---------------- */

/** 동그란 빛 번짐 (번쩍임, 전기 알갱이) */
const glowTexture = () =>
  paintTexture("lightning-glow", {
    size: 128,
    paint(ctx, size) {
      const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.3, "rgba(255,255,255,0.5)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    },
  });

/** + / − 전기 표시: 색 동그라미에 흰 기호 */
const chargeTexture = (sign) =>
  paintTexture(`lightning-${sign > 0 ? "plus" : "minus"}`, {
    size: 64,
    paint(ctx, size) {
      const c = size / 2;
      const g = ctx.createRadialGradient(c - 6, c - 6, 2, c, c, c - 3);
      g.addColorStop(0, sign > 0 ? "#ffb0b8" : "#b8e2ff");
      g.addColorStop(1, sign > 0 ? "#e8304a" : "#1f78e0");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(c, c, c - 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(255,255,255,0.9)";
      ctx.stroke();
      ctx.fillStyle = "#fff";
      ctx.fillRect(c - 14, c - 3.5, 28, 7);
      if (sign > 0) ctx.fillRect(c - 3.5, c - 14, 7, 28);
    },
  });

/** 불 켜진 창: 노란 방 안에 창밖을 보는 아이 그림자, 십자 창틀 */
const windowTexture = () =>
  paintTexture("lightning-window", {
    size: 128,
    paint(ctx, size) {
      const g = ctx.createRadialGradient(size * 0.5, size * 0.35, 4, size * 0.5, size * 0.5, size * 0.75);
      g.addColorStop(0, "#fff2c0");
      g.addColorStop(1, "#e8a040");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = "#3a2418";
      ctx.beginPath();
      ctx.arc(size * 0.42, size * 0.56, size * 0.13, 0, Math.PI * 2); // 머리
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(size * 0.42, size * 1.02, size * 0.26, size * 0.3, 0, 0, Math.PI * 2); // 어깨
      ctx.fill();
      ctx.fillStyle = "#f6efe2";
      ctx.fillRect(size * 0.47, 0, size * 0.06, size);
      ctx.fillRect(0, size * 0.47, size, size * 0.06);
      ctx.lineWidth = size * 0.08;
      ctx.strokeStyle = "#f6efe2";
      ctx.strokeRect(0, 0, size, size);
    },
  });

/** 풀밭 결: 땅 색(꼭짓점 색)에 곱해지는 잔무늬 */
const grassTexture = () => {
  const noise = tileNoise(113, 32);
  const random = seededRandom(117);
  return paintTexture("lightning-grass", {
    size: 256,
    repeat: 60,
    pixel(u, v) {
      const k = 200 + 45 * fbm(noise, u * 16, v * 16, 4) + (random() - 0.5) * 30;
      return [k * 0.95, k, k * 0.9];
    },
  });
};

/* ---------------- 땅·나무 ---------------- */

const terrainNoise = tileNoise(101, 32);
/** 번개가 치는 들판은 평평하고, 뒤쪽으로 언덕과 산이 이어진다 */
function groundHeight(x, z) {
  const back = THREE.MathUtils.smoothstep(-z, 14, 60);
  const far = THREE.MathUtils.smoothstep(-z, 70, 160);
  return fbm(terrainNoise, x * 0.03 + 3, z * 0.03 + 7, 4) * 5 * back + far * (10 + 30 * fbm(terrainNoise, x * 0.01, z * 0.01 + 4, 3));
}

function createTerrain() {
  const geometry = new THREE.PlaneGeometry(420, 320, 180, 140);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(-10, 0, -100);
  const p = geometry.attributes.position;
  const colors = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  const lush = new THREE.Color(0x3f6a34);
  const dry = new THREE.Color(0x6f7a46);
  const far = new THREE.Color(0x4a5466);
  for (let i = 0; i < p.count; i += 1) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const y = groundHeight(x, z);
    p.setY(i, y);
    c.copy(lush).lerp(dry, fbm(terrainNoise, x * 0.06, z * 0.06, 3) * 0.7);
    c.lerp(far, THREE.MathUtils.smoothstep(y, 8, 30) * 0.7);
    c.toArray(colors, i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const ground = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: grassTexture(), vertexColors: true, roughness: 0.95 }));
  ground.receiveShadow = true;
  return ground;
}

/** 들판 뒤쪽 숲과 집 옆 나무 몇 그루 */
function createTrees() {
  const random = seededRandom(57);
  const spots = [
    { x: HOUSE_X + 3.2, z: -1.4, s: 1.8 },
    { x: HOUSE_X + 4.4, z: 0.8, s: 1.3 },
    { x: HOUSE_X - 2.9, z: -2.2, s: 1.5 },
  ];
  while (spots.length < 150) {
    const x = -70 + random() * 120;
    const z = -10 - random() ** 1.4 * 60;
    if (fbm(terrainNoise, x * 0.05 + 20, z * 0.05, 3) < 0.48) continue; // 숲은 무리 지어
    spots.push({ x, z, s: 1 + random() * 0.9 });
  }
  const geometry = mergeGeometries([
    new THREE.CylinderGeometry(0.07, 0.1, 0.6, 6).translate(0, 0.3, 0),
    new THREE.ConeGeometry(0.55, 0.9, 7).translate(0, 0.9, 0),
    new THREE.ConeGeometry(0.42, 0.8, 7).translate(0, 1.35, 0),
    new THREE.ConeGeometry(0.26, 0.6, 7).translate(0, 1.75, 0),
  ]);
  const trees = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), spots.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  const c = new THREE.Color();
  spots.forEach((t, i) => {
    trees.setMatrixAt(i, m.compose(v.set(t.x, groundHeight(t.x, t.z) - 0.05, t.z), q, s.setScalar(t.s)));
    trees.setColorAt(i, c.setHSL(0.33 + random() * 0.05, 0.35, 0.16 + random() * 0.08));
  });
  trees.castShadow = trees.receiveShadow = true;
  return trees;
}

/* ---------------- 쌘비구름 ---------------- */

/** 아래는 평평하고, 위로 높이 솟았다가 꼭대기가 모루처럼 넓게 퍼진 쌘비구름 (가운데 아래가 원점) */
function cumulonimbusGeometry() {
  const random = seededRandom(31);
  const noise = tileNoise(37, 16);
  const puffs = [];
  const add = (x, y, z, r, squash = 1) => puffs.push(new THREE.IcosahedronGeometry(r, 3).scale(1, squash, 1).translate(x, y, z));
  // 넓은 밑동: 비를 뿌리는 어두운 밑면
  for (let i = 0; i < 18; i += 1) {
    const a = (i / 18) * Math.PI * 2 + random() * 0.3;
    const d = 0.5 + random() * 0.5;
    add(Math.cos(a) * 4.3 * d, CLOUD_BASE + 0.8 + random() * 0.6, Math.sin(a) * 2.5 * d, 1.3 + random() * 0.6, 0.75);
  }
  // 위로 솟은 탑: 올라갈수록 가늘어지고, 높은 바람에 오른쪽으로 살짝 기운다
  for (let y = CLOUD_BASE + 1.8; y < CLOUD_BASE + 7.6; y += 0.65) {
    const h = (y - CLOUD_BASE) / 8;
    const r = 3.5 - h * 1.3;
    for (let k = 0; k < 6; k += 1) {
      const a = random() * Math.PI * 2;
      add(h * 0.9 + Math.cos(a) * r * 0.6, y + random() * 0.3, Math.sin(a) * r * 0.45, r * (0.5 + random() * 0.35));
    }
  }
  // 모루: 더 올라가지 못한 구름 꼭대기가 옆으로 넓게 퍼진다
  for (let i = 0; i < 30; i += 1) {
    const x = -5 + random() * 14;
    const keep = 1 - Math.abs(x - 1.5) / 9;
    add(x, CLOUD_BASE + 7.9 + random() * 0.35, (random() - 0.5) * 3.4 * keep, (0.9 + random() * 0.6) * (0.55 + 0.45 * keep), 0.42);
  }
  add(1.1, CLOUD_BASE + 8.3, 0.2, 1.4, 0.75); // 모루 위로 불쑥 솟은 꼭대기
  const geometry = mergeGeometries(puffs);
  const p = geometry.attributes.position;
  const n = geometry.attributes.normal;
  const colors = new Float32Array(p.count * 3);
  const dark = new THREE.Color(0x283042);
  const mid = new THREE.Color(0x7c8698);
  const top = new THREE.Color(0xe6eaf2);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i += 1) {
    // 매끈한 공을 울퉁불퉁한 꽃양배추처럼 (같은 자리는 같은 값이라 틈이 생기지 않는다)
    const bump = (fbm(noise, (p.getX(i) + p.getZ(i) * 0.7) * 1.3, p.getY(i) * 1.3, 3) - 0.5) * 1.1;
    p.setXYZ(i, p.getX(i) + n.getX(i) * bump, p.getY(i) + n.getY(i) * bump, p.getZ(i) + n.getZ(i) * bump);
    if (p.getY(i) < CLOUD_BASE) {
      p.setY(i, CLOUD_BASE);
      n.setXYZ(i, 0, -1, 0); // 평평한 밑면
    }
    const h = (p.getY(i) - CLOUD_BASE) / 8.4;
    if (h < 0.4) c.copy(dark).lerp(mid, h / 0.4);
    else c.copy(mid).lerp(top, (h - 0.4) / 0.6);
    c.toArray(colors, i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/* ---------------- 번개 ---------------- */

/** from 에서 to 까지 꺾이며 내려오는 길. 옆으로 벗어난 만큼 조금씩 되돌아와 끝은 정확히 to 에 닿는다 */
function jaggedPath(random, from, to, segments, wander) {
  const points = [from.clone()];
  let ox = 0;
  let oz = 0;
  for (let i = 1; i < segments; i += 1) {
    const f = i / segments;
    ox = ox * 0.7 + (random() - 0.5) * wander;
    oz = oz * 0.7 + (random() - 0.5) * wander * 0.7;
    const pull = Math.sin(Math.PI * f) ** 0.5; // 위아래 끝은 제자리로
    points.push(from.clone().lerp(to, f).add(new THREE.Vector3(ox * pull, (random() - 0.5) * 0.15, oz * pull)));
  }
  points.push(to.clone());
  return points;
}

/** 꺾은선 → 굵은 관. 관의 삼각형은 길을 따라 순서대로 쌓여서 drawRange 로 앞부분만 그릴 수 있다 */
function polylineTube(points, radius) {
  const path = new THREE.CurvePath();
  for (let i = 0; i < points.length - 1; i += 1) path.add(new THREE.LineCurve3(points[i], points[i + 1]));
  const tubular = (points.length - 1) * 3;
  const geometry = new THREE.TubeGeometry(path, tubular, radius, 6, false);
  geometry.userData.perStep = 6 * 6; // 관 한 마디의 삼각형 꼭짓점 수
  geometry.userData.steps = tubular;
  return geometry;
}

const SHELL_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;
const SHELL_FRAGMENT = /* glsl */ `
  uniform vec3 color;
  uniform float opacity;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    float rim = 1.0 - abs(dot(normalize(vNormal), normalize(vView)));
    gl_FragColor = vec4(color, pow(rim, 2.2) * opacity);
    #include <colorspace_fragment>
  }
`;

/* 땅에 퍼지는 소리 고리: 맨 앞 고리 뒤로 '우르르' 이어지는 옅은 고리들 */
const RING_VERTEX = /* glsl */ `
  varying vec2 vPos;
  void main() {
    vPos = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const RING_FRAGMENT = /* glsl */ `
  uniform vec3 color;
  uniform float radius;
  uniform float opacity;
  varying vec2 vPos;
  void main() {
    float d = length(vPos);
    float a = exp(-pow((d - radius) / 0.09, 2.0));
    for (int k = 1; k < 4; k++) {
      float r = radius - float(k) * 0.55;
      a += exp(-pow((d - r) / 0.12, 2.0)) * (0.5 / float(k)) * step(0.0, r);
    }
    a *= opacity * step(d, radius + 0.3);
    if (a < 0.01) discard;
    gl_FragColor = vec4(color, a);
    #include <colorspace_fragment>
  }
`;

export function createScene({ canvas, overlay, complete, signal }) {
  const scene = new THREE.Scene();
  useStudioLight(scene, 0.25);
  const FOG = new THREE.Color(0x3a4458);
  scene.fog = new THREE.Fog(FOG, 50, 190);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 700);
  const controls = createOrbitControls(camera, canvas, { minDistance: 8, maxDistance: 110 });
  controls.maxPolarAngle = Math.PI / 2 - 0.05; // 땅 밑으로 들어가지 않게
  const direction = new THREE.Vector3(0.3, 0.17, 1).normalize();
  const framing = { direction, wideTargetX: 0, narrowTargetX: 0, wideDistance: 30, narrowDistance: 60, targetY: 6.3, narrowTargetY: 8.5 };
  const size = { width: 1, height: 1 };

  // 폭풍 하늘: 위는 먹구름빛, 오른쪽 먼 지평선에는 비구름이 지나간 뒤의 저녁 햇빛이 남았다
  const sky = createSkyDome({ top: 0x141b2c, horizon: 0x4a5670, bottom: FOG.getHex(), exponent: 0.6, sunDir: [0.9, 0.04, -0.4], sunColor: 0xff9a5a, sunSize: 0, sunGlow: 0.25, haze: 0.18 });
  scene.add(sky);
  const skyTop = sky.userData.uniforms.top.value;
  const skyHorizon = sky.userData.uniforms.horizon.value;
  const SKY_TOP = skyTop.clone();
  const SKY_HORIZON = skyHorizon.clone();
  const FLASH_TOP = new THREE.Color(0x8a90c8);
  const FLASH_HORIZON = new THREE.Color(0xd6dcff);

  const hemi = new THREE.HemisphereLight(0x9aa8c8, 0x2a3024, 0.9);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xd8e0ff, 1.5);
  key.position.set(30, 40, 22);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -40, right: 40, top: 30, bottom: -30, near: 1, far: 140 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.04;
  key.shadow.radius = 4;
  scene.add(key, key.target);
  key.target.position.set(-4, 0, 0);
  // 번개가 번쩍일 때 들판과 구름 밑면을 밝히는 빛
  const flashLight = new THREE.PointLight(0xd6e2ff, 0, 0, 1.2);
  scene.add(flashLight);

  scene.add(createTerrain(), createTrees());
  const pickTargets = [];
  const glow = glowTexture();

  /* ---- 집과 피뢰침 ---- */
  const house = new THREE.Group();
  house.position.set(HOUSE_X, 0, 0);
  house.scale.setScalar(HOUSE_K);
  const walls = new THREE.Mesh(new THREE.BoxGeometry(WALL_W, WALL_H, WALL_D), new THREE.MeshStandardMaterial({ color: 0xe8dcc6, roughness: 0.85 }));
  walls.position.y = WALL_H / 2;
  // 박공지붕: 세모 기둥을 눕혀 용마루가 x 방향으로 가게 한다 (꼭짓점 하나가 위로)
  const roofR = (WALL_D * 1.16) / Math.sqrt(3);
  const roofK = ROOF_H / (1.5 * roofR);
  const roofGeometry = new THREE.CylinderGeometry(roofR, roofR, ROOF_LEN, 3, 1, false, Math.PI / 2).rotateZ(Math.PI / 2);
  roofGeometry.scale(1, roofK, 1).translate(0, WALL_H + 0.5 * roofR * roofK, 0);
  const roof = new THREE.Mesh(roofGeometry, new THREE.MeshStandardMaterial({ color: 0x8a3a2e, roughness: 0.6, flatShading: true }));
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.8, 0.04), new THREE.MeshStandardMaterial({ color: 0x5a3a26, roughness: 0.7 }));
  door.position.set(0.55, 0.4, WALL_D / 2 + 0.01);
  const windowMaterial = new THREE.MeshStandardMaterial({ map: windowTexture(), emissiveMap: windowTexture(), emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.4 });
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), windowMaterial);
  pane.position.set(-0.45, 0.85, WALL_D / 2 + 0.012);
  pane.userData.body = BODIES.window;
  pickTargets.push(pane);
  const windowGlow = new THREE.PointLight(0xffc070, 2.5, 4, 1.5);
  windowGlow.position.set(-0.45, 0.9, WALL_D / 2 + 0.6);
  house.add(walls, roof, door, pane, windowGlow);
  house.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  walls.userData.body = BODIES.window;
  pickTargets.push(walls);

  // 피뢰침: 지붕 끝의 뾰족한 쇠막대, 지붕과 벽을 타고 땅속 판까지 이어진 구리 전선
  const copper = new THREE.MeshStandardMaterial({ color: 0xc07a48, metalness: 0.9, roughness: 0.35, emissive: 0x9ad0ff, emissiveIntensity: 0 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xd0d6e0, metalness: 0.95, roughness: 0.25, emissive: 0x9ad0ff, emissiveIntensity: 0 });
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.04, ROD_TOP - ROD_BASE - 0.12, 10), steel);
  rod.position.set(ROD_LX, (ROD_BASE + ROD_TOP - 0.12) / 2, 0);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.16, 10), steel);
  tip.position.set(ROD_LX, ROD_TOP - 0.06, 0);
  // 용마루를 따라 지붕 끝까지, 박공 아래로 내려와 벽을 타고 땅속 판까지
  const edge = ROOF_LEN / 2 + 0.04;
  const wireLocal = [
    [ROD_LX, ROD_BASE + 0.02, 0],
    [edge, ROD_BASE + 0.02, 0],
    [edge, WALL_H - 0.05, 0],
    [WALL_W / 2 + 0.04, WALL_H - 0.12, 0],
    [WALL_W / 2 + 0.04, 0.03, 0],
    [WALL_W / 2 + 0.55, -0.01, 0.55],
  ].map((a) => new THREE.Vector3(...a));
  const wirePath = new THREE.CurvePath();
  for (let i = 0; i < wireLocal.length - 1; i += 1) wirePath.add(new THREE.LineCurve3(wireLocal[i], wireLocal[i + 1]));
  const wire = new THREE.Mesh(new THREE.TubeGeometry(wirePath, 40, 0.022, 6, false), copper);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 20), copper);
  plate.position.copy(wireLocal[wireLocal.length - 1]);
  const rodTouch = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, ROD_TOP - ROD_BASE + 0.6, 8), new THREE.MeshBasicMaterial());
  rodTouch.visible = false;
  rodTouch.position.set(ROD_LX, (ROD_BASE + ROD_TOP) / 2, 0);
  rodTouch.userData.body = BODIES.rod;
  pickTargets.push(rodTouch);
  house.add(rod, tip, wire, plate, rodTouch);
  // 전기가 전선을 타고 땅으로 내려가는 빛
  const pulse = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xbfe0ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  pulse.scale.setScalar(0.9);
  house.add(pulse);
  const groundFlash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0x9ad0ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  house.add(groundFlash);
  scene.add(house);

  /* ---- 쌘비구름 (번개 칠 곳을 따라 움직인다) ---- */
  const storm = new THREE.Group();
  scene.add(storm);
  const cloudMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, emissive: 0x9ab4ff, emissiveIntensity: 0 });
  const cloud = new THREE.Mesh(cumulonimbusGeometry(), cloudMaterial);
  cloud.castShadow = true;
  cloud.userData.body = BODIES.charges;
  pickTargets.push(cloud);
  storm.add(cloud);
  // 구름 속 번쩍임: 구름이 안에서 밝아진다
  const cloudGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xb8c8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  cloudGlow.position.set(0, CLOUD_BASE + 2, 1.5);
  cloudGlow.scale.set(14, 9, 1);
  storm.add(cloudGlow);

  // + / − 전기: 구름에 가려도 보이게 맨 위에 그린다
  const random = seededRandom(73);
  const chargeSprite = (sign, scale) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: chargeTexture(sign), transparent: true, depthTest: false, depthWrite: false }));
    sprite.scale.setScalar(scale);
    sprite.renderOrder = 6;
    storm.add(sprite);
    return sprite;
  };
  const spread = (y0, y1, half) => () => new THREE.Vector3((random() - 0.5) * 2 * half, y0 + random() * (y1 - y0), 0.6 + random() * 1.6);
  const charges = [
    ...Array.from({ length: MAX_CHARGES }, (_, i) => ({ sprite: chargeSprite(1, 0.5), home: spread(CLOUD_BASE + 6.2, CLOUD_BASE + 7.8, 3.6)(), group: "top", i })),
    ...Array.from({ length: MAX_CHARGES }, (_, i) => ({ sprite: chargeSprite(-1, 0.5), home: spread(CLOUD_BASE + 0.5, CLOUD_BASE + 2, 3)(), group: "bottom", i })),
    ...Array.from({ length: 9 }, (_, i) => ({ sprite: chargeSprite(1, 0.42), home: new THREE.Vector3(-3.6 + i * 0.9 + (random() - 0.5) * 0.3, 0.3, 1.2 + (random() - 0.5) * 1.6), group: "ground", i })),
  ];
  charges.forEach((c) => (c.phase = random() * 6));

  // 얼음 알갱이(작고 가벼워 올라간다, +)와 싸락우박(크고 무거워 내려간다, −)
  const motes = (count, color, size) => {
    const positions = new Float32Array(count * 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const points = new THREE.Points(geometry, new THREE.PointsMaterial({ map: glow, color, size, transparent: true, opacity: 0.85, depthTest: false, depthWrite: false }));
    points.renderOrder = 5;
    points.frustumCulled = false;
    storm.add(points);
    const seeds = Array.from({ length: count }, () => [(random() - 0.5) * 3.2, random(), 0.4 + random() * 1.4, random() * 6]);
    return { geometry, positions, seeds };
  };
  const ice = motes(46, 0xffc8d0, 0.22);
  const graupel = motes(18, 0x9fd0ff, 0.4);
  const COLUMN = [CLOUD_BASE + 1, CLOUD_BASE + 7];

  // 비: 구름 밑에서 땅까지 비스듬히 떨어진다
  const RAIN = 520;
  const rainPositions = new Float32Array(RAIN * 6);
  const rainSeeds = Array.from({ length: RAIN }, () => [(random() - 0.5) * 8, (random() - 0.5) * 4.4, random()]);
  const rainGeometry = new THREE.BufferGeometry();
  rainGeometry.setAttribute("position", new THREE.BufferAttribute(rainPositions, 3));
  const rain = new THREE.LineSegments(rainGeometry, new THREE.LineBasicMaterial({ color: 0xa8b8d8, transparent: true, opacity: 0.38, depthWrite: false }));
  rain.frustumCulled = false;
  storm.add(rain);

  /* ---- 번개 ---- */
  const bolt = new THREE.Group();
  scene.add(bolt);
  // 번개가 땅(또는 피뢰침)에 닿은 자리의 눈부신 빛
  const impact = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xe6eeff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  impact.scale.setScalar(3.2);
  impact.renderOrder = 4;
  scene.add(impact);
  const coreMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const haloMaterial = new THREE.MeshBasicMaterial({ color: 0x6a7cff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const branchCore = coreMaterial.clone();
  const branchHalo = haloMaterial.clone();
  let strands = []; // { geometry, from, span, up } 계단 길이 보이는 범위
  let strikeTop = new THREE.Vector3();
  let strikePoint = new THREE.Vector3();

  function clearBolt() {
    for (const child of [...bolt.children]) {
      child.geometry.dispose();
      bolt.remove(child);
    }
    strands = [];
  }

  /** 새 번개 길을 만든다: 구름에서 내려오는 계단 길, 땅(또는 피뢰침)에서 마중 나오는 길, 곁가지 몇 개 */
  function buildBolt() {
    clearBolt();
    const r = seededRandom(Math.floor(Math.random() * 1e9));
    const onRod = km === 0;
    strikePoint = onRod ? new THREE.Vector3(ROD_X, ROD_Y, 0) : new THREE.Vector3(strikeX(km), 0, 0.3);
    strikeTop = new THREE.Vector3(strikePoint.x + CLOUD_SHIFT * 0.5 + (r() - 0.5) * 1.6, CLOUD_BASE + 0.4, (r() - 0.5) * 0.8);
    const main = jaggedPath(r, strikeTop, strikePoint, 18, 1.1);
    const meet = 14; // 이 마디에서 내려온 길과 올라온 길이 만난다
    const add = (points, radius, core, halo, from, span, up = false) => {
      const coreMesh = new THREE.Mesh(polylineTube(points, radius), core);
      const haloMesh = new THREE.Mesh(polylineTube(points, radius * 5), halo);
      coreMesh.renderOrder = haloMesh.renderOrder = 4;
      bolt.add(haloMesh, coreMesh);
      strands.push({ geometry: coreMesh.geometry, from, span, up }, { geometry: haloMesh.geometry, from, span, up });
    };
    add(main.slice(0, meet + 1), 0.1, coreMaterial, haloMaterial, 0, 1);
    add(main.slice(meet).reverse(), 0.1, coreMaterial, haloMaterial, 0, 1, true);
    // 곁가지: 계단 길이 여러 갈래로 더듬어 내려오다 땅에 닿지 못하고 멈춘 자국
    for (const at of [3, 6, 9, 11]) {
      const start = main[at];
      const side = r() < 0.5 ? -1 : 1;
      const end = start.clone().add(new THREE.Vector3(side * (0.8 + r() * 1.2), -(0.9 + r() * 1.6), (r() - 0.5) * 1.2));
      add(jaggedPath(r, start, end, 5, 0.5), 0.05, branchCore, branchHalo, at / meet, 0.45);
    }
    bolt.visible = true;
  }

  /** 계단 길이 front(0~1) 만큼 내려왔을 때 보이는 부분 */
  function revealBolt(front, rising) {
    for (const s of strands) {
      const f = s.up ? rising : THREE.MathUtils.clamp((front - s.from) / s.span, 0, 1);
      const shown = Math.floor(f * s.geometry.userData.steps);
      s.geometry.setDrawRange(0, shown * s.geometry.userData.perStep);
    }
  }

  /* ---- 소리 물결 ---- */
  const SOUND_COLOR = new THREE.Color(0xffc861);
  const shellUniforms = { color: { value: SOUND_COLOR }, opacity: { value: 0 } };
  const shell = new THREE.Mesh(
    new THREE.SphereGeometry(1, 64, 20, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.ShaderMaterial({ uniforms: shellUniforms, vertexShader: SHELL_VERTEX, fragmentShader: SHELL_FRAGMENT, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
  );
  shell.renderOrder = 3;
  const ringUniforms = { color: { value: SOUND_COLOR }, radius: { value: 0 }, opacity: { value: 0 } };
  const RING_SIZE = 64;
  const ring = new THREE.Mesh(
    new THREE.PlaneGeometry(RING_SIZE, RING_SIZE),
    new THREE.ShaderMaterial({ uniforms: ringUniforms, vertexShader: RING_VERTEX, fragmentShader: RING_FRAGMENT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.renderOrder = 3;
  scene.add(shell, ring);

  /* ---- 거리 눈금: 집에서 번개 친 곳까지 1km 마다 ---- */
  const rulerMaterial = new THREE.MeshBasicMaterial({ color: 0xf2dca6, transparent: true, opacity: 0.75, fog: false });
  const rulerLine = new THREE.Mesh(new THREE.BoxGeometry(1, 0.03, 0.06), rulerMaterial);
  rulerLine.position.set(0, 0.04, RULER_Z);
  const ticks = Array.from({ length: 11 }, (_, k) => {
    const tick = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, k % 5 === 0 ? 0.6 : 0.36), rulerMaterial);
    tick.position.set(HOUSE_X - k * UNITS_PER_KM, 0.05, RULER_Z);
    scene.add(tick);
    return tick;
  });
  scene.add(rulerLine);

  /* ---- 화면 위 글씨 ---- */
  const labels = {
    distance: createLabel(overlay, "", "low"),
    timer: createLabel(overlay, "", "day"),
    boom: createLabel(overlay, "", "warm"),
    plus: createLabel(overlay, "+ 전기", "weight"),
    minus: createLabel(overlay, "− 전기", "high"),
    ground: createLabel(overlay, "땅은 + 전기", "weight"),
    rod: createLabel(overlay, "피뢰침", "pin"),
    sound: createLabel(overlay, "소리 · 1초에 340m", "warm"),
    flash: createLabel(overlay, "번쩍! 빛은 바로 와요", "day"),
  };
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">⛈️ 천둥 번개 관측</p>
    <div class="hud__actions">
      <button type="button" class="hud__btn" data-act="strike">⚡ 번개</button>
      <button type="button" class="hud__btn" data-act="sound" aria-pressed="true">🔊 소리</button>
    </div>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const hudValue = hud.querySelector(".hud__value");
  const hudSub = hud.querySelector(".hud__sub");
  const soundButton = hud.querySelector('[data-act="sound"]');
  let shown = "";
  const say = (value, sub, time = "day") => {
    const k = value + sub + time;
    if (k === shown) return;
    shown = k;
    hudValue.textContent = value;
    hudSub.textContent = sub;
    hud.dataset.time = time;
  };

  /* ---- 천둥소리 (Web Audio): 아이가 화면을 한 번 누른 뒤에만 소리를 낸다 ---- */
  let audio = null;
  let soundOn = true;
  const wake = () => {
    try {
      audio ??= new (window.AudioContext || window.webkitAudioContext)();
      audio.resume();
    } catch {
      // 소리를 못 내는 기기에서도 물결과 시계로 배울 수 있다
    }
  };
  // iOS 는 pointerup·click 에서만 소리를 깨워 주므로 그것도 듣는다
  for (const type of ["pointerdown", "pointerup", "keydown"]) window.addEventListener(type, wake, { signal });
  signal.addEventListener("abort", () => audio?.close()); // 레슨을 나가면 울리던 천둥도 멈춘다
  soundButton.addEventListener(
    "click",
    () => {
      soundOn = !soundOn;
      soundButton.textContent = soundOn ? "🔊 소리" : "🔇 소리";
      soundButton.setAttribute("aria-pressed", String(soundOn));
    },
    { signal }
  );

  /** 천둥: 가까우면 '콰직' 하고 찢어지는 소리, 멀면 높은 소리가 먼저 약해져 낮게 '우르르' 울린다 */
  function playThunder(distanceKm) {
    if (!audio || !soundOn || audio.state !== "running") return;
    try {
      const rate = audio.sampleRate;
      const seconds = 2.4 + distanceKm * 0.25;
      const buffer = audio.createBuffer(1, Math.round(rate * seconds), rate);
      const out = buffer.getChannelData(0);
      const crack = Math.max(0, 1 - distanceKm / 2);
      const attack = 0.01 + distanceKm * 0.03;
      const rolls = Array.from({ length: 6 }, () => [0.2 + Math.random() * seconds * 0.55, 0.3 + Math.random() * 0.5]);
      let brown = 0;
      for (let i = 0; i < out.length; i += 1) {
        const t = i / rate;
        const white = Math.random() * 2 - 1;
        brown = (brown + 0.02 * white) / 1.02;
        let env = Math.exp(-t * 1.4);
        for (const [at, k] of rolls) env += k * Math.exp(-(((t - at) / 0.22) ** 2));
        out[i] = Math.min(1, t / attack) * (brown * 3.2 * env + crack * white * Math.exp(-t * 12) * 0.5);
      }
      const source = audio.createBufferSource();
      source.buffer = buffer;
      const filter = audio.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 250 + 2600 / (1 + distanceKm * 1.5);
      const volume = audio.createGain();
      volume.gain.value = 0.9 / (1 + distanceKm * 0.25);
      source.connect(filter).connect(volume).connect(audio.destination);
      source.start();
    } catch {
      // 소리를 못 내도 장면은 계속된다
    }
  }

  /* ---- 상태 ---- */
  const strikeX = (d) => HOUSE_X - d * UNITS_PER_KM;
  let km = null;
  let stormX = 0;
  let phase = "charge"; // charge → leader → flash(소리 기다리기)
  let charge = 0.3;
  let leaderT = 0;
  let since = 0; // 번쩍한 뒤 흐른 시간(초)
  let heard = false;
  let heardKm = 0;
  let shake = 0;
  let time = 0;
  let view = null; // 거리에 맞춘 카메라 가운데·거리
  const anchor = new THREE.Vector3();

  /** 번개까지 거리에 맞춰 집과 구름이 함께 들어오는 카메라 자리 */
  function viewFor(d, width, height) {
    const left = strikeX(d) + CLOUD_SHIFT - 6.5;
    const right = HOUSE_X + 4;
    const span = right - left;
    framing.wideTargetX = framing.narrowTargetX = (left + right) / 2;
    framing.wideDistance = Math.max(32, span * 1.05);
    framing.narrowDistance = Math.min(105, Math.max(48, span * 2));
    const wide = THREE.MathUtils.clamp((width / height - 0.85) / 0.75, 0, 1);
    return {
      target: new THREE.Vector3(framing.wideTargetX, THREE.MathUtils.lerp(framing.narrowTargetY, framing.targetY, wide), 0),
      distance: THREE.MathUtils.lerp(framing.narrowDistance, framing.wideDistance, wide),
    };
  }

  /** 거리가 바뀌면 카메라를 옮기되 아이가 돌려 놓은 방향은 그대로 둔다 */
  function followView(d) {
    const next = viewFor(d, size.width, size.height);
    if (!view) return;
    const offset = camera.position.clone().sub(controls.target).multiplyScalar(next.distance / view.distance);
    controls.target.add(next.target.clone().sub(view.target));
    camera.position.copy(controls.target).add(offset);
    controls.framedDistance = next.distance;
    view = next;
  }

  function startCharge() {
    phase = "charge";
    bolt.visible = false;
    shellUniforms.opacity.value = 0;
    ringUniforms.opacity.value = 0;
  }

  function startLeader() {
    phase = "leader";
    leaderT = 0;
    charge = 1;
    buildBolt();
    revealBolt(0, 0);
  }

  function returnStroke() {
    phase = "flash";
    since = 0;
    heard = false;
    heardKm = km;
    revealBolt(1, 1);
    charge = 0.25; // 아래쪽 − 전기가 땅으로 빠져나갔다
    flashLight.position.copy(strikeTop).setY(CLOUD_BASE - 0.6).add(new THREE.Vector3(0, 0, 1.5)); // 구름 밑면과 들판을 함께 비춘다
    shell.position.set(strikePoint.x, 0, strikePoint.z);
    ring.position.set(strikePoint.x, 0.06, strikePoint.z);
    if (km === 0) complete("rod");
  }

  function thunder() {
    heard = true;
    shake = 0.9;
    playThunder(heardKm);
    if (heardKm === 3) complete("three-km");
  }

  // 천둥을 기다리는 동안 누르면 그 천둥이 사라져 시간을 못 재므로, 구름이 모으는 중이거나 천둥이 들린 뒤에만 친다
  hud.querySelector('[data-act="strike"]').addEventListener(
    "click",
    () => {
      if (phase === "charge" || (phase === "flash" && heard)) startLeader();
    },
    { signal }
  );

  return {
    scene,
    camera,
    controls,
    pickTargets,

    resize(width, height) {
      size.width = width;
      size.height = height;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      view = viewFor(km ?? 0, width, height);
      applyResponsiveFraming(camera, controls, width, height, framing);
    },

    update(dt, state) {
      const step = state.paused ? 0 : dt * state.speed;
      time += step;
      const d = state.slider;
      if (d !== km) {
        const first = km === null;
        km = d;
        if (first) {
          stormX = strikeX(km) + CLOUD_SHIFT;
          view = viewFor(km, size.width, size.height);
          applyResponsiveFraming(camera, controls, size.width, size.height, framing);
        } else followView(km);
        startCharge();
      }
      // 구름이 새 자리로 미끄러져 간다 (멈춰 있어도 막대를 따른다)
      stormX += (strikeX(km) + CLOUD_SHIFT - stormX) * Math.min(1, dt * 4);
      storm.position.x = stormX;

      /* 번개 한 번의 흐름 */
      if (phase === "charge") {
        charge = Math.min(1, charge + step / CHARGE_TIME);
        if (charge >= 1 && Math.abs(stormX - (strikeX(km) + CLOUD_SHIFT)) < 0.05) startLeader();
      } else if (phase === "leader") {
        leaderT += step;
        const steps = 12;
        const front = Math.min(1, Math.floor((leaderT / LEADER_TIME) * steps + 0.5) / steps); // 멈칫멈칫 계단처럼
        revealBolt(front, THREE.MathUtils.clamp((leaderT / LEADER_TIME - 0.6) / 0.4, 0, 1));
        if (leaderT >= LEADER_TIME) returnStroke();
      } else {
        since += step;
        const delay = thunderDelay(heardKm);
        if (!heard && since >= delay) thunder();
        if (heard && since >= Math.max(delay + REST, 2.6)) startCharge();
      }

      // 번쩍임: 한 번의 번개도 실제로는 서너 번 잇달아 번쩍인다
      let flash = 0;
      if (phase === "flash") {
        for (const [at, k] of [[0, 1], [0.16, 0.75], [0.34, 0.55]]) if (since >= at) flash += k * Math.exp(-(since - at) * 11);
        flash = Math.min(1, flash);
      }
      const leaderGlow = phase === "leader" ? 0.35 + 0.15 * Math.sin(leaderT * 60) : 0;
      const shine = Math.max(flash, leaderGlow);
      bolt.visible = phase === "leader" || (phase === "flash" && since < 0.9);
      coreMaterial.opacity = phase === "leader" ? 0.6 : Math.max(flash, 0.15 * Math.max(0, 1 - since / 0.9));
      haloMaterial.opacity = phase === "leader" ? 0.18 : flash * 0.7;
      coreMaterial.color.setHex(phase === "leader" ? 0xc8b8ff : 0xffffff);
      branchCore.opacity = coreMaterial.opacity * 0.8;
      branchHalo.opacity = haloMaterial.opacity * 0.6;
      flashLight.intensity = flash * 160;
      impact.material.opacity = Math.min(1, flash * 1.3);
      impact.position.copy(strikePoint);
      hemi.intensity = 0.9 + flash * 0.7;
      cloudMaterial.emissiveIntensity = flash * 0.55 + leaderGlow * 0.1;
      cloudGlow.material.opacity = flash * 0.55;
      skyTop.copy(SKY_TOP).lerp(FLASH_TOP, flash * 0.6);
      skyHorizon.copy(SKY_HORIZON).lerp(FLASH_HORIZON, flash * 0.45);
      scene.fog.color.copy(FOG).lerp(FLASH_HORIZON, flash * 0.3);

      // 피뢰침에 떨어지면 전기가 전선을 타고 땅으로 내려간다
      const onRod = phase === "flash" && heardKm === 0 && since < 1.2;
      const down = THREE.MathUtils.clamp(since / 0.7, 0, 1);
      pulse.material.opacity = onRod && down < 1 ? 0.95 : 0;
      if (onRod) pulse.position.copy(wirePath.getPointAt(down));
      groundFlash.material.opacity = onRod ? Math.max(0, Math.sin(Math.PI * THREE.MathUtils.clamp((since - 0.5) / 0.7, 0, 1))) * 0.9 : 0;
      groundFlash.position.copy(plate.position).setY(0.15);
      groundFlash.scale.setScalar(1.6 + down * 1.4);
      steel.emissiveIntensity = copper.emissiveIntensity = onRod ? 0.4 + flash * 2 : 0;

      // 소리 물결: 번개 친 곳에서 1초에 340m 씩 퍼진다
      const radius = phase === "flash" ? since * SOUND_UNITS : 0;
      const reach = heardKm * UNITS_PER_KM;
      const fade = phase === "flash" ? THREE.MathUtils.clamp(1 - (radius - reach - 2) / 3, 0, 1) * Math.min(1, since / 0.15) : 0;
      shell.visible = ring.visible = fade > 0 && radius > 0.05;
      shell.scale.setScalar(Math.max(radius, 0.01));
      shellUniforms.opacity.value = 0.55 * fade;
      ringUniforms.radius.value = radius;
      ringUniforms.opacity.value = 0.9 * fade;

      // 집이 '쾅' 하고 떨린다
      shake = Math.max(0, shake - step);
      house.position.x = HOUSE_X + Math.sin(time * 70) * 0.025 * shake;
      windowMaterial.emissiveIntensity = 0.9;

      // 전기 표시: 쌓인 만큼 보인다
      for (const c of charges) {
        const want = c.group === "top" ? charge * 0.6 + 0.4 : charge;
        const on = c.i < Math.round(want * (c.group === "ground" ? 9 : MAX_CHARGES));
        c.sprite.visible = on;
        if (!on) continue;
        const wob = 0.08 + (phase === "charge" ? 0.05 * charge : 0);
        c.sprite.position.copy(c.home).add(anchor.set(Math.sin(time * 2.2 + c.phase) * wob, Math.cos(time * 1.7 + c.phase) * wob, 0));
      }

      // 얼음 알갱이는 상승 기류를 타고 올라가고, 싸락우박은 천천히 내려간다
      const H = COLUMN[1] - COLUMN[0];
      ice.seeds.forEach(([x, y0, z, ph], i) => {
        const y = (y0 + time * 0.32) % 1;
        ice.positions.set([x + Math.sin(time * 1.3 + ph) * 0.25, COLUMN[0] + y * H, z], i * 3);
      });
      graupel.seeds.forEach(([x, y0, z, ph], i) => {
        const y = 1 - ((y0 + time * 0.12) % 1);
        graupel.positions.set([x * 0.9 + Math.sin(time * 0.9 + ph) * 0.15, COLUMN[0] + y * H, z], i * 3);
      });
      ice.geometry.attributes.position.needsUpdate = graupel.geometry.attributes.position.needsUpdate = true;

      // 비
      rainSeeds.forEach(([x, z, y0], i) => {
        const y = (1 - ((y0 + time * 2.2) % 1)) * CLOUD_BASE;
        const k = i * 6;
        rainPositions[k] = x + (CLOUD_BASE - y) * 0.08;
        rainPositions[k + 1] = y;
        rainPositions[k + 2] = z;
        rainPositions[k + 3] = x + (CLOUD_BASE - y + 0.45) * 0.08;
        rainPositions[k + 4] = Math.max(0, y - 0.45);
        rainPositions[k + 5] = z;
      });
      rainGeometry.attributes.position.needsUpdate = true;

      // 거리 눈금
      const sx = strikeX(km);
      rulerLine.scale.x = Math.max(HOUSE_X - sx, 0.001);
      rulerLine.position.x = (HOUSE_X + sx) / 2;
      rulerLine.visible = km > 0;
      ticks.forEach((tick, k) => (tick.visible = k <= km));
      controls.update();

      /* ---- 정보판 ---- */
      const delay = thunderDelay(heardKm);
      if (phase === "charge") say("구름에 전기가 쌓여요…", "위쪽은 + 전기, 아래쪽은 − 전기", "day");
      else if (phase === "leader") say("번개 길이 내려와요", "계단처럼 꺾이며 땅으로 길을 찾아요", "day");
      else if (heardKm === 0) say("번쩍! 쾅! 바로 위예요", "피뢰침이 전기를 땅으로 보냈어요", "sunset");
      else if (!heard) say(`번쩍! ⏱ ${since.toFixed(1)}초…`, "빛은 벌써 왔어요. 소리가 오는 중", "day");
      else say(`쾅! ${delay.toFixed(1)}초 뒤 천둥`, `${delay.toFixed(1)}초 × 340m ≈ ${distanceFromDelay(delay).toFixed(1)}km`, "sunset");

      /* ---- 이름표 ---- */
      const { width, height } = size;
      const show = !isZoomedOut(controls, 1.6);
      const roomy = width > 560;
      labels.distance.el.textContent = km === 0 ? "바로 위!" : `번개까지 ${km}km`;
      labels.distance.place(anchor.set((HOUSE_X + sx) / 2, 0.1, RULER_Z + 0.5), camera, width, height, show && km > 0);
      const counting = phase === "flash" && !heard;
      labels.timer.el.textContent = `⏱ ${since.toFixed(1)}초`;
      labels.timer.place(anchor.set(HOUSE_X - 1.2, ROD_Y + 1.4, 0), camera, width, height, show && counting);
      labels.boom.el.textContent = heardKm === 0 ? "쾅! 바로 위" : `쾅! ${delay.toFixed(1)}초 뒤`;
      labels.boom.place(anchor.set(HOUSE_X - 1.2, ROD_Y + 1.4, 0), camera, width, height, show && phase === "flash" && heard);
      labels.plus.place(anchor.set(stormX - 3.9, CLOUD_BASE + 7.4, 1.5), camera, width, height, show && roomy);
      labels.minus.place(anchor.set(stormX - 3.6, CLOUD_BASE + 1.1, 1.5), camera, width, height, show && roomy);
      labels.ground.place(anchor.set(stormX - 3.2, 0.2, 2), camera, width, height, show && roomy && charge > 0.5 && km >= 1.5);
      labels.rod.place(anchor.set(ROD_X + 1.3, ROD_Y - 0.4, 0), camera, width, height, show && roomy && !(phase === "flash" && since < delay + REST && heardKm < 1.5));
      const front = Math.min(radius, reach);
      labels.sound.place(anchor.set(strikePoint.x + front, Math.min(front, 2.2) + 0.4, 0.6), camera, width, height, show && counting && radius > 1.2 && reach - radius > 1.2);
      anchor.copy(strikeTop).lerp(strikePoint, 0.4).x -= 2.8;
      labels.flash.place(anchor, camera, width, height, show && phase === "flash" && since < 1.4 && heardKm > 0);
    },
  };
}
