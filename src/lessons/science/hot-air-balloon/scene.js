import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { createSkyDome, fbm, paintTexture, seededRandom, tileNoise, useStudioLight } from "../../../shared/three/look.js";
import { airDensity, balloonLift, charlesVolume, pressureAt, SEA_LEVEL_PA } from "../../../shared/matter.js";

const VOLUME = 2800; // 풍선 부피(m³): 흔한 4~5인승 열기구 크기
const OUTSIDE_C = 15; // 새벽 바깥 공기
const WEIGHT_KG = 600; // 풍선 천·바구니·버너·가스통 + 사람 3명
const CLOUD_M = 1500; // 구름층 높이
const UNITS_PER_M = 0.04; // 높이를 화면에 줄여 그린다 (1,500m → 60칸)
const REAL_PER_SECOND = 40; // '보통' 빠르기에서 화면 1초 = 실제 40초
const HEAT_RATE = 35; // 버너가 공기를 데우는 빠르기 (°C/화면 초)
const COOL_RATE = 18;

/* ---- 열기구 모양 (바구니 바닥이 원점) ---- */
const BASKET_W = 0.78;
const BASKET_H = 0.52;
const BURNER_Y = 1.32;
const MOUTH_Y = 2.25; // 풍선 입구
// 풍선 옆모습 [반지름, 입구에서 잰 높이]: 아래가 좁고 위가 둥근 거꾸로 된 물방울
const PROFILE = [[0.74, 0], [1.05, 0.55], [1.66, 1.45], [2.36, 2.5], [2.86, 3.55], [3.06, 4.5], [3.0, 5.35], [2.7, 6.2], [2.1, 6.95], [1.15, 7.45], [0, 7.62]];
const TOP_Y = MOUTH_Y + 7.62;
const GORES = 16; // 세로 천 조각 수
const CUT = (Math.PI * 2 * 4) / GORES; // 앞쪽(+z)에서 천 4조각만큼 잘라 낸다
const CENTER_Y = 5.6; // 카메라가 바라보는 열기구 가운데
const ARROW_X = 4.4;
const ARROW_Y = 5.4;
const KG_PER_UNIT = 220; // 힘 화살표 길이

/* ---- 공기 알갱이 ---- */
const IN_BASE = 130; // 15°C·땅에서 풍선 속 알갱이 수 (같은 부피 바깥 공기와 같은 빽빽함)
const IN_MAX = 140;
const OUT_COUNT = 520;
const OUT_C = new THREE.Vector3(0, 5.2, 0); // 바깥 공기를 뿌리는 타원체
const OUT_R = new THREE.Vector3(8, 6.6, 4.6);
const COOL = new THREE.Color(0x4aa8ff);
const MILD = new THREE.Color(0xffd27a); // 파랑과 주황을 바로 섞으면 보라가 되어 노랑을 거친다
const WARM = new THREE.Color(0xff5a24);
/** 데워진 정도(0~1) → 알갱이 색: 파랑 → 노랑 → 주황 */
const warmthColor = (target, w) => (w < 0.4 ? target.copy(COOL).lerp(MILD, w / 0.4) : target.copy(MILD).lerp(WARM, (w - 0.4) / 0.6));

const SKY_FOG = 0xe9bea6;

const BODIES = {
  air: {
    id: "air",
    title: "🟠 풍선 속 공기 알갱이",
    text: "데워진 공기 알갱이는 더 빠르게 움직이고 서로 멀리 떨어져요. 그래서 같은 부피에 든 알갱이 수가 바깥보다 적고, 그만큼 가벼워요. 보통 열기구에 든 공기는 데우기 전 무게가 약 3.4톤이나 돼요!",
  },
  envelope: {
    id: "envelope",
    title: "🎈 풍선",
    text: "가볍고 튼튼한 나일론 천 조각을 이어 붙여 만들어요. 버너와 가까운 아래쪽은 불에 잘 타지 않는 천을 써요. 1783년 몽골피에 형제의 첫 열기구는 천에 종이를 덧대어 만들었답니다.",
  },
  mouth: {
    id: "mouth",
    title: "⭕ 풍선 입구",
    text: "열기구 풍선의 아래쪽은 늘 열려 있어요. 공기를 데우면 늘어난 부피만큼 공기가 입구로 빠져나가고, 식으면 바깥 공기가 들어와요. 그래서 풍선 안팎의 압력이 같게 유지돼요.",
  },
  burner: {
    id: "burner",
    title: "🔥 버너",
    text: "프로판 가스를 태워 풍선 속 공기를 데워요. 조종사는 버너를 켜고 끄며 높이를 조절해요. 빨리 내려가고 싶을 땐 풍선 꼭대기의 공기 구멍을 열어 뜨거운 공기를 내보내요.",
  },
  basket: {
    id: "basket",
    title: "🧺 바구니",
    text: "버들가지나 등나무 줄기를 엮어 만들어 가볍고, 땅에 내려앉을 때 충격을 잘 받아 줘요. 사람과 가스통을 싣는데, 열기구와 사람 3명을 모두 합하면 약 600kg이에요.",
  },
};

const GAUGE_SVG = `
  <svg class="gauge" viewBox="0 0 200 104" role="img" aria-label="공기 1세제곱미터의 무게와, 뜨는 힘과 무게 비교">
    <rect width="200" height="104" fill="#0d1436"/>
    <text x="8" y="14" font-size="9.5" fill="#9aa6d6">공기 1m³ 무게</text>
    <text x="8" y="30" font-size="10.5" fill="#d6ecff">바깥</text>
    <rect x="46" y="21" width="104" height="11" rx="5.5" fill="#1e2a5c"/>
    <rect class="bln-g-out" x="46" y="21" height="11" rx="5.5" fill="#4aa8ff"/>
    <text class="bln-t-out" x="194" y="30" text-anchor="end" font-size="10.5" fill="#d6ecff"></text>
    <text x="8" y="46" font-size="10.5" fill="#ffe2c4">풍선 속</text>
    <rect x="46" y="37" width="104" height="11" rx="5.5" fill="#1e2a5c"/>
    <rect class="bln-g-in" x="46" y="37" height="11" rx="5.5" fill="#ff8a3d"/>
    <text class="bln-t-in" x="194" y="46" text-anchor="end" font-size="10.5" fill="#ffe2c4"></text>
    <line x1="8" y1="57" x2="192" y2="57" stroke="#fff" stroke-opacity="0.12"/>
    <text x="8" y="76" font-size="10.5" fill="#c6f7e6">뜨는 힘</text>
    <rect x="46" y="67" width="104" height="11" rx="5.5" fill="#1e2a5c"/>
    <rect class="bln-g-lift" x="46" y="67" height="11" rx="5.5" fill="#4cf0c0"/>
    <text class="bln-t-lift" x="194" y="76" text-anchor="end" font-size="10.5" fill="#c6f7e6"></text>
    <text x="8" y="94" font-size="10.5" fill="#ffd0da">무게</text>
    <rect x="46" y="85" width="104" height="11" rx="5.5" fill="#1e2a5c"/>
    <rect x="46" y="85" width="${((WEIGHT_KG / 1000) * 104).toFixed(1)}" height="11" rx="5.5" fill="#ff6b8b"/>
    <text x="194" y="94" text-anchor="end" font-size="10.5" fill="#ffd0da">${WEIGHT_KG}kg</text>
    <line x1="${(46 + (WEIGHT_KG / 1000) * 104).toFixed(1)}" y1="63" x2="${(46 + (WEIGHT_KG / 1000) * 104).toFixed(1)}" y2="100" stroke="#fff" stroke-opacity="0.6" stroke-dasharray="2.5 2.5"/>
  </svg>`;

