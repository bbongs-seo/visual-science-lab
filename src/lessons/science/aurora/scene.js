import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { applyResponsiveFraming, createLabel, createOrbitControls, isBehindSphere, isZoomedOut } from "../../../shared/three/stage.js";
import { createSkyDome, fbm, seededRandom, tileNoise } from "../../../shared/three/look.js";
import { createEarth, createPin, createStars, createSun, latLonToVector3 } from "../../../shared/three/space.js";
import { auroraEmission, auroraOvalLatitude, GEOMAGNETIC_POLE, magneticLatitude } from "../../../shared/astro.js";

const DEG = Math.PI / 180;
const UP = new THREE.Vector3(0, 1, 0);
const SUN_AT = new THREE.Vector3(-10.5, 0, 0); // 태양은 왼쪽(-x), 밤쪽·자기권 꼬리는 오른쪽(+x)
const SEOUL = { lat: 37.57, lon: 126.98 };
const SEOUL_MAG = magneticLatitude(SEOUL.lat, SEOUL.lon);
const WIND_COUNT = 560;
const TRAIL = 0.5; // 알갱이 꼬리 길이
// 태양풍 알갱이 상태: 날아옴 → 경계에 닿아 비껴 흐름(대부분) 또는 붙잡힘 → 꼬리에서 자기력선 꼭대기로 → 자기력선을 타고 극으로
const [FREE, SLIDE, CAUGHT, TO_APEX, DOWN] = [0, 1, 2, 3, 4];
const OVAL_SEG = 240;
const WALL = [1.014, 1.085]; // 오로라 고리 커튼의 아래·위 (지구 반지름 1). 실제(100~300km = 0.016~0.047)보다 조금 높게
const EARTH_SPHERE = new THREE.Sphere(new THREE.Vector3(), 1);

/** 실제 거리(지구 반지름 배) → 화면 거리. 자기권은 지구보다 훨씬 커서 먼 곳일수록 더 줄여 그린다 */
const shrink = (r) => 1 + 0.45 * Math.pow(Math.max(r - 1, 0), 0.7);
/** 태양 쪽 자기권 경계까지 거리(지구 반지름 배): 잔잔할 때 약 10, 큰 폭풍 때 태양풍에 눌려 약 6.7 */
const standoff = (kp) => 10.5 - 0.42 * kp;
/** 자기권 경계(화면): 태양 쪽에서 잰 각 theta 에서 지구 중심까지 거리. 태양 쪽은 둥글고 밤쪽은 꼬리처럼 벌어진다 */
const magnetopause = (R0, theta) => R0 * Math.pow(2 / Math.max(1 + Math.cos(theta), 0.05), 0.55);

/** 오로라 고리의 적도 쪽 가장자리(지자기 위도, 도). psi = 0 이 밤 한가운데. 낮쪽은 극에 더 가깝다 */
const ovalLat = (psi, kp) => auroraOvalLatitude(kp) + 5 * (1 - Math.cos(psi));
/** 고리 너비(도): 폭풍이 셀수록, 밤쪽일수록 넓다 */
const ovalWidth = (psi, kp) => (3 + 0.9 * kp) * (0.55 + 0.45 * (0.5 + 0.5 * Math.cos(psi)));

/** 자기 위도 lam(라디안)·자기 경도 psi 방향의 단위 벡터. 자기 북극 = +y, psi = 0 이 태양 반대쪽(+x) */
function magDir(lam, psi, out = new THREE.Vector3()) {
  return out.set(Math.cos(lam) * Math.cos(psi), Math.sin(lam), Math.cos(lam) * Math.sin(psi));
}

/** 자기력선 위 한 점. 쌍극자(막대자석) 자기장 r = L cos²λ 를 화면 거리로 줄이고,
   태양 쪽은 태양풍에 눌려 경계 안에 들도록, 밤쪽은 꼬리처럼 길게 늘인다 */
function fieldPoint(L, lam, psi, R0, out = new THREE.Vector3()) {
  const apex = shrink(L) - 1;
  let d = shrink(L * Math.cos(lam) ** 2) - 1;
  const room = Math.min(1, (0.86 * R0 - 1) / apex);
  d *= 1 - Math.max(0, -Math.cos(psi)) * (1 - room);
  d *= 1 + Math.max(0, Math.cos(psi)) * Math.cos(lam) ** 4 * 1.1 * (apex / (R0 - 1)) ** 2;
  return magDir(lam, psi, out).multiplyScalar(1 + d);
}

/* ---------------------------------------------------------
   셰이더
   --------------------------------------------------------- */

const SIMPLE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// 자기력선: 남쪽에서 나와 북쪽으로 들어가는 방향으로 빛 방울이 흐른다
const LINE_FRAGMENT = /* glsl */ `
  uniform float time;
  uniform float span;
  uniform vec3 color;
  uniform float strength;
  varying vec2 vUv;
  void main() {
    float s = vUv.x * span;
    float pulse = pow(0.5 + 0.5 * sin((s - time * 0.8) * 2.6), 10.0);
    float ends = smoothstep(0.0, 0.04, vUv.x) * smoothstep(1.0, 0.96, vUv.x);
    gl_FragColor = vec4(color * strength * (0.5 + 1.6 * pulse) * mix(0.4, 1.0, ends), 1.0);
    #include <colorspace_fragment>
  }
`;

const SHELL_VERTEX = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vWorldPos;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorldPos = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

// 자기권 경계: 가장자리만 은은하게 빛나는 비눗방울. 태양풍이 비껴 흐르는 결이 꼬리 쪽으로 흘러간다
const SHELL_FRAGMENT = /* glsl */ `
  uniform float time;
  uniform float power;
  varying vec3 vNormalW;
  varying vec3 vWorldPos;
  varying vec2 vUv;
  void main() {
    vec3 n = normalize(vNormalW);
    vec3 v = normalize(cameraPosition - vWorldPos);
    float rim = pow(1.0 - abs(dot(n, v)), 4.0);
    float flow = 0.75 + 0.25 * sin(vUv.y * 60.0 - time * 3.0);
    float tail = 1.0 - smoothstep(0.55, 1.0, vUv.y);
    vec3 color = mix(vec3(0.25, 0.55, 1.0), vec3(0.55, 0.8, 1.0), rim);
    gl_FragColor = vec4(color * (0.012 + 0.2 * rim * flow) * tail * (0.8 + 0.5 * power), 1.0);
    #include <colorspace_fragment>
  }
`;