const hexRgb = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
const fmt = (n) => Math.round(n).toLocaleString("ko-KR");

/* ---------------- 절차적 질감 ---------------- */

/** 풍선 천: 세로 천 조각마다 색을 번갈아 칠하고, 허리띠 무늬와 꿰맨 선을 넣는다. v=0 이 입구, 1 이 꼭대기 */
function goreTexture(key, palette, band, perTexture, size = 512) {
  const noise = tileNoise(83, 32);
  const random = seededRandom(85);
  const colors = palette.map(hexRgb);
  const bandRgb = hexRgb(band);
  return paintTexture(key, {
    size,
    pixel(u, v) {
      const tv = 1 - v;
      const g = u * perTexture;
      const f = g - Math.floor(g);
      let c = colors[Math.floor(g) % colors.length];
      const zig = 0.455 + 0.032 * (Math.abs(((u * perTexture * 2) % 1) * 2 - 1) * 2 - 1);
      if (tv < 0.075) c = [62, 56, 60]; // 버너 가까운 아래쪽: 불에 강한 짙은 천
      else if (tv > 0.415 && tv < 0.495) c = Math.abs(tv - zig) < 0.011 ? [255, 243, 220] : bandRgb;
      else if (tv > 0.94) c = bandRgb; // 꼭대기 공기 구멍 둘레
      let k = 0.93 + 0.07 * fbm(noise, u * 48, v * 48, 2) + (random() - 0.5) * 0.04;
      if (f < 0.014 || f > 0.986) k *= 0.72; // 천 조각을 꿰맨 세로 줄
      if ((tv * 15) % 1 < 0.025) k *= 0.86; // 가로로 두른 힘 받는 띠
      return c.map((x) => Math.min(255, x * k));
    },
  });
}

/** 엮은 바구니: 가로·세로 줄기가 번갈아 위아래로 지나간다 */
const wickerTexture = () => {
  const noise = tileNoise(91, 16);
  return paintTexture("balloon-wicker", {
    size: 256,
    pixel(u, v) {
      const x = u * 20;
      const y = v * 20;
      const across = (Math.floor(x) + Math.floor(y)) % 2 === 0;
      const t = across ? y % 1 : x % 1;
      const k = (0.5 + 0.5 * Math.sin(t * Math.PI)) * (0.85 + 0.25 * fbm(noise, u * 16, v * 16, 2));
      return [196 * k + 20, 142 * k + 14, 82 * k + 8];
    },
  });
};

/** 풀밭 결: 땅 색(꼭짓점 색)에 곱해지는 밝은 잔무늬 */
const meadowTexture = () => {
  const noise = tileNoise(93, 32);
  const random = seededRandom(95);
  return paintTexture("balloon-meadow", {
    size: 256,
    repeat: 90,
    pixel(u, v) {
      const k = 205 + 40 * fbm(noise, u * 16, v * 16, 4) + (random() - 0.5) * 34;
      return [k * 0.97, k, k * 0.9];
    },
  });
};

/** 둥근 빛 번짐 (해, 새벽 안개) */
const glowTexture = () =>
  paintTexture("balloon-glow", {
    size: 128,
    paint(ctx, size) {
      const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.35, "rgba(255,255,255,0.45)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    },
  });

/* ---------------- 땅 ---------------- */

const terrainNoise = tileNoise(71, 32);
/** 골짜기 뒤쪽을 굽이도는 강의 가운데 z */
const riverZ = (x) => -36 + 10 * Math.sin(x * 0.035) + 5 * Math.sin(x * 0.011 + 1);
const riverCut = (x, z) => THREE.MathUtils.smoothstep(-Math.abs(z - riverZ(x)), -5.5, -1.8);

/** 땅 높이: 띄우는 들판은 평평하고, 멀리 갈수록 언덕이 되었다가 끝에는 산이 둘러싼다 */
function groundHeight(x, z) {
  const d = Math.hypot(x, z);
  const rolling = fbm(terrainNoise, x * 0.03 + 5, z * 0.03 + 5, 4) * 3 * THREE.MathUtils.smoothstep(d, 18, 70);
  const ridge = THREE.MathUtils.smoothstep(d, 130, 300) ** 1.5 * (12 + 50 * fbm(terrainNoise, x * 0.012 + 2, z * 0.012 + 9, 4));
  return THREE.MathUtils.lerp(rolling + ridge, -1.4, riverCut(x, z));
}

function createTerrain() {
  const geometry = new THREE.PlaneGeometry(700, 700, 220, 220);
  geometry.rotateX(-Math.PI / 2);
  const p = geometry.attributes.position;
  const colors = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  const lush = new THREE.Color(0x4f8a38);
  const dry = new THREE.Color(0x9aa85a);
  const mown = new THREE.Color(0x86b85a);
  const rock = new THREE.Color(0x6f7684);
  const bank = new THREE.Color(0x8a7a5a);
  for (let i = 0; i < p.count; i += 1) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const y = groundHeight(x, z);
    p.setY(i, y);
    const d = Math.hypot(x, z);
    c.copy(lush).lerp(dry, fbm(terrainNoise, x * 0.05, z * 0.05, 3) * 0.8);
    c.lerp(mown, THREE.MathUtils.smoothstep(-d, -11, -6) * 0.8); // 열기구를 띄우는 짧게 깎은 풀밭
    c.lerp(rock, THREE.MathUtils.smoothstep(y, 14, 45) * 0.8);
    c.lerp(bank, riverCut(x, z) * 0.7);
    c.toArray(colors, i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const ground = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: meadowTexture(), vertexColors: true, roughness: 0.95 }));
  ground.receiveShadow = true;
  return ground;
}

/** 나무: 둥근 활엽수와 뾰족한 침엽수를 들판 둘레에 무리 지어 심는다 */
function createTrees() {
  const random = seededRandom(27);
  const spots = [];
  while (spots.length < 220) {
    const a = random() * Math.PI * 2;
    const d = 15 + random() ** 1.6 * 130;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    if (riverCut(x, z) > 0.05) continue;
    if (z > -4 && Math.abs(x) < 18 && d < 50) continue; // 카메라와 열기구 사이는 비워 둔다
    if (fbm(terrainNoise, x * 0.04 + 30, z * 0.04, 3) < 0.45) continue; // 숲은 무리 지어
    spots.push({ x, z, y: groundHeight(x, z), s: 1.1 + random() * 0.9, round: random() < 0.55, turn: random() * 6, tint: random() });
  }
  const trunkGeometry = new THREE.CylinderGeometry(0.08, 0.12, 0.7, 6).translate(0, 0.35, 0);
  const firGeometry = mergeGeometries([
    new THREE.ConeGeometry(0.6, 0.9, 7).translate(0, 0.95, 0),
    new THREE.ConeGeometry(0.45, 0.8, 7).translate(0, 1.4, 0),
    new THREE.ConeGeometry(0.28, 0.6, 7).translate(0, 1.8, 0),
  ]);
  const ballGeometry = new THREE.IcosahedronGeometry(0.62, 1).translate(0, 1.2, 0);
  const foliage = new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true });
  const rounds = spots.filter((t) => t.round);
  const firs = spots.filter((t) => !t.round);
  const trunks = new THREE.InstancedMesh(trunkGeometry, new THREE.MeshStandardMaterial({ color: 0x5a3e26, roughness: 0.9 }), spots.length);
  const balls = new THREE.InstancedMesh(ballGeometry, foliage, rounds.length);
  const cones = new THREE.InstancedMesh(firGeometry, foliage, firs.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  const c = new THREE.Color();
  const up = new THREE.Vector3(0, 1, 0);
  const set = (mesh, i, t) => mesh.setMatrixAt(i, m.compose(v.set(t.x, t.y - 0.05, t.z), q.setFromAxisAngle(up, t.turn), s.setScalar(t.s)));
  spots.forEach((t, i) => set(trunks, i, t));
  rounds.forEach((t, i) => {
    set(balls, i, t);
    balls.setColorAt(i, c.setHSL(0.24 + t.tint * 0.07, 0.45, 0.3 + t.tint * 0.1));
  });
  firs.forEach((t, i) => {
    set(cones, i, t);
    cones.setColorAt(i, c.setHSL(0.36 + t.tint * 0.04, 0.42, 0.2 + t.tint * 0.06));
  });
  const group = new THREE.Group();
  group.add(trunks, balls, cones);
  return group;
}

/** 들판 가장자리의 농가 두 채 */
function createFarm() {
  const farm = new THREE.Group();
  const house = (w, h, d, wall, roofColor) => {
    const g = new THREE.Group();
    const walls = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: wall, roughness: 0.85 }));
    walls.position.y = h / 2;
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, d * 0.72, w * 1.08, 3, 1), new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.6 }));
    roof.rotation.set(0, 0, Math.PI / 2);
    roof.scale.set(1, 1, 0.55);
    roof.position.y = h + d * 0.2;
    g.add(walls, roof);
    g.traverse((o) => (o.castShadow = o.receiveShadow = true));
    return g;
  };
  const home = house(2.2, 1.3, 1.6, 0xf4ead8, 0x9a4a32);
  const barn = house(2.8, 1.8, 2, 0xb8453a, 0x5a4a44);
  barn.position.set(3.4, 0, -1.2);
  barn.rotation.y = 0.2;
  farm.add(home, barn);
  return farm;
}

/** 아래가 납작한 뭉게구름 */
function cloudGeometry() {
  const random = seededRandom(14);
  const puffs = [];
  for (const [x, y, z, r] of [[0, 0.1, 0, 1], [1, -0.1, 0.3, 0.75], [-1, -0.15, -0.1, 0.72], [0.4, 0.55, -0.2, 0.7], [-0.5, 0.45, 0.25, 0.62], [1.7, -0.25, 0, 0.52], [-1.7, -0.3, 0.1, 0.5]]) {
    const puff = new THREE.IcosahedronGeometry(r * (0.95 + random() * 0.1), 3);
    puff.translate(x, y, z);
    puffs.push(puff);
  }
  const geometry = mergeGeometries(puffs);
  const p = geometry.attributes.position;
  const n = geometry.attributes.normal;
  for (let i = 0; i < p.count; i += 1) {
    if (p.getY(i) >= -0.42) continue;
    p.setY(i, -0.42);
    n.setXYZ(i, 0, -1, 0); // 납작한 밑면. 나머지는 공의 매끈한 법선을 그대로 써서 각진 면이 보이지 않는다
  }
  return geometry;
}

/* ---------------- 열기구 ---------------- */

/** 풍선 옆모습(반지름, 높이)을 고르게 나눈 점들 */
const envelopeProfile = () =>
  new THREE.SplineCurve(PROFILE.map(([r, y]) => new THREE.Vector2(r, y + MOUTH_Y))).getPoints(64);

/** 높이 y 에서 풍선 안쪽 반지름. 알갱이를 풍선 안에 가두고 바깥 알갱이를 풍선 밖에 둘 때 쓴다 */
function radiusTable(profile) {
  const table = new Float32Array(256);
  for (let k = 0; k < table.length; k += 1) {
    const y = MOUTH_Y + (k / (table.length - 1)) * (TOP_Y - MOUTH_Y);
    const i = Math.max(1, profile.findIndex((p) => p.y >= y));
    const a = profile[i - 1];
    const b = profile[i];
    table[k] = a.x + (b.x - a.x) * ((y - a.y) / (b.y - a.y || 1));
  }
  return (y) => (y < MOUTH_Y || y > TOP_Y ? 0 : table[Math.round(((y - MOUTH_Y) / (TOP_Y - MOUTH_Y)) * (table.length - 1))]);
}

/** 위로·아래로 향한 굵은 화살표 (꼭짓점이 +y) */
function createArrow(color) {
  const material = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.45, roughness: 0.35 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1, 14).translate(0, 0.5, 0), material);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.46, 20).translate(0, 0.23, 0), material);
  const arrow = new THREE.Group();
  arrow.add(shaft, head);
  return {
    arrow,
    setLength(length) {
      const body = Math.max(length - 0.46, 0.001);
      shaft.scale.y = body;
      head.position.y = body;
      arrow.visible = length > 0.08;
    },
  };
}