const OVAL_VERTEX = /* glsl */ `
  attribute float aPsi;
  attribute float aV;
  varying float vPsi;
  varying float vV;
  void main() {
    vPsi = aPsi;
    vV = aV;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// 우주에서 본 오로라 고리: 아래는 보랏빛 테두리, 가운데는 초록, 위는 빨강. 밤쪽이 더 밝고 빛줄기가 일렁인다
const OVAL_WALL_FRAGMENT = /* glsl */ `
  uniform float time;
  uniform float power;
  varying float vPsi;
  varying float vV;
  void main() {
    float night = 0.35 + 0.65 * (0.5 + 0.5 * cos(vPsi));
    float rays = 0.5 + 0.5 * sin(vPsi * 120.0 + sin(vPsi * 9.0 + time * 0.9) * 5.0);
    float sway = 0.6 + 0.4 * sin(vPsi * 14.0 - time * 1.3) * sin(vPsi * 5.0 + time * 0.5);
    float v = vV;
    float green = smoothstep(0.0, 0.08, v) * exp(-v * 2.6);
    float red = smoothstep(0.3, 0.7, v) * (1.0 - smoothstep(0.8, 1.0, v)) * (0.2 + 0.8 * power);
    float purple = 1.0 - smoothstep(0.0, 0.1, v);
    vec3 color = vec3(0.03, 1.0, 0.28) * green + vec3(1.0, 0.06, 0.2) * red * 0.6 + vec3(0.6, 0.2, 1.0) * purple * 0.3;
    gl_FragColor = vec4(color * night * (0.55 + 0.45 * rays) * sway * (0.2 + 0.9 * power), 1.0);
    #include <colorspace_fragment>
  }
`;

const OVAL_FLOOR_FRAGMENT = /* glsl */ `
  uniform float time;
  uniform float power;
  varying float vPsi;
  varying float vV;
  void main() {
    float night = 0.3 + 0.7 * (0.5 + 0.5 * cos(vPsi));
    float band = smoothstep(0.0, 0.18, vV) * (1.0 - smoothstep(0.35, 1.0, vV));
    float flicker = 0.7 + 0.3 * sin(vPsi * 23.0 + time * 1.7) * sin(vPsi * 6.0 - time * 0.6);
    gl_FragColor = vec4(vec3(0.03, 1.0, 0.3) * band * night * flicker * (0.12 + 0.6 * power), 1.0);
    #include <colorspace_fragment>
  }
`;

const WIND_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute vec3 aColor;
  uniform float pixelRatio;
  varying vec3 vColor;
  void main() {
    vColor = aColor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = min(aSize * 300.0 / -mv.z, 7.0) * pixelRatio;
    gl_Position = projectionMatrix * mv;
  }
`;

const WIND_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    if (a < 0.02) discard;
    gl_FragColor = vec4(vColor * a, 1.0);
    #include <colorspace_fragment>
  }