/** 동그란 구슬 알갱이 (꼭짓점마다 색·투명도·크기) */
const DOT_VERTEX = /* glsl */ `
  attribute float aAlpha;
  attribute float aSize;
  attribute vec3 color;
  uniform float pixelRatio;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vAlpha = aAlpha;
    vColor = color;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * pixelRatio * 300.0 / -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const DOT_FRAGMENT = /* glsl */ `
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    float a = smoothstep(0.5, 0.4, d) * vAlpha;
    if (a < 0.01) discard;
    // 가장자리는 짙고 왼쪽 위에 반짝임이 있어 동글동글한 구슬처럼 보인다
    vec3 col = mix(vColor * 0.7, vColor, smoothstep(0.5, 0.18, d));
    col = mix(col, vec3(1.0), smoothstep(0.3, 0.0, length(c - vec2(-0.14, -0.14))) * 0.6);
    gl_FragColor = vec4(col, a);
    #include <colorspace_fragment>
  }
`;

function createDots(count, size) {
  const pos = new Float32Array(count * 3);
  const color = new Float32Array(count * 3);
  const alpha = new Float32Array(count);
  const sizes = new Float32Array(count).fill(size);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(color, 3));
  geometry.setAttribute("aAlpha", new THREE.BufferAttribute(alpha, 1));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  const uniforms = { pixelRatio: { value: 1 } };
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({ uniforms, vertexShader: DOT_VERTEX, fragmentShader: DOT_FRAGMENT, transparent: true, depthWrite: false }));
  points.onBeforeRender = (renderer) => (uniforms.pixelRatio.value = renderer.getPixelRatio());
  points.frustumCulled = false;
  return {
    points,
    pos,
    color,
    alpha,
    flush() {
      for (const name of ["position", "color", "aAlpha"]) geometry.attributes[name].needsUpdate = true;
    },
  };
}

/** 멀리 떠 있는 다른 열기구 (자르지 않은 풍선 + 작은 바구니) */
function createFarBalloon(profile, texture) {
  const g = new THREE.Group();
  const envelope = new THREE.Mesh(new THREE.LatheGeometry(profile, 48), new THREE.MeshStandardMaterial({ map: texture, roughness: 0.75 }));
  const basket = new THREE.Mesh(new THREE.BoxGeometry(BASKET_W, BASKET_H, BASKET_W), new THREE.MeshStandardMaterial({ color: 0x9a6a3a, roughness: 0.9 }));
  basket.position.y = BASKET_H / 2;
  const ropes = new THREE.Mesh(new THREE.CylinderGeometry(0.74, BASKET_W * 0.5, MOUTH_Y - BASKET_H, 4, 1, true), new THREE.MeshBasicMaterial({ color: 0x3a3030, wireframe: true }));
  ropes.position.y = (MOUTH_Y + BASKET_H) / 2;
  ropes.rotation.y = Math.PI / 4;
  g.add(envelope, basket, ropes);
  return g;
}

export function createScene({ canvas, overlay, complete }) {
  const scene = new THREE.Scene();
  useStudioLight(scene, 0.35);
  scene.fog = new THREE.Fog(SKY_FOG, 70, 340); // 먼 산은 새벽 안개 속으로 스며든다
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 900);
  const controls = createOrbitControls(camera, canvas, { minDistance: 9, maxDistance: 70 });
  controls.maxPolarAngle = Math.PI / 2 - 0.04; // 땅 밑으로 들어가지 않게
  const framing = {
    direction: new THREE.Vector3(0.2, 0.05, 1).normalize(),
    wideTargetX: 1.6,
    narrowTargetX: 0.9,
    wideDistance: 25,
    narrowDistance: 37,
    targetY: CENTER_Y,
    narrowTargetY: CENTER_Y + 3.4, // 좁은 화면에서는 위쪽 정보판 아래 빈자리로 내린다
  };

  // 해 뜰 무렵 하늘: 위는 아직 푸르스름하고 해가 뜨는 왼쪽 지평선은 복숭아빛
  const sunDir = new THREE.Vector3(-0.82, 0.1, -0.56).normalize();
  scene.add(
    createSkyDome({ top: 0x3a62a8, horizon: 0xf4c2a0, bottom: SKY_FOG, exponent: 0.55, sunDir: sunDir.toArray(), sunColor: 0xffd9a8, sunSize: 0.012, sunGlow: 0.9, haze: 0.45 })
  );
  scene.add(new THREE.HemisphereLight(0xffe6d0, 0x3c4a36, 1.05));
  const sun = new THREE.DirectionalLight(0xffcf9a, 2.3);
  const lightDir = new THREE.Vector3(-0.72, 0.45, 0.52).normalize(); // 열기구 앞쪽을 낮게 비춰 긴 그림자가 진다
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 200 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);

  /* ---- 골짜기 ---- */
  scene.add(createTerrain(), createTrees());
  const farm = createFarm();
  farm.position.set(-17, groundHeight(-17, -14), -14);
  farm.rotation.y = 0.5;
  scene.add(farm);
  const river = new THREE.Mesh(
    new THREE.PlaneGeometry(700, 60).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xd8c4c8, roughness: 0.08, metalness: 0.1, envMapIntensity: 1.4 }) // 새벽 하늘이 비친 강물
  );
  river.position.set(0, -0.55, -36);
  scene.add(river);

  // 골짜기에 깔린 새벽 안개
  const glow = glowTexture();
  const mistRandom = seededRandom(41);
  for (let i = 0; i < 14; i += 1) {
    const x = (mistRandom() - 0.5) * 300;
    const z = -30 - mistRandom() * 160;
    const mist = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xfff0e6, transparent: true, opacity: 0.32, depthWrite: false }));
    mist.scale.set(60 + mistRandom() * 50, 9 + mistRandom() * 6, 1);
    mist.position.set(x, groundHeight(x, z) + 3, z);
    scene.add(mist);
  }

  // 구름층 (1,500m): 카메라와 열기구 사이는 비워 두어 열기구가 가려지지 않는다
  const cloudRandom = seededRandom(52);
  const cloudSpots = [];
  while (cloudSpots.length < 34) {
    const a = cloudRandom() * Math.PI * 2;
    const d = 16 + cloudRandom() * 180;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    if (z > -16 && Math.abs(x) < 40) continue;
    cloudSpots.push([x, CLOUD_M * UNITS_PER_M + 1.5 + cloudRandom() * 4, z, 3.5 + cloudRandom() * 5, cloudRandom() * 6]);
  }
  const clouds = new THREE.InstancedMesh(
    cloudGeometry(),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffd8c4, emissiveIntensity: 0.45, roughness: 1 }), // 아침 햇살에 물든 흰 구름
    cloudSpots.length
  );
  {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    cloudSpots.forEach(([x, y, z, s, turn], i) => clouds.setMatrixAt(i, m.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn), new THREE.Vector3(s * 1.4, s, s))));
  }
  scene.add(clouds);

  /* ---- 열기구 ---- */
  const balloon = new THREE.Group();
  scene.add(balloon);
  const profile = envelopeProfile();
  const radiusAt = radiusTable(profile);
  const pickTargets = [];

  // 풍선: 앞쪽 천 4조각을 잘라 내어 안쪽이 보인다. 버너가 타오르면 천이 안에서 빛난다
  const mainGores = goreTexture("balloon-gores", [0xe2393f, 0xffc22e, 0xff7f2a, 0xfff1d6], 0x23407e, GORES - 4);
  const envelopeMaterial = new THREE.MeshStandardMaterial({ map: mainGores, emissiveMap: mainGores, emissive: 0xffa060, emissiveIntensity: 0, roughness: 0.72, side: THREE.DoubleSide });
  const envelope = new THREE.Mesh(new THREE.LatheGeometry(profile, 96, CUT / 2, Math.PI * 2 - CUT), envelopeMaterial);
  envelope.castShadow = true;
  envelope.userData.body = BODIES.envelope;
  pickTargets.push(envelope);
  balloon.add(envelope);
  // 자른 가장자리: 천 단면이 깔끔하게 보이도록 테두리를 두른다
  const trimMaterial = new THREE.MeshStandardMaterial({ color: 0xfff3dc, roughness: 0.5 });
  for (const phi of [CUT / 2, Math.PI * 2 - CUT / 2]) {
    const edge = new THREE.CatmullRomCurve3(profile.map((p) => new THREE.Vector3(p.x * Math.sin(phi), p.y, p.x * Math.cos(phi))));
    balloon.add(new THREE.Mesh(new THREE.TubeGeometry(edge, 80, 0.045, 6), trimMaterial));
  }
  // 풍선 속 공기를 누르는 자리 (보이지 않는다). 아래쪽은 비워 입구를 누를 자리를 남긴다
  const airTouch = new THREE.Mesh(
    new THREE.LatheGeometry(profile.filter((p) => p.y > MOUTH_Y + 0.9).map((p) => new THREE.Vector2(p.x * 0.86, p.y)), 24),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
  );
  airTouch.visible = false;
  airTouch.userData.body = BODIES.air;
  pickTargets.push(airTouch);
  balloon.add(airTouch);

  // 입구 고리와 바구니까지 이어진 줄
  const steel = new THREE.MeshStandardMaterial({ color: 0xc8ccd4, metalness: 0.85, roughness: 0.3 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(PROFILE[0][0], 0.045, 10, 48).rotateX(Math.PI / 2), steel);
  ring.position.y = MOUTH_Y;
  const mouthTouch = new THREE.Mesh(new THREE.TorusGeometry(PROFILE[0][0], 0.42, 8, 24).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial());
  mouthTouch.visible = false;
  mouthTouch.position.y = MOUTH_Y;
  mouthTouch.userData.body = BODIES.mouth;
  pickTargets.push(mouthTouch);
  balloon.add(ring, mouthTouch);
  const rope = new THREE.MeshStandardMaterial({ color: 0x3a3236, roughness: 0.8 });
  for (let k = 0; k < 4; k += 1) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    const top = new THREE.Vector3(Math.cos(a) * PROFILE[0][0], MOUTH_Y, Math.sin(a) * PROFILE[0][0]);
    const bottom = new THREE.Vector3(Math.cos(a) * BASKET_W * 0.68, BASKET_H, Math.sin(a) * BASKET_W * 0.68);
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, top.distanceTo(bottom), 5), rope);
    line.position.copy(top).add(bottom).multiplyScalar(0.5);
    line.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(bottom).normalize());
    balloon.add(line);
  }

  // 버너: 두 개의 코일과 그 위의 불꽃 (겉은 주황, 속은 파랑)
  const burner = new THREE.Group();
  burner.position.y = BURNER_Y;
  for (const x of [-0.14, 0.14]) {
    const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.24, 18), steel);
    coil.position.x = x;
    coil.castShadow = true;
    burner.add(coil);
  }
  const frame = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.02, 6, 4).rotateX(Math.PI / 2).rotateY(Math.PI / 4), steel);
  frame.position.y = -0.1;
  burner.add(frame);
  const flameOuter = new THREE.Mesh(
    new THREE.ConeGeometry(0.2, 1, 18, 1, true).translate(0, 0.5, 0),
    new THREE.MeshBasicMaterial({ color: 0xff9a3a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  const flameInner = new THREE.Mesh(
    new THREE.ConeGeometry(0.09, 0.6, 14, 1, true).translate(0, 0.3, 0),
    new THREE.MeshBasicMaterial({ color: 0x7ab8ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  flameOuter.position.y = flameInner.position.y = 0.12;
  const flameGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffa040, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  flameGlow.position.y = 0.5;
  flameGlow.scale.setScalar(1.6);
  burner.add(flameOuter, flameInner, flameGlow);
  const burnerTouch = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 8), new THREE.MeshBasicMaterial());
  burnerTouch.visible = false;
  burnerTouch.userData.body = BODIES.burner;
  burner.add(burnerTouch);
  pickTargets.push(burnerTouch);
  balloon.add(burner);
  // 버너 불빛이 풍선 안쪽을 주황으로 물들인다
  const fireLight = new THREE.PointLight(0xff9a40, 0, 14, 1.4);
  fireLight.position.y = MOUTH_Y + 1.8;
  balloon.add(fireLight);

  // 바구니와 사람 둘
  const basket = new THREE.Mesh(
    new RoundedBoxGeometry(BASKET_W, BASKET_H, BASKET_W, 3, 0.05),
    new THREE.MeshStandardMaterial({ map: wickerTexture(), roughness: 0.9 })
  );
  basket.position.y = BASKET_H / 2;
  basket.castShadow = basket.receiveShadow = true;
  basket.userData.body = BODIES.basket;
  pickTargets.push(basket);
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry((BASKET_W / 2) * Math.SQRT2, 0.045, 8, 4).rotateX(Math.PI / 2).rotateY(Math.PI / 4),
    new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.6 })
  );
  rim.position.y = BASKET_H;
  balloon.add(basket, rim);
  const skin = new THREE.MeshStandardMaterial({ color: 0xf1c7a0, roughness: 0.7 });
  [
    [-0.17, 0.08, 0x2f6fd8, 0x2a2a30],
    [0.18, -0.1, 0xe8603a, 0x6a4a2a],
  ].forEach(([x, z, jacket, hair]) => {
    const person = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.2, 4, 10), new THREE.MeshStandardMaterial({ color: jacket, roughness: 0.7 }));
    body.position.y = BASKET_H + 0.02;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 12), skin);
    head.position.y = BASKET_H + 0.24;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: hair, roughness: 0.8 }));
    cap.position.y = head.position.y + 0.01;
    person.add(body, head, cap);
    person.position.set(x, 0, z);
    person.traverse((o) => (o.castShadow = true));
    person.children.forEach((o) => {
      o.userData.body = BODIES.basket;
      pickTargets.push(o);
    });
    balloon.add(person);
  });

  // 힘 화살표: 위로 뜨는 힘, 아래로 무게
  const liftArrow = createArrow(0x4cf0c0);
  const weightArrow = createArrow(0xff6b8b);
  liftArrow.arrow.position.set(ARROW_X, ARROW_Y + 0.12, 0);
  weightArrow.arrow.position.set(ARROW_X, ARROW_Y - 0.12, 0);
  weightArrow.arrow.rotation.z = Math.PI;
  weightArrow.setLength(WEIGHT_KG / KG_PER_UNIT);
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }));
  hub.position.set(ARROW_X, ARROW_Y, 0);
  balloon.add(liftArrow.arrow, weightArrow.arrow, hub);

  // 멀리 떠 있는 다른 열기구들
  const farBalloons = [
    [[-46, 22, -90], 1.1, goreTexture("balloon-gores-blue", [0x2f8ae0, 0xffffff, 0x4cc38a, 0xffffff], 0xff6a3d, GORES, 256), 0.3],
    [[60, 34, -120], 1.3, goreTexture("balloon-gores-violet", [0x8e4fd0, 0xffd34a], 0xffffff, GORES, 256), 1.7],
    [[-95, 12, -150], 1.4, mainGores, 3.1],
  ].map(([position, scale, texture, phase]) => {
    const far = createFarBalloon(profile, texture);
    far.scale.setScalar(scale);
    far.position.fromArray(position);
    far.userData = { y: position[1], phase };
    scene.add(far);
    return far;
  });

  /* ---- 공기 알갱이 ---- */
  const inside = createDots(IN_MAX, 0.5);
  const outside = createDots(OUT_COUNT, 0.46);
  inside.points.renderOrder = outside.points.renderOrder = 2;
  balloon.add(inside.points, outside.points);
  const random = Math.random;
  const inState = new Uint8Array(IN_MAX); // 0 없음, 1 풍선 속, 2 입구로 빠져나가는 중, 3 들어오는 중
  const inVel = new Float32Array(IN_MAX * 3);
  const inWarmth = new Float32Array(IN_MAX); // 알갱이마다 데워진 정도 (들어온 찬 공기는 천천히 데워진다)
  const inLife = new Float32Array(IN_MAX);
  const outVel = new Float32Array(OUT_COUNT * 3);
  const fit = (y) => radiusAt(y) - 0.24;
  const insideEnvelope = (x, y, z) => y > MOUTH_Y + 0.45 && y < TOP_Y - 0.35 && Math.hypot(x, z) < fit(y);
  const randomDir = (arr, i) => {
    const a = random() * Math.PI * 2;
    const b = random() * 2 - 1;
    const r = Math.sqrt(1 - b * b);
    arr[i * 3] = Math.cos(a) * r;
    arr[i * 3 + 1] = b;
    arr[i * 3 + 2] = Math.sin(a) * r;
  };
  const tmp = new THREE.Vector3();
  const spawnInside = (i) => {
    do tmp.set((random() * 2 - 1) * 3, MOUTH_Y + random() * (TOP_Y - MOUTH_Y), (random() * 2 - 1) * 3);
    while (!insideEnvelope(tmp.x, tmp.y, tmp.z));
    inside.pos.set([tmp.x, tmp.y, tmp.z], i * 3);
  };
  const outsideBalloon = (x, y, z) => radiusAt(y) + 0.25 < Math.hypot(x, z) && !(y < MOUTH_Y && Math.hypot(x, z) < 0.75);
  for (let i = 0; i < IN_MAX; i += 1) {
    randomDir(inVel, i);
    if (i < IN_BASE) {
      inState[i] = 1;
      spawnInside(i);
    }
  }
  for (let i = 0; i < OUT_COUNT; i += 1) {
    randomDir(outVel, i);
    do tmp.set((random() * 2 - 1) * OUT_R.x, (random() * 2 - 1) * OUT_R.y, (random() * 2 - 1) * OUT_R.z).add(OUT_C);
    while (!outsideBalloon(tmp.x, tmp.y, tmp.z) || ((tmp.x - OUT_C.x) / OUT_R.x) ** 2 + ((tmp.y - OUT_C.y) / OUT_R.y) ** 2 + ((tmp.z - OUT_C.z) / OUT_R.z) ** 2 > 1);
    outside.pos.set([tmp.x, tmp.y, tmp.z], i * 3);
  }

  /* ---- 화면 위 글씨 ---- */
  const labels = {
    hot: createLabel(overlay, "풍선 속 공기", "warm"),
    cold: createLabel(overlay, "바깥 공기 15°C", "air"),
    mouth: createLabel(overlay, "열린 입구", "low"),
    lift: createLabel(overlay, "뜨는 힘", "lift"),
    weight: createLabel(overlay, "무게", "weight"),
    clouds: createLabel(overlay, "☁️ 구름 1,500m", "season"),
  };
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">🎈 열기구 비행</p>
    ${GAUGE_SVG}
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const $ = (s) => hud.querySelector(s);
  const hudValue = $(".hud__value");
  const hudSub = $(".hud__sub");
  let shown = "";

  const anchor = new THREE.Vector3();
  const tint = new THREE.Color();
  let temp = 40;
  let height = 0; // 실제 높이(m)
  let climb = 0; // 올라가는 빠르기(m/s, 실제)
  let fire = 0; // 버너 불꽃 세기 0~1
  let exchange = 0;
  let time = 0;
  let followY = 0;
  let tilt = 0; // 높이 오를수록 카메라를 살짝 내려다보게 숙인 각도 (구름과 들판이 발아래 보이게)
  const spherical = new THREE.Spherical();
  const offset = new THREE.Vector3();

  /** 처음 화면을 지금 높이에 맞춰 잡는다 (카메라 초기화 버튼도 이걸 부른다) */
  function frameTo(w, h) {
    framing.targetY = CENTER_Y + followY;
    framing.narrowTargetY = CENTER_Y + 3.4 + followY;
    applyResponsiveFraming(camera, controls, w, h, framing);
    tilt = 0; // 다음 프레임에 지금 높이에 맞는 만큼 다시 숙인다
  }

  return {
    scene,
    camera,
    controls,
    pickTargets,

    resize(w, h) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      frameTo(w, h);
    },

    update(dt, state) {
      const t = state.paused ? 0 : dt * state.speed;
      time += t;

      // 버너: 막대 온도까지 데우는 동안 불꽃이 세게 타오른다. 막대를 내리면 공기가 천천히 식는다
      const goal = state.slider;
      if (state.paused) temp = goal;
      else if (goal > temp) temp = Math.min(goal, temp + HEAT_RATE * t);
      else temp = Math.max(goal, temp - COOL_RATE * t);
      const burning = !state.paused && goal > temp + 0.2;
      fire += ((burning ? 1 : 0) - fire) * Math.min(1, dt * (burning ? 10 : 3));

      // 뜨는 힘과 무게로 오르내린다. 높이 올라갈수록 공기가 묽어져 뜨는 힘이 줄어 알맞은 높이에 머문다
      const pressure = pressureAt(height);
      const lift = balloonLift(VOLUME, temp, OUTSIDE_C, pressure);
      const net = (lift - WEIGHT_KG) / WEIGHT_KG;
      const real = t * REAL_PER_SECOND;
      climb += (THREE.MathUtils.clamp(net * 40, -5, 5) - climb) * Math.min(1, t * 1.2);
      height += climb * real;
      if (height <= 0) {
        height = 0;
        climb = Math.max(climb, 0);
      }
      if (height > 10) complete("liftoff");
      if (height >= CLOUD_M) complete("clouds");

      const altY = height * UNITS_PER_M;
      balloon.position.y = altY;
      balloon.rotation.z = height > 0 ? Math.sin(time * 0.7) * 0.012 : 0; // 바람에 살짝 흔들린다
      // 카메라가 열기구를 따라 오르내린다 (아이가 돌려 놓은 방향은 그대로)
      const dy = altY - followY;
      followY = altY;
      controls.target.y += dy;
      camera.position.y += dy;
      controls.cursor.set(0, CENTER_Y + altY, 0);
      const wantTilt = 0.42 * THREE.MathUtils.smoothstep(height, 600, 2400);
      if (Math.abs(wantTilt - tilt) > 1e-4) {
        offset.copy(camera.position).sub(controls.target);
        spherical.setFromVector3(offset);
        spherical.phi = THREE.MathUtils.clamp(spherical.phi - (wantTilt - tilt), controls.minPolarAngle, controls.maxPolarAngle);
        camera.position.copy(controls.target).add(offset.setFromSpherical(spherical));
        tilt = wantTilt;
      }
      // 높이 오를수록 안개를 멀리 밀어 저 아래 들판이 흐릿하게나마 보이게 한다
      scene.fog.near = 70 + altY * 0.8;
      scene.fog.far = 340 + altY * 2.2;
      sun.target.position.set(0, altY + CENTER_Y, 0);
      sun.position.copy(sun.target.position).addScaledVector(lightDir, 60);

      // 불꽃과 풍선 안쪽 빛
      const flicker = 0.85 + 0.15 * Math.sin(time * 37) * Math.sin(time * 23 + 1);
      const flame = 0.14 + fire * 1.15 * flicker;
      flameOuter.scale.set(0.7 + fire * 0.5, flame, 0.7 + fire * 0.5);
      flameInner.scale.set(1, 0.2 + fire * 0.9 * flicker, 1);
      flameGlow.material.opacity = 0.25 + fire * 0.75;
      flameGlow.scale.setScalar(1.4 + fire * 1.4);
      fireLight.intensity = 1.5 + fire * 40 * flicker;
      envelopeMaterial.emissiveIntensity = fire * 0.22 * flicker;

      // 풍선 속 알갱이 수: 데우면 부피가 늘어(샤를 법칙) 넘친 만큼 입구로 나가고, 식으면 바깥 공기가 들어온다
      const heat = THREE.MathUtils.clamp((temp - OUTSIDE_C) / 105, 0, 1);
      const target = Math.round(IN_BASE * (pressure / SEA_LEVEL_PA) * ((OUTSIDE_C + 273.15) / (temp + 273.15)));
      let count = 0;
      for (let i = 0; i < IN_MAX; i += 1) if (inState[i] === 1 || inState[i] === 3) count += 1;
      exchange = Math.min(exchange + t * 30, 3);
      while (exchange >= 1 && count !== target) {
        exchange -= 1;
        if (count > target) {
          // 입구에 가장 가까운(아래쪽) 알갱이가 빠져나간다
          let low = -1;
          for (let i = 0; i < IN_MAX; i += 1) if (inState[i] === 1 && (low < 0 || inside.pos[i * 3 + 1] < inside.pos[low * 3 + 1])) low = i;
          if (low < 0) break;
          inState[low] = 2;
          inLife[low] = 0;
          count -= 1;
        } else {
          const free = inState.indexOf(0);
          if (free < 0) break;
          inState[free] = 3;
          inside.pos.set([(random() - 0.5) * 0.5, MOUTH_Y - 1.1, (random() - 0.5) * 0.5], free * 3);
          inWarmth[free] = 0;
          count += 1;
        }
      }

      const inSpeed = (0.8 + heat * 2.6) * t;
      const outSpeed = 0.8 * t;
      for (let i = 0; i < IN_MAX; i += 1) {
        const k = i * 3;
        const s = inState[i];
        if (s === 0) {
          inside.alpha[i] = 0;
          continue;
        }
        let x = inside.pos[k];
        let y = inside.pos[k + 1];
        let z = inside.pos[k + 2];
        if (s === 2) {
          // 입구 쪽으로 내려가 빠져나간 뒤 옆으로 흩어지며 사라진다
          inLife[i] += t;
          if (y > MOUTH_Y - 0.2) {
            x += -x * Math.min(1, t * 3);
            z += -z * Math.min(1, t * 3);
            y -= (1.4 + heat * 1.5) * t;
          } else {
            const r = Math.hypot(x, z) || 1;
            x += (x / r) * 1.4 * t;
            z += (z / r) * 1.4 * t;
            y -= 0.3 * t;
          }
          if (inLife[i] > 3) inState[i] = 0;
          inside.alpha[i] = y > MOUTH_Y - 0.2 ? 1 : Math.max(0, 1 - (MOUTH_Y - 0.2 - y) / 0.9);
        } else if (s === 3) {
          // 바깥 찬 공기가 입구로 들어와 위로 올라간다
          y += 1.4 * t;
          if (y > MOUTH_Y + 0.6) inState[i] = 1;
          inside.alpha[i] = Math.min(1, (y - (MOUTH_Y - 1.1)) / 0.6);
        } else {
          // 제멋대로 날아다니다 풍선 천에 부딪히면 튕겨 나온다
          inVel[k] += (random() - 0.5) * 2 * t;
          inVel[k + 1] += (random() - 0.5) * 2 * t;
          inVel[k + 2] += (random() - 0.5) * 2 * t;
          tmp.fromArray(inVel, k).normalize().toArray(inVel, k);
          x += inVel[k] * inSpeed;
          y += inVel[k + 1] * inSpeed;
          z += inVel[k + 2] * inSpeed;
          if (y < MOUTH_Y + 0.45) inVel[k + 1] = Math.abs(inVel[k + 1]);
          if (y > TOP_Y - 0.35) inVel[k + 1] = -Math.abs(inVel[k + 1]);
          y = THREE.MathUtils.clamp(y, MOUTH_Y + 0.45, TOP_Y - 0.35);
          const r = Math.hypot(x, z);
          const limit = Math.max(fit(y), 0.05);
          if (r > limit) {
            const ux = x / r;
            const uz = z / r;
            const vr = inVel[k] * ux + inVel[k + 2] * uz;
            if (vr > 0) {
              inVel[k] -= 2 * vr * ux;
              inVel[k + 2] -= 2 * vr * uz;
            }
            x = ux * limit;
            z = uz * limit;
          }
          inside.alpha[i] = 1;
        }
        inside.pos[k] = x;
        inside.pos[k + 1] = y;
        inside.pos[k + 2] = z;
        if (s !== 2) inWarmth[i] += (heat - inWarmth[i]) * Math.min(1, t * (s === 3 ? 0.6 : 1.5));
        warmthColor(tint, inWarmth[i]).toArray(inside.color, k);
      }
      inside.flush();

      // 바깥 공기: 올라가는 열기구 둘레로 공기가 아래로 흘러 지나간다. 높을수록 묽어져 알갱이가 줄어든다
      const thin = Math.round(OUT_COUNT * (pressure / SEA_LEVEL_PA));
      const drift = climb * real * UNITS_PER_M;
      const ground = -altY + 0.1;
      for (let i = 0; i < OUT_COUNT; i += 1) {
        const k = i * 3;
        outVel[k] += (random() - 0.5) * 2 * t;
        outVel[k + 1] += (random() - 0.5) * 2 * t;
        outVel[k + 2] += (random() - 0.5) * 2 * t;
        tmp.fromArray(outVel, k).normalize().toArray(outVel, k);
        let x = outside.pos[k] + outVel[k] * outSpeed;
        let y = outside.pos[k + 1] + outVel[k + 1] * outSpeed - drift;
        let z = outside.pos[k + 2] + outVel[k + 2] * outSpeed;
        let e = ((x - OUT_C.x) / OUT_R.x) ** 2 + ((y - OUT_C.y) / OUT_R.y) ** 2 + ((z - OUT_C.z) / OUT_R.z) ** 2;
        if (e > 1) {
          // 타원체 밖으로 나가면 반대편으로 옮겨 다시 들어온다 (흐름이 끊기지 않게)
          x = OUT_C.x - (x - OUT_C.x) * 0.96;
          y = OUT_C.y - (y - OUT_C.y) * 0.96;
          z = OUT_C.z - (z - OUT_C.z) * 0.96;
          e *= 0.92;
        }
        outside.pos[k] = x;
        outside.pos[k + 1] = y;
        outside.pos[k + 2] = z;
        // 잘라 낸 앞쪽은 비워 두어 풍선 속 알갱이가 바깥 알갱이에 가리지 않는다
        const front = z > 0 && Math.abs(x) < radiusAt(y) + 0.4;
        const visible = i < thin && y > ground && !front && outsideBalloon(x, y, z);
        outside.alpha[i] = visible ? 0.85 * (1 - e ** 3) : 0;
        COOL.toArray(outside.color, k);
      }
      outside.flush();

      // 힘 화살표
      liftArrow.setLength(Math.max(lift, 0) / KG_PER_UNIT);

      // 멀리 있는 열기구들은 천천히 오르내린다
      for (const far of farBalloons) far.position.y = far.userData.y + Math.sin(time * 0.25 + far.userData.phase) * 1.2;
      controls.update();

      /* ---- 정보판 ---- */
      const outRho = airDensity(OUTSIDE_C, pressure);
      const inRho = airDensity(temp, pressure);
      const rising = height > 0 && climb > 0.25;
      const sinking = height > 0 && climb < -0.25;
      const status =
        height <= 0
          ? lift >= WEIGHT_KG
            ? "떠오르는 중!"
            : temp < OUTSIDE_C + 1
              ? "땅에 있어요 · 버너로 공기를 데워 보세요"
              : `땅에 있어요 · 뜨는 힘이 무게의 ${Math.round((lift / WEIGHT_KG) * 100)}%`
          : `${rising ? "올라가요 ↑" : sinking ? "내려가요 ↓" : "떠 있어요"} · 높이 ${fmt(Math.round(height / 10) * 10)}m`;
      const grown = charlesVolume(1, OUTSIDE_C, temp);
      const sub =
        temp < OUTSIDE_C + 1
          ? "풍선 속과 바깥 공기의 무게가 같아요"
          : `부피 ${grown.toFixed(2)}배 · ${fmt(lift)}kg이 입구로 나갔어요`;
      const key = `${Math.round(temp)}|${status}|${sub}`;
      if (key !== shown) {
        shown = key;
        $(".bln-g-out").setAttribute("width", ((outRho / 1.3) * 104).toFixed(1));
        $(".bln-g-in").setAttribute("width", ((inRho / 1.3) * 104).toFixed(1));
        $(".bln-g-lift").setAttribute("width", ((THREE.MathUtils.clamp(lift, 0, 1000) / 1000) * 104).toFixed(1));
        $(".bln-t-out").textContent = `${outRho.toFixed(2)}kg`;
        $(".bln-t-in").textContent = `${inRho.toFixed(2)}kg`;
        $(".bln-t-lift").textContent = `${fmt(lift)}kg`;
        hudValue.textContent = status;
        hudSub.textContent = sub;
        hud.dataset.time = lift >= WEIGHT_KG ? "sunset" : "day";
      }

      /* ---- 이름표 ---- */
      const width = canvas.clientWidth;
      const h = canvas.clientHeight;
      const show = !isZoomedOut(controls, 1.5);
      const roomy = width > 560; // 좁은 화면에서는 꼭 필요한 이름표만
      labels.hot.el.textContent = heat > 0.35 ? (roomy ? "뜨거운 공기 · 알갱이가 성겨요" : "뜨거운 공기") : "풍선 속 공기";
      labels.hot.place(anchor.set(-1.2, MOUTH_Y + 5.2 + altY, 1.6), camera, width, h, show);
      labels.cold.place(anchor.set(-6, 5 + altY, 0.5), camera, width, h, show && roomy);
      labels.mouth.place(anchor.set(-2, MOUTH_Y + 0.1 + altY, 0.6), camera, width, h, show && roomy);
      labels.lift.el.textContent = `뜨는 힘 ${fmt(lift)}kg`;
      labels.lift.place(anchor.set(ARROW_X, ARROW_Y + Math.max(lift, 0) / KG_PER_UNIT + 0.55 + altY, 0), camera, width, h, show);
      labels.weight.el.textContent = `무게 ${WEIGHT_KG}kg`;
      labels.weight.place(anchor.set(ARROW_X, ARROW_Y - WEIGHT_KG / KG_PER_UNIT - 0.5 + altY, 0), camera, width, h, show);
      labels.clouds.place(anchor.set(-11, CLOUD_M * UNITS_PER_M, -16), camera, width, h, show && height < CLOUD_M && height > 300);
    },
  };
}