`;

const CURTAIN_VERTEX = /* glsl */ `
  attribute vec3 aNormal;
  attribute vec3 aTangent;
  attribute float aS;
  attribute float aU;
  attribute float aV;
  uniform float time;
  uniform float fold;
  uniform float phase;
  varying float vS;
  varying float vU;
  varying float vV;
  varying float vEdge;
  void main() {
    // 커튼 주름: 길이 방향을 따라 천천히 물결치며 앞뒤로 접힌다
    float a = aS * 0.045 + time * 0.22 + phase;
    float b = aS * 0.12 - time * 0.37 + phase * 2.0;
    float d = fold * (sin(a) + 0.45 * sin(b));
    float slope = fold * (0.045 * cos(a) + 0.45 * 0.12 * cos(b));
    vec3 world = (modelMatrix * vec4(position + aNormal * d, 1.0)).xyz;
    // 커튼을 옆에서(접힌 곳을 비스듬히) 보면 빛을 내는 층을 길게 통과해 보므로 더 밝다
    vec3 t = normalize(aTangent + aNormal * slope);
    vec3 n = normalize(cross(t, vec3(0.0, 1.0, 0.0)));
    vec3 view = normalize(world - cameraPosition);
    vEdge = clamp(0.5 / (abs(dot(n, view)) + 0.35), 0.6, 1.45);
    vS = aS;
    vU = aU;
    vV = aV;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`;

const CURTAIN_FRAGMENT = /* glsl */ `
  uniform float time;
  uniform float intensity;
  uniform float red;
  uniform float fringe;
  varying float vS;
  varying float vU;
  varying float vV;
  varying float vEdge;

  float hash(float n) { return fract(sin(n) * 43758.5453); }
  float noise(float x) {
    float i = floor(x);
    float f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(hash(i), hash(i + 1.0), f);
  }

  void main() {
    // 아래 가장자리가 살짝 오르내리고, 세로 빛줄기(광선)가 옆으로 흐른다
    float v = vV - 0.07 * noise(vS * 0.05 + time * 0.25) - 0.03 * noise(vS * 0.3 - time * 0.4);
    float x = vS + v * 6.0;
    float rays = 0.35 + 0.75 * pow(noise(x * 0.42 + time * 0.35), 2.0) + 0.55 * pow(noise(x * 1.3 - time * 0.6 + 17.0), 3.0);
    // 커튼 길이를 따라 밝은 곳과 어두운 틈이 생기고 천천히 흘러간다
    float wave = (0.55 + 0.45 * sin(vS * 0.06 - time * 0.8)) * (0.25 + 1.1 * noise(vS * 0.025 + time * 0.12 + 5.0));
    float ends = smoothstep(0.0, 0.14, vU) * smoothstep(1.0, 0.86, vU);

    // 높이 v: 0 = 100km, 0.47 = 240km, 1 = 400km
    float edge = smoothstep(-0.01, 0.02, v);
    float green = edge * exp(-max(v - 0.015, 0.0) * 6.0) * (1.0 - smoothstep(0.2, 0.55, v));
    green *= 1.0 + 1.1 * exp(-pow((v - 0.02) / 0.03, 2.0)); // 아래 가장자리가 가장 밝게 빛난다
    float high = smoothstep(0.32, 0.55, v) * (1.0 - smoothstep(0.7, 1.0, v)) * red;
    float purple = exp(-pow(v / 0.03, 2.0)) * smoothstep(-0.04, 0.0, v);
    vec3 color = vec3(0.1, 1.0, 0.38) * green + vec3(1.0, 0.1, 0.24) * high * 0.75 + vec3(0.62, 0.2, 1.0) * purple * fringe;
    gl_FragColor = vec4(color * rays * wave * ends * vEdge * intensity, 1.0);
    #include <colorspace_fragment>
  }
`;

/* ---------------------------------------------------------
   땅에서 보는 장면: 눈밭·얼어붙은 호수·산·전나무
   --------------------------------------------------------- */

// 땅 장면 1칸 = 10km. 커튼은 실제처럼 높이 100km에서 400km까지 걸린다 (멀수록 하늘 낮게 보인다)
const KM = 0.1;
const CURTAIN_BOTTOM_KM = 100;
const CURTAIN_TOP_KM = 400;
const kmToV = (km) => (km - CURTAIN_BOTTOM_KM) / (CURTAIN_TOP_KM - CURTAIN_BOTTOM_KM);
// 하늘에 걸린 오로라 커튼: 거리(칸), 하늘 방위(도, 0 = 북쪽), 나타나기 시작하는 태양 활동(Kp)
const CURTAINS = [
  { r: 62, from: -72, to: 38, appear: 0, phase: 0.3 },
  { r: 98, from: -18, to: 78, appear: 1.5, phase: 2.1 },
  { r: 40, from: -55, to: 45, appear: 3.5, phase: 4.2 },
  { r: 140, from: -88, to: -8, appear: 5, phase: 5.4 },
  { r: 25, from: -15, to: 70, appear: 6.5, phase: 1.3 },
  { r: 75, from: 25, to: 100, appear: 8, phase: 3.6 },
].map((c) => ({ ...c, bottom: CURTAIN_BOTTOM_KM * KM, height: (CURTAIN_TOP_KM - CURTAIN_BOTTOM_KM) * KM }));
const LAKE = { z: -34, rx: 38, rz: 24 };

function curtainGeometry({ r, from, to, bottom, height, phase }) {
  const N = 260;
  const base = [];
  for (let i = 0; i <= N; i += 1) {
    const u = i / N;
    const az = THREE.MathUtils.lerp(from, to, u) * DEG;
    const rho = r * (1 + 0.22 * Math.sin(u * Math.PI * 2.2 + phase) + 0.06 * Math.sin(u * Math.PI * 9 + phase * 3));
    base.push(new THREE.Vector3(rho * Math.sin(az), 0, -rho * Math.cos(az)));
  }
  const positions = [];
  const normals = [];
  const tangents = [];
  const s = [];
  const us = [];
  const vs = [];
  const index = [];
  let length = 0;
  base.forEach((p, i) => {
    const t = base[Math.min(i + 1, N)].clone().sub(base[Math.max(i - 1, 0)]).normalize();
    const n = new THREE.Vector3().crossVectors(UP, t).normalize();
    if (i > 0) length += p.distanceTo(base[i - 1]);
    for (const v of [0, 1]) {
      positions.push(p.x, bottom + v * height, p.z);
      normals.push(n.x, n.y, n.z);
      tangents.push(t.x, t.y, t.z);
      s.push(length);
      us.push(i / N);
      vs.push(v);
    }
    if (i < N) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("aNormal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("aTangent", new THREE.Float32BufferAttribute(tangents, 3));
  geometry.setAttribute("aS", new THREE.Float32BufferAttribute(s, 1));
  geometry.setAttribute("aU", new THREE.Float32BufferAttribute(us, 1));
  geometry.setAttribute("aV", new THREE.Float32BufferAttribute(vs, 1));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();
  return { geometry, at: (u, v) => base[Math.round(u * N)].clone().setY(bottom + v * height) };
}

/** 눈 덮인 땅: 부드러운 눈 언덕, 가운데 호수 자리는 얼음 아래로 살짝 꺼진다 */
function snowGround() {
  const geometry = new THREE.PlaneGeometry(700, 700, 160, 160);
  geometry.rotateX(-Math.PI / 2);
  const noise = tileNoise(83, 16);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const dunes = (fbm(noise, x / 40 + 8, z / 40 + 8, 4) - 0.5) * 3.2 + Math.max(0, Math.hypot(x, z) - 60) * 0.02;
    const lake = Math.hypot(x / LAKE.rx, (z - LAKE.z) / LAKE.rz);
    pos.setY(i, THREE.MathUtils.lerp(-0.5, Math.max(dunes, 0.15), THREE.MathUtils.smoothstep(lake, 0.96, 1.25)));
  }
  geometry.computeVertexNormals();
  const ground = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0xd8e4f4, roughness: 0.82, metalness: 0 }));
  return ground;
}

/** 먼 산줄기: 하늘 방위 from~to 에 radius 만큼 떨어진 톱니 모양 띠. 꼭대기 쪽은 눈이 쌓여 밝다 */
function ridge({ radius, from, to, seed, peak, dark, snow }) {
  const noise = tileNoise(seed, 32);
  const N = 220;
  const positions = [];
  const colors = [];
  const index = [];
  const low = new THREE.Color(dark);
  const top = new THREE.Color(snow);
  for (let i = 0; i <= N; i += 1) {
    const u = i / N;
    const az = THREE.MathUtils.lerp(from, to, u) * DEG;
    const h = peak * (0.25 + 0.95 * fbm(noise, u * 9, seed * 0.1, 5) ** 1.6) * (0.7 + 0.3 * Math.sin(u * 5 + seed));
    const x = radius * Math.sin(az);
    const z = -radius * Math.cos(az);
    positions.push(x, -3, z, x, h, z);
    colors.push(low.r, low.g, low.b, top.r, top.g, top.b);
    if (i < N) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(index);
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }));
}

/** 호숫가 전나무 숲: 세 겹 원뿔에 눈이 얹힌 나무를 여러 그루 찍어 낸다 */
function pines() {
  const tiers = [
    [1.6, 2.4, 1.7],
    [1.2, 2.0, 3.0],
    [0.8, 1.7, 4.2],
  ].map(([radius, height, y]) => new THREE.ConeGeometry(radius, height, 9).translate(0, y, 0));
  const trunk = new THREE.CylinderGeometry(0.18, 0.24, 1.2, 6).translate(0, 0.6, 0);
  const tree = mergeGeometries([...tiers, trunk].map((g) => g.toNonIndexed()));
  const shade = new THREE.Color();
  const colors = [];
  const pos = tree.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    // 가지 윗면에 쌓인 눈: 높이마다 원뿔 아래쪽은 짙은 초록, 위쪽은 눈빛
    const y = pos.getY(i);
    const snowy = y > 1.2 && (y - 0.7) % 1.3 > 0.85;
    shade.set(snowy ? 0x9fb4c8 : 0x0d2420);
    colors.push(shade.r, shade.g, shade.b);
  }
  tree.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const random = seededRandom(97);
  const spots = [];
  while (spots.length < 46) {
    const side = spots.length % 2 ? 1 : -1;
    const x = side * (16 + random() * 70);
    const z = -8 - random() * 80;
    if (Math.hypot(x / (LAKE.rx + 6), (z - LAKE.z) / (LAKE.rz + 6)) < 1) continue;
    spots.push([x, z, 0.7 + random() * 0.9]);
  }
  const mesh = new THREE.InstancedMesh(tree, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), spots.length);
  const matrix = new THREE.Matrix4();
  spots.forEach(([x, z, k], i) => {
    matrix.compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(UP, random() * 6), new THREE.Vector3(k, k * (0.9 + random() * 0.4), k));
    mesh.setMatrixAt(i, matrix);
  });
  return mesh;
}

/* ---------------------------------------------------------
   장면
   --------------------------------------------------------- */

const BODIES = {
  sun: {
    id: "sun",
    title: "☀️ 태양",
    text: "태양은 뜨거운 기체 알갱이를 우주로 쉬지 않고 내뿜어요. 표면에서 큰 폭발(플레어)이 일어나거나 거대한 기체 덩어리가 터져 나오면 태양풍이 갑자기 세져요.",
  },
  wind: {
    id: "wind",
    title: "🌬️ 태양풍",
    text: "태양에서 날아오는 전기를 띤 아주 작은 알갱이(전자·양성자)의 흐름이에요. 평소에는 초속 약 400km로 날아와 지구까지 4일쯤 걸리고, 태양 폭풍 때는 하루 이틀 만에 오기도 해요.",
  },
  field: {
    id: "field",
    title: "🧲 지구 자기장",
    text: "지구 속 외핵에서 녹은 철이 움직이며 만드는 자기장이에요. 막대자석처럼 자기력선이 남쪽에서 나와 북쪽으로 들어가요. 태양풍 대부분을 비껴 보내는 보이지 않는 보호막(자기권)이 돼요.",
  },
  oval: {
    id: "oval",
    title: "💚 오로라 고리",
    text: "자기력선을 따라 내려온 알갱이가 공기와 부딪쳐 극 둘레에 고리 모양으로 빛나요. 남극 둘레에도 똑같이 생겨요. 태양 활동이 셀수록 밝고 넓어지며 남쪽까지 내려와요.",
  },
  earth: {
    id: "earth",
    title: "🌏 지구와 대한민국",
    text: `자기장의 북극은 캐나다 북쪽에 있어요. 대한민국은 자기 위도가 약 ${Math.round(SEOUL_MAG)}°라 오로라 고리에서 멀어요. 그래서 아주 큰 폭풍 때 높은 하늘의 붉은 오로라만 북쪽 하늘 낮게 보일 수 있어요.`,
  },
  green: {
    id: "green",
    title: "🟢 초록빛 · 산소",
    text: "높이 약 100~240km의 산소가 알갱이에 부딪쳐 받은 에너지를 초록빛으로 내보내요. 오로라에서 가장 흔하고 밝은 빛깔이에요.",
  },
  red: {
    id: "red",
    title: "🔴 붉은빛 · 산소",
    text: "240km보다 높은 곳은 공기가 아주 옅어요. 그곳의 산소는 빨간빛을 내요. 큰 태양 폭풍 때 특히 진해져서, 멀리 떨어진 한국에서도 북쪽 하늘에 붉은빛만 보인 적이 있어요.",
  },
  nitrogen: {
    id: "nitrogen",
    title: "🟣 보랏빛 테두리 · 질소",
    text: "커튼 아래쪽 약 100km 높이에서는 질소가 푸른 보랏빛과 분홍빛을 내요. 알갱이의 에너지가 클수록 더 낮게 내려와 이 테두리가 잘 보여요.",
  },
};

function places(kp) {
  if (kp <= 2) return "캐나다 북부·알래스카·북유럽 북쪽에서 보여요";
  if (kp <= 4) return "아이슬란드·스칸디나비아에서도 보여요";
  if (kp <= 6) return "영국·미국 북부에서도 보여요";
  return "독일·미국 중부 하늘까지 내려와요";
}

export function createScene({ canvas, overlay, complete, signal }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 420);
  const controls = createOrbitControls(camera, canvas, { minDistance: 3, maxDistance: 26 });
  const spaceLimits = { min: controls.minPolarAngle, max: controls.maxPolarAngle };
  const framings = {
    space: {
      fov: 42,
      direction: new THREE.Vector3(0.05, 0.68, 1).normalize(),
      wideTargetX: -2.1,
      narrowTargetX: -1.2,
      wideDistance: 7.6,
      narrowDistance: 12,
      targetY: 0.3,
      narrowTargetY: 1.1, // 세로 화면: 정보판 아래로 지구가 내려오게
    },
    ground: {
      fov: 62,
      direction: new THREE.Vector3(0, -0.3, 1).normalize(),
      wideTargetX: 0,
      narrowTargetX: 0,
      wideDistance: 0.5,
      narrowDistance: 0.5,
      targetY: 2.8,
    },
  };

  /* ---- 우주: 태양 · 지구 · 자기권 ---- */
  const space = new THREE.Group();
  scene.add(space);
  space.add(createStars(61));

  const sun = createSun(2.4);
  sun.group.position.copy(SUN_AT);
  sun.mesh.userData.body = BODIES.sun;
  space.add(sun.group);

  // 지구: 지자기 북극이 화면 위(+y)로, 대한민국이 화면 앞쪽 저녁 무렵에 오도록 돌려 놓는다
  const earth = createEarth(1, new THREE.Vector3(-1, 0, 0));
  earth.mesh.userData.body = BODIES.earth;
  const align = new THREE.Quaternion().setFromUnitVectors(latLonToVector3(GEOMAGNETIC_POLE.lat, GEOMAGNETIC_POLE.lon, 1), UP);
  const seoulDir = latLonToVector3(SEOUL.lat, SEOUL.lon, 1).applyQuaternion(align);
  const turn = Math.atan2(0.5, 1) - Math.atan2(seoulDir.x, seoulDir.z);
  earth.mesh.quaternion.setFromAxisAngle(UP, turn).multiply(align);
  space.add(earth.mesh, earth.atmosphere);
  const seoul = createPin(latLonToVector3(SEOUL.lat, SEOUL.lon, 1.004), { color: 0xff4d6d, height: 0.16 });
  earth.mesh.add(seoul.pin);

  // 자기권 경계: 반지름 1 로 만들어 두고 태양 활동에 따라 크기만 바꾼다
  const shellProfile = [];
  for (let i = 0; i <= 48; i += 1) {
    const theta = (i / 48) * 128 * DEG;
    const r = magnetopause(1, theta);
    shellProfile.push(new THREE.Vector2(r * Math.sin(theta), -r * Math.cos(theta)));
  }
  const shellUniforms = { time: { value: 0 }, power: { value: 0 } };
  const shellGeometry = new THREE.LatheGeometry(shellProfile, 72).rotateZ(-Math.PI / 2);
  const shell = new THREE.Mesh(
    shellGeometry,
    new THREE.ShaderMaterial({
      uniforms: shellUniforms,
      vertexShader: SHELL_VERTEX,
      fragmentShader: SHELL_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );
  shell.renderOrder = 1;
  space.add(shell);

  // 자기력선: 태양-지구를 잇는 면(화면과 나란한 면)에 촘촘히, 비스듬한 면에 몇 가닥 더
  const fieldGroup = new THREE.Group();
  space.add(fieldGroup);
  const fieldTouch = [];
  const lineTime = { value: 0 };

  function closedLine(L, psi, R0) {
    const foot = Math.acos(Math.sqrt(1 / L));
    const points = [];
    for (let i = 0; i <= 80; i += 1) points.push(fieldPoint(L, THREE.MathUtils.lerp(-foot, foot, i / 80), psi, R0));
    return points;
  }

  /** 극지방에서 나와 꼬리 쪽으로 끝없이 뻗는 열린 자기력선 (북쪽은 꼬리 → 극, 남쪽은 극 → 꼬리 방향으로 흐른다) */
  function openLine(footLat, sign, R0, k) {
    const foot = magDir(footLat * DEG, footLat > 82 ? Math.PI : 0).setY(sign * Math.sin(footLat * DEG));
    const curve = new THREE.CubicBezierCurve3(
      foot.clone(),
      foot.clone().multiplyScalar(1 + 1.1 * R0 * 0.45),
      new THREE.Vector3(R0 * 0.9, sign * R0 * (0.9 + 0.25 * k), 0),
      new THREE.Vector3(17, sign * R0 * (0.32 + 0.22 * k), 0)
    );
    const points = curve.getPoints(60);
    return sign > 0 ? points.reverse() : points;
  }

  const lineMaterials = [];
  function addLine(points, strength, touch) {
    const curve = new THREE.CatmullRomCurve3(points);
    const span = curve.getLength();
    const material = new THREE.ShaderMaterial({
      uniforms: { time: lineTime, span: { value: span }, color: { value: new THREE.Color(0x58a8ff) }, strength: { value: strength } },
      vertexShader: SIMPLE_VERTEX,
      fragmentShader: LINE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    lineMaterials.push(material);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.round(points.length * 1.5), 0.014, 5), material);
    tube.renderOrder = 2;
    fieldGroup.add(tube);
    if (touch) {
      // 누르는 자리는 극 근처를 빼고 만든다: 극 둘레의 오로라 고리를 누를 수 있게
      const far = points.filter((point) => point.length() > 1.35);
      const hit = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(far), 40, 0.12, 5), new THREE.MeshBasicMaterial());
      hit.visible = false;
      hit.userData.body = BODIES.field;
      fieldGroup.add(hit);
      fieldTouch.push(hit);
    }
  }

  let builtR0 = 0;
  function buildField(R0) {
    builtR0 = R0;
    fieldGroup.children.forEach((child) => child.geometry.dispose());
    lineMaterials.forEach((m) => m.dispose());
    lineMaterials.length = 0;
    fieldGroup.clear();
    fieldTouch.length = 0;
    for (const L of [1.7, 2.5, 3.8, 5.8, 8.5]) {
      addLine(closedLine(L, 0, R0), 0.42, true);
      addLine(closedLine(L, Math.PI, R0), 0.42, true);
    }
    for (const psi of [0.8, -0.8, Math.PI - 0.8, Math.PI + 0.8]) {
      for (const L of [2.4, 4.2]) addLine(closedLine(L, psi, R0), 0.28, false);
    }
    [74, 79, 86].forEach((lat, k) => {
      addLine(openLine(lat, 1, R0, k), 0.4, true);
      addLine(openLine(lat, -1, R0, k), 0.4, true);
    });
  }

  // 오로라 고리: 북극·남극 둘레에 선 빛의 커튼(벽)과 땅에 번진 빛(바닥)
  const ovalUniforms = { time: { value: 0 }, power: { value: 0 } };
  const ovalMaterial = (fragmentShader) =>
    new THREE.ShaderMaterial({
      uniforms: ovalUniforms,
      vertexShader: OVAL_VERTEX,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
  const ringGeometry = (rows) => {
    const geometry = new THREE.BufferGeometry();
    const count = (OVAL_SEG + 1) * rows;
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    const psi = [];
    const v = [];
    const index = [];
    for (let i = 0; i <= OVAL_SEG; i += 1) {
      for (let j = 0; j < rows; j += 1) {
        psi.push((i / OVAL_SEG) * Math.PI * 2);
        v.push(j / (rows - 1));
        if (i < OVAL_SEG && j < rows - 1) {
          const a = i * rows + j;
          index.push(a, a + rows, a + 1, a + 1, a + rows, a + rows + 1);
        }
      }
    }
    geometry.setAttribute("aPsi", new THREE.Float32BufferAttribute(psi, 1));
    geometry.setAttribute("aV", new THREE.Float32BufferAttribute(v, 1));
    geometry.setIndex(index);
    return geometry;
  };
  const wallGeometry = ringGeometry(2);
  const floorGeometry = ringGeometry(5);
  const oval = new THREE.Group();
  const ovalHits = [];
  for (const sign of [1, -1]) {
    const hemi = new THREE.Group();
    hemi.scale.y = sign;
    const wall = new THREE.Mesh(wallGeometry, ovalMaterial(OVAL_WALL_FRAGMENT));
    const floor = new THREE.Mesh(floorGeometry, ovalMaterial(OVAL_FLOOR_FRAGMENT));
    wall.renderOrder = floor.renderOrder = 3;
    wall.frustumCulled = floor.frustumCulled = false;
    const hit = new THREE.Mesh(new THREE.TorusGeometry(1, 0.2, 6, 48), new THREE.MeshBasicMaterial());
    hit.visible = false;
    hit.rotation.x = Math.PI / 2;
    hit.userData.body = BODIES.oval;
    ovalHits.push(hit);
    hemi.add(wall, floor, hit);
    oval.add(hemi);
  }
  space.add(oval);

  const tmp = new THREE.Vector3();
  function buildOval(kp) {
    const wall = wallGeometry.attributes.position;
    const floor = floorGeometry.attributes.position;
    for (let i = 0; i <= OVAL_SEG; i += 1) {
      const psi = (i / OVAL_SEG) * Math.PI * 2;
      const lat = ovalLat(psi, kp);
      const width = ovalWidth(psi, kp);
      magDir((lat + width * 0.3) * DEG, psi, tmp);
      wall.setXYZ(i * 2, tmp.x * WALL[0], tmp.y * WALL[0], tmp.z * WALL[0]);
      wall.setXYZ(i * 2 + 1, tmp.x * WALL[1], tmp.y * WALL[1], tmp.z * WALL[1]);
      for (let j = 0; j < 5; j += 1) {
        magDir((lat + (width * j) / 4) * DEG, psi, tmp).multiplyScalar(1.009);
        floor.setXYZ(i * 5 + j, tmp.x, tmp.y, tmp.z);
      }
    }
    wall.needsUpdate = floor.needsUpdate = true;
    // 누르기 쉬운 고리: 밤쪽 가장자리 위도에 맞춘 도넛
    const ringLat = (ovalLat(0, kp) + ovalLat(Math.PI, kp)) / 2 + ovalWidth(0, kp) * 0.3;
    ovalHits.forEach((hit) => {
      const k = Math.cos(ringLat * DEG) * 1.04;
      hit.scale.set(k, k, 1); // 고리 지름만 맞추고 두께는 그대로 두꺼워 누르기 쉽게
      hit.position.y = Math.sin(ringLat * DEG) * 1.04;
      hit.position.x = Math.cos(ringLat * DEG) * 0.08; // 밤쪽으로 조금 비켜 있다
    });
  }

  // 태양풍 알갱이: 자기권 경계를 만나면 옆으로 비껴 흐르고, 일부는 꼬리에서 자기력선을 타고 극으로 쏟아진다
  const wind = {
    p: new Float32Array(WIND_COUNT * 3),
    dir: new Float32Array(WIND_COUNT * 3),
    mode: new Uint8Array(WIND_COUNT),
    t: new Float32Array(WIND_COUNT),
    L: new Float32Array(WIND_COUNT),
    psi: new Float32Array(WIND_COUNT),
    sign: new Float32Array(WIND_COUNT),
    from: new Float32Array(WIND_COUNT * 3),
  };
  const windColors = new Float32Array(WIND_COUNT * 3);
  const windSizes = new Float32Array(WIND_COUNT);
  const windGeometry = new THREE.BufferGeometry();
  windGeometry.setAttribute("position", new THREE.BufferAttribute(wind.p, 3));
  windGeometry.setAttribute("aColor", new THREE.BufferAttribute(windColors, 3));
  windGeometry.setAttribute("aSize", new THREE.BufferAttribute(windSizes, 1));
  const windUniforms = { pixelRatio: { value: 1 } };
  const windPoints = new THREE.Points(
    windGeometry,
    new THREE.ShaderMaterial({ uniforms: windUniforms, vertexShader: WIND_VERTEX, fragmentShader: WIND_FRAGMENT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  windPoints.frustumCulled = false;
  windPoints.renderOrder = 4;
  windPoints.onBeforeRender = (renderer) => (windUniforms.pixelRatio.value = renderer.getPixelRatio());
  space.add(windPoints);
  // 알갱이마다 날아온 쪽으로 짧은 꼬리를 그려 흐름이 보이게 한다 (머리는 밝고 꼬리 끝은 어둡다)
  const trailPos = new Float32Array(WIND_COUNT * 6);
  const trailCol = new Float32Array(WIND_COUNT * 6);
  const trailGeometry = new THREE.BufferGeometry();
  trailGeometry.setAttribute("position", new THREE.BufferAttribute(trailPos, 3));
  trailGeometry.setAttribute("color", new THREE.BufferAttribute(trailCol, 3));
  const trails = new THREE.LineSegments(
    trailGeometry,
    new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  trails.frustumCulled = false;
  trails.renderOrder = 4;
  space.add(trails);
  const windTouch = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 4, 16).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial());
  windTouch.position.set(-5.6, 0, 0); // 태양과 자기권 경계 사이
  windTouch.visible = false;
  windTouch.userData.body = BODIES.wind;
  space.add(windTouch);

  const WARM = new THREE.Color(1, 0.78, 0.42);
  const GLOW = new THREE.Color(0.45, 1, 0.65);
  function spawn(i, anywhere) {
    const a = Math.random() * Math.PI * 2;
    const b = Math.sqrt(Math.random()) + 0.01;
    wind.p[i * 3] = anywhere ? SUN_AT.x + 2 + Math.random() * 30 : SUN_AT.x + 1.6 + Math.random() * 0.8;
    wind.p[i * 3 + 1] = Math.cos(a) * b * 6.5;
    wind.p[i * 3 + 2] = Math.sin(a) * b * 3.2; // 카메라 쪽으로 너무 가까이 와서 커다랗게 번지지 않게 앞뒤로는 얇게
    wind.dir.set([1, 0, 0], i * 3);
    wind.mode[i] = FREE;
    windColors.set([WARM.r, WARM.g, WARM.b], i * 3);
    windSizes[i] = 0.12 + Math.random() * 0.1;
    const [x, y, z] = wind.p.subarray(i * 3, i * 3 + 3);
    trailPos.set([x, y, z, x - TRAIL, y, z], i * 6);
    trailCol.fill(0, i * 6, i * 6 + 6);
  }

  const old = new THREE.Vector3();
  function setTrail(i) {
    const x = wind.p[i * 3];
    const y = wind.p[i * 3 + 1];
    const z = wind.p[i * 3 + 2];
    const length = Math.hypot(x - old.x, y - old.y, z - old.z);
    if (length < 1e-6) return; // 멈춰 있으면 꼬리도 그대로
    const k = TRAIL / length;
    trailPos.set([x, y, z, x + (old.x - x) * k, y + (old.y - y) * k, z + (old.z - z) * k], i * 6);
    trailCol.set([windColors[i * 3] * 0.8, windColors[i * 3 + 1] * 0.8, windColors[i * 3 + 2] * 0.8, 0, 0, 0], i * 6);
  }
  for (let i = 0; i < WIND_COUNT; i += 1) spawn(i, true);

  const p = new THREE.Vector3();
  const d = new THREE.Vector3();
  const n = new THREE.Vector3();
  const apex = new THREE.Vector3();
  const side = new THREE.Vector3();
  const side2 = new THREE.Vector3();

  function stepWind(dt, kp, R0) {
    const s = kp / 9;
    const speed = 3.4 * (0.8 + 0.5 * s);
    const capture = 0.05 + 0.3 * s;
    for (let i = 0; i < WIND_COUNT; i += 1) {
      p.fromArray(wind.p, i * 3);
      old.copy(p);
      const mode = wind.mode[i];
      if (mode <= CAUGHT) {
        d.fromArray(wind.dir, i * 3);
        p.addScaledVector(d, speed * dt);
        const r = p.length();
        const theta = Math.acos(THREE.MathUtils.clamp(-p.x / r, -1, 1));
        const edge = magnetopause(R0, theta) * 1.04;
        if (theta < 2.3 && r < edge) {
          // 경계에 닿음: 바깥으로 밀어내고 경계를 따라 미끄러지게 한다
          n.copy(p).divideScalar(r);
          p.copy(n).multiplyScalar(edge);
          d.addScaledVector(n, -d.dot(n));
          if (d.lengthSq() < 1e-4) d.set(0, 1, 0).addScaledVector(n, -n.y);
          d.normalize();
          if (mode === FREE) wind.mode[i] = Math.random() < capture ? CAUGHT : SLIDE;
        } else {
          d.lerp(side.set(1, 0, 0), dt * 0.6).normalize(); // 경계를 지나면 다시 태양 반대쪽으로
        }
        d.toArray(wind.dir, i * 3);
        if (wind.mode[i] === CAUGHT && theta > 2.0) {
          // 꼬리에 다다른 붙잡힌 알갱이: 밤쪽 오로라 고리로 이어지는 자기력선을 고른다
          const psi = (Math.random() - 0.5) * 2.6;
          const lat = ovalLat(psi, kp) + Math.random() * ovalWidth(psi, kp) * 0.8;
          wind.L[i] = 1 / Math.cos(lat * DEG) ** 2;
          wind.psi[i] = psi;
          wind.sign[i] = Math.random() < 0.5 ? 1 : -1;
          wind.mode[i] = TO_APEX;
          wind.t[i] = 0;
          p.toArray(wind.from, i * 3);
        }
        if (p.x > 18 || Math.abs(p.y) > 11 || Math.abs(p.z) > 11) {
          spawn(i, false);
          continue;
        }
      } else if (mode === TO_APEX) {
        wind.t[i] += dt / 1.3;
        const k = THREE.MathUtils.smootherstep(Math.min(wind.t[i], 1), 0, 1);
        fieldPoint(wind.L[i], 0, wind.psi[i], R0, apex);
        p.fromArray(wind.from, i * 3).lerp(apex, k);
        const c = Math.min(wind.t[i], 1);
        windColors.set([WARM.r + (GLOW.r - WARM.r) * c, WARM.g + (GLOW.g - WARM.g) * c, WARM.b + (GLOW.b - WARM.b) * c], i * 3);
        if (wind.t[i] >= 1) {
          wind.mode[i] = DOWN;
          wind.t[i] = 0;
        }
      } else {
        // 자기력선을 감으며(나선) 극 쪽으로 내려간다
        wind.t[i] += dt / 1.6;
        const foot = Math.acos(Math.sqrt(1 / wind.L[i]));
        const lam = wind.sign[i] * foot * Math.min(wind.t[i], 1) ** 0.8;
        fieldPoint(wind.L[i], lam, wind.psi[i], R0, p);
        magDir(lam, wind.psi[i] + Math.PI / 2, side).setY(0).normalize();
        side2.crossVectors(side, p).normalize();
        const spin = wind.t[i] * 40;
        const radius = 0.05 * (1 - wind.t[i]);
        p.addScaledVector(side, Math.cos(spin) * radius).addScaledVector(side2, Math.sin(spin) * radius);
        if (wind.t[i] >= 1) {
          spawn(i, false);
          continue;
        }
      }
      p.toArray(wind.p, i * 3);
      setTrail(i);
    }
    trailGeometry.attributes.position.needsUpdate = true;
    trailGeometry.attributes.color.needsUpdate = true;
    windGeometry.attributes.position.needsUpdate = true;
    windGeometry.attributes.aColor.needsUpdate = true;
    windGeometry.attributes.aSize.needsUpdate = true;
  }

  /* ---- 땅: 북쪽 나라 눈밭에서 올려다본 오로라 ---- */
  const ground = new THREE.Group();
  ground.visible = false;
  scene.add(ground);
  const sky = createSkyDome({ top: 0x01030b, horizon: 0x0b1a2c, bottom: 0x03050b, exponent: 0.5 });
  const skyHorizon = new THREE.Color(0x0b1a2c);
  const skyGlow = new THREE.Color(0x0d3d34);
  ground.add(sky);
  const groundStars = createStars(67, 2600);
  groundStars.scale.setScalar(3.2); // 산 뒤로 가려지도록 산보다 멀리
  ground.add(groundStars);
  ground.add(snowGround(), pines());
  ground.add(
    ridge({ radius: 175, from: -110, to: 110, seed: 7, peak: 26, dark: 0x0b1424, snow: 0x5a6f8c }),
    ridge({ radius: 120, from: -100, to: -18, seed: 19, peak: 15, dark: 0x060b14, snow: 0x34445e }),
    ridge({ radius: 128, from: 22, to: 105, seed: 31, peak: 18, dark: 0x060b14, snow: 0x34445e })
  );
  const lake = new Reflector(new THREE.CircleGeometry(1, 72), {
    color: 0x7d8a99,
    textureWidth: 1024,
    textureHeight: 512,
    clipBias: 0.003,
  });
  lake.rotation.x = -Math.PI / 2;
  lake.position.set(0, 0, LAKE.z);
  lake.scale.set(LAKE.rx, LAKE.rz, 1);
  ground.add(lake);
  signal.addEventListener("abort", () => lake.dispose()); // 거울 렌더 타깃은 disposeScene 이 치우지 않는다

  ground.add(new THREE.HemisphereLight(0x29406a, 0x05070d, 0.7));
  const moonLight = new THREE.DirectionalLight(0x8aa2d8, 0.35);
  moonLight.position.set(60, 40, 50);
  const auroraLight = new THREE.DirectionalLight(0x5cffb0, 1);
  auroraLight.position.set(0, 40, -80);
  ground.add(moonLight, auroraLight);

  const curtains = CURTAINS.map((def) => {
    const { geometry, at } = curtainGeometry(def);
    const uniforms = {
      time: { value: 0 },
      fold: { value: def.r * 0.07 },
      phase: { value: def.phase },
      intensity: { value: 0 },
      red: { value: 0 },
      fringe: { value: 0 },
    };
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: CURTAIN_VERTEX,
        fragmentShader: CURTAIN_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      })
    );
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    ground.add(mesh);
    return { def, uniforms, at, mesh };
  });

  // 높이별 빛깔을 누르는 자리 (맨 앞 커튼). 빛깔과 기체는 높이로 정한다
  const BANDS = [95, 160, 290].map((km) => {
    const glow = auroraEmission(km);
    const body = glow.gas === "질소" ? BODIES.nitrogen : glow.color === "초록" ? BODIES.green : BODIES.red;
    return { km, glow, body, at: curtains[0].at(0.66, Math.max(kmToV(km), 0)) };
  });
  const bandAnchors = BANDS.map((b) => b.at);
  const groundTouch = BANDS.map(({ body }, i) => {
    const hit = new THREE.Mesh(new THREE.SphereGeometry(3.4, 10, 8), new THREE.MeshBasicMaterial());
    hit.position.copy(bandAnchors[i]);
    hit.visible = false;
    hit.userData.body = body;
    ground.add(hit);
    return hit;
  });

  /* ---- 이름표 · 정보판 ---- */
  const labels = {
    sun: createLabel(overlay, "태양", "day"),
    wind: createLabel(overlay, "태양풍", "warm"),
    field: createLabel(overlay, "지구 자기장", "air"),
    shield: createLabel(overlay, "보호막 (자기권)", "season"),
    oval: createLabel(overlay, "오로라 고리", "lift"),
    seoul: createLabel(overlay, "대한민국", "pin"),
    bands: BANDS.map(({ km, glow }) => createLabel(overlay, `${glow.color} · ${glow.gas} (약 ${km < 100 ? 100 : km}km)`, glow.gas === "질소" ? "ray-violet" : glow.color === "초록" ? "lift" : "ray-red")),
  };

  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place"></p>
    <div class="hud__actions">
      <button type="button" class="hud__btn" data-act="view">🏔️ 땅에서 보기</button>
    </div>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const hudPlace = hud.querySelector(".hud__place");
  const hudValue = hud.querySelector(".hud__value");
  const hudSub = hud.querySelector(".hud__sub");
  const viewButton = hud.querySelector('[data-act="view"]');

  const pickTargets = [];
  const spaceTargets = () => [sun.mesh, windTouch, ...ovalHits, earth.mesh, ...fieldTouch];
  let onGround = false;
  let shownKp = -1;
  const size = { width: 0, height: 0 };

  function describe(kp) {
    shownKp = kp;
    if (onGround) {
      hudPlace.textContent = "🏔️ 북쪽 나라 눈밭에서 보면";
      hudValue.textContent = kp <= 1 ? "희미한 초록 띠가 보여요" : kp <= 5 ? "오로라 커튼이 춤춰요" : "하늘 가득 오로라 폭풍!";
      hudSub.textContent = "높이에 따라 빛깔이 달라요. 빛깔을 눌러 보세요";
    } else {
      hudPlace.textContent = "🌍 우주에서 보면";
      hudValue.textContent = `고리 가장자리: 자기 위도 ${Math.round(auroraOvalLatitude(kp))}°`;
      hudSub.textContent = places(kp);
    }
    hud.dataset.time = kp >= 5 ? "sunset" : "day";
  }

  function setGround(on) {
    onGround = on;
    space.visible = !on;
    ground.visible = on;
    viewButton.textContent = on ? "🌍 우주에서 보기" : "🏔️ 땅에서 보기";
    pickTargets.splice(0, pickTargets.length, ...(on ? groundTouch : spaceTargets()));
    // 땅에서는 제자리에서 고개만 돌려 하늘을 둘러본다
    controls.enableZoom = controls.enablePan = !on;
    controls.minPolarAngle = on ? 1.5 : spaceLimits.min;
    controls.maxPolarAngle = on ? 2.25 : spaceLimits.max;
    controls.minAzimuthAngle = on ? -1.45 : -Infinity;
    controls.maxAzimuthAngle = on ? 1.45 : Infinity;
    controls.minDistance = on ? 0.5 : 3;
    controls.maxDistance = on ? 0.5 : 26;
    frame();
    describe(Math.round(kpShown));
    if (on) complete("ground");
  }
  viewButton.addEventListener("click", () => setGround(!onGround), { signal });

  function frame() {
    const framing = framings[onGround ? "ground" : "space"];
    camera.fov = framing.fov;
    camera.aspect = size.width / size.height || 1;
    camera.updateProjectionMatrix();
    const damping = controls.enableDamping;
    controls.enableDamping = false;
    applyResponsiveFraming(camera, controls, size.width || 1, size.height || 1, framing);
    controls.enableDamping = damping;
  }

  let kpShown = 2;
  let R0 = shrink(standoff(kpShown));
  buildField(R0);
  buildOval(kpShown);
  setGround(false);

  const anchor = new THREE.Vector3();
  const seoulTip = new THREE.Vector3();
  let time = 0;

  return {
    scene,
    camera,
    controls,
    pickTargets,

    resize(width, height) {
      size.width = width;
      size.height = height;
      frame();
    },

    update(dt, state) {
      const kp = state.slider;
      if (kp >= 9) complete("storm");
      const step = state.paused ? 0 : dt * state.speed;
      time += step;

      // 막대를 옮기면 고리와 자기권이 부드럽게 따라간다
      kpShown += (kp - kpShown) * Math.min(1, dt * 3);
      if (Math.abs(kp - kpShown) < 0.01) kpShown = kp;
      const power = 0.15 + 0.85 * (kpShown / 9);
      R0 = shrink(standoff(kpShown));
      if (Math.round(kpShown) !== shownKp) describe(Math.round(kpShown));

      if (!onGround) {
        shell.scale.setScalar(R0);
        shellUniforms.time.value = time;
        shellUniforms.power.value = power;
        if (Math.abs(R0 - builtR0) > 0.02) {
          buildField(R0);
          pickTargets.splice(0, pickTargets.length, ...spaceTargets());
        }
        lineTime.value = time;
        buildOval(kpShown);
        ovalUniforms.time.value = time;
        ovalUniforms.power.value = power;
        stepWind(step, kpShown, R0);
        earth.drift(step * 0.0015);
      } else {
        curtains.forEach(({ def, uniforms }) => {
          uniforms.time.value = time * (0.8 + 0.5 * (kpShown / 9));
          uniforms.intensity.value = THREE.MathUtils.smoothstep(kpShown, def.appear - 1.2, def.appear + 1.2) * (0.5 + 1.1 * power);
          // 붉은 오로라는 큰 폭풍 때 진해지고, 에너지가 큰 알갱이는 더 낮게 파고들어 보랏빛 테두리가 또렷해진다
          uniforms.red.value = 1.3 * (kpShown / 9) ** 2;
          uniforms.fringe.value = 0.15 + 0.6 * (kpShown / 9);
        });
        auroraLight.intensity = 0.2 + 1.6 * power;
        sky.userData.uniforms.horizon.value.copy(skyHorizon).lerp(skyGlow, power * 0.8);
      }
      controls.update();

      const { width, height } = size;
      const show = !isZoomedOut(controls, 1.4);
      const inSpace = !onGround;
      labels.sun.place(anchor.set(SUN_AT.x + 3.4, 2.1, 0), camera, width, height, inSpace && show);
      labels.wind.place(width < 560 ? anchor.set(-3.6, -1.2, 0.8) : anchor.set(-5.4, 1.7, 0.5), camera, width, height, inSpace && show);
      labels.shield.place(anchor.set(-R0 * 0.93, R0 * 0.62, 0), camera, width, height, inSpace && show && width > 520);
      labels.field.place(fieldPoint(3.8, 32 * DEG, Math.PI, R0, anchor), camera, width, height, inSpace && show);
      // 오로라 고리 이름표는 고리를 가리지 않게 북극 위쪽에 띄운다
      labels.oval.place(anchor.set(0.1, 1.42, 0), camera, width, height, inSpace && show, -8);
      seoul.tip.getWorldPosition(seoulTip);
      labels.seoul.place(seoulTip, camera, width, height, inSpace && !isBehindSphere(seoulTip, camera, EARTH_SPHERE));
      labels.bands.forEach((label, i) => label.place(bandAnchors[i], camera, width, height, onGround, i === 0 ? 18 : 0));
    },
  };
}
