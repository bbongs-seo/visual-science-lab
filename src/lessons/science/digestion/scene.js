import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { createPuffs, createSkyDome, fbm, paintTexture, seededRandom, tileNoise, useStudioLight } from "../../../shared/three/look.js";
import { stageAt, STAGES, TRIP_END } from "../../../shared/digest.js";

/* 앞에서 마주 보고 그린 몸이라 화면 왼쪽(-x)이 몸의 오른쪽(간·쓸개 쪽)이다.
   몸 전체(inner)는 PIVOT_Y 높이를 축으로 뒤집혀 물구나무를 선다 */
const PIVOT_Y = 1.4;
const WALL_Z = -1.0; // 열어 놓은 몸의 뒷벽(안쪽) 앞면
const HEAD = new THREE.Vector3(0, 7.15, -0.2);
const MOUTH = new THREE.Vector3(0, 6.7, 1.14); // 입 앞 (밥을 씹는 자리)
const THROAT = new THREE.Vector3(0, 6.4, 0.1);
const MAG_R = 1.25; // 확대경 반지름

/** 기관마다 화면에서 걸리는 시간(초, 보통 빠르기). 막대 한 칸을 이만큼 걸려 지나간다 */
const PLAY_SECONDS = { mouth: 6, esophagus: 5, stomach: 8, small: 9, large: 8, anus: 3.5 };
const END_HOLD = 2.5; // 밖으로 나간 뒤 이만큼 쉬고 새 한 입을 먹는다

const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
const curve = (points) => new THREE.CatmullRomCurve3(points, false, "centripetal");
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** [u, 반지름] 표를 부드럽게 잇는다 */
const profile = (table) => (u) => {
  for (let i = 1; i < table.length; i += 1) {
    if (u <= table[i][0]) return table[i - 1][1] + (table[i][1] - table[i - 1][1]) * smooth(table[i - 1][0], table[i][0], u);
  }
  return table.at(-1)[1];
};

/* ---------------- 소화관이 지나는 길 (몸 좌표) ---------------- */

const ESOPHAGUS = curve([THROAT, V(0, 5.95, -0.2), V(0.02, 5.0, -0.32), V(0.06, 3.8, -0.36), V(0.16, 2.95, -0.3), V(0.38, 2.45, -0.16), V(0.66, 2.22, 0)]);
const STOMACH = curve([V(0.62, 2.2, 0), V(1.05, 2.58, 0.05), V(1.65, 2.5, 0.1), V(2.05, 1.98, 0.12), V(2.1, 1.3, 0.12), V(1.8, 0.78, 0.12), V(1.25, 0.58, 0.1), V(0.76, 0.72, 0.05), V(0.38, 0.96, 0)]);

/** 작은창자: 위의 날문 → 이자 머리를 감싸는 C자(샘창자) → 배 가운데를 꼬불꼬불 → 큰창자 들머리 */
function smallIntestinePoints() {
  const points = [V(0.4, 0.96, 0), V(0.02, 0.94, 0.06), V(-0.45, 0.62, 0.1), V(-0.64, 0.06, 0.1), V(-0.42, -0.44, 0.05), V(0.1, -0.52, 0), V(0.6, -0.42, -0.12), V(1.05, -0.8, -0.32), V(1.5, -1.25, -0.1)];
  const rows = 5;
  for (let r = 0; r < rows; r += 1) {
    const y = -1.45 - r * 0.48;
    const right = r % 2 === 0; // 오른쪽(화면)에서 왼쪽으로, 다음 줄은 거꾸로
    for (let k = 0; k <= 8; k += 1) {
      const x = right ? 1.45 - k * 0.37 : -1.51 + k * 0.37;
      // 줄마다 같은 x 에서 같은 높이로 출렁여 이웃 줄끼리 부딪치지 않는다
      points.push(V(x, y + 0.15 * Math.sin(x * 2.7), 0.2 * Math.sin(x * 2.7 + r * 1.4)));
    }
  }
  points.push(V(-1.85, -3.2, 0.05), V(-2.08, -2.98, 0.1));
  return points;
}
const SMALL = curve(smallIntestinePoints());
const LARGE = curve([
  V(-2.25, -3.5, 0.1), // 막창자 (막힌 주머니)
  V(-2.32, -2.95, 0.15),
  V(-2.4, -1.8, 0.2),
  V(-2.4, -0.6, 0.25),
  V(-2.2, 0.25, 0.3),
  V(-1.4, -0.6, 0.55),
  V(-0.3, -0.95, 0.65),
  V(0.8, -0.9, 0.62),
  V(1.75, -0.45, 0.5),
  V(2.35, 0.4, 0.3),
  V(2.56, -0.5, 0.2),
  V(2.5, -1.8, 0.2),
  V(2.35, -3.0, 0.25),
  V(1.85, -3.85, 0.4),
  V(1.0, -4.08, 0.45),
  V(0.4, -4.02, 0.35),
  V(0.06, -4.4, 0.15),
  V(0, -4.98, 0), // 항문
]);
const ANUS_AT = 0.93; // 큰창자 길의 이 비율부터 곧은창자·항문 단계
const EXIT = 0.75; // 항문을 지나 몸 밖으로 이만큼 나간 뒤 사라진다

/* ---------------- 이름표와 눌렀을 때 설명 ---------------- */

const BODIES = {
  mouth: { id: "mouth", title: "👄 입", text: "이로 음식을 잘게 씹고 침과 섞어 부드럽게 만들어요. 침에는 밥 속 녹말을 엿당(단맛이 나는 당)으로 바꾸는 소화 효소가 들어 있어요. 그래서 밥을 오래 씹으면 단맛이 나요!" },
  esophagus: { id: "esophagus", title: "식도", text: "입과 위를 잇는 관이에요(어른 약 25cm). 음식이 들어오면 뒤쪽 근육부터 차례로 조이며 물결처럼 밀어 보내요. 이 꿈틀 운동 덕분에 물구나무를 서도, 무게를 느끼지 않는 우주 정거장에서도 음식이 위에 도착해요! 목에 걸릴 수 있으니 따라 하지는 마세요." },
  stomach: { id: "stomach", title: "위", text: "주머니 모양의 근육 기관이에요. 위액을 내어 음식과 섞고 2~4시간쯤 주물러 죽처럼 만들어요. 위액 속 강한 산은 음식에 묻어 온 세균도 많이 없애 줘요. 위벽은 끈끈한 점액으로 덮여 있어 자기 위액에 녹지 않아요." },
  small: { id: "small", title: "작은창자", text: "가장 긴 소화 기관이에요. 어른 몸속에서 약 3~5m 로 꼬불꼬불 접혀 있어요. 쓸개즙·이자액과 작은창자 소화액으로 음식을 아주 작게 분해하고, 안쪽 벽의 융털로 영양소 대부분을 흡수해요." },
  large: { id: "large", title: "큰창자", text: "작은창자보다 굵지만 짧은 관이에요(어른 약 1.5m). 남은 찌꺼기에서 물을 흡수해서 찌꺼기는 점점 단단한 똥이 돼요. 큰창자 안에는 우리와 함께 사는 세균이 아주 많이 살아요." },
  anus: { id: "anus", title: "항문", text: "소화관의 끝이에요. 소화·흡수되고 남은 찌꺼기(똥)가 여기로 나가요. 평소에는 고리 모양 근육이 꼭 닫고 있어요." },
  liver: { id: "helper", title: "간 (도우미 기관)", text: "음식이 지나가지 않는 도우미예요. 몸속 장기 가운데 가장 크고, 지방 소화를 돕는 쓸개즙을 만들어요. 흡수한 영양소를 저장하고, 몸에 해로운 물질을 분해하는 일도 해요." },
  gall: { id: "helper", title: "쓸개 (도우미 기관)", text: "음식이 지나가지 않는 도우미예요. 간이 만든 쓸개즙을 모아 두었다가, 음식이 작은창자에 오면 가는 관으로 짜 보내요. 쓸개즙은 지방을 작은 방울로 쪼개 소화를 도와요." },
  pancreas: { id: "helper", title: "이자 (도우미 기관)", text: "음식이 지나가지 않는 도우미예요. 녹말·단백질·지방을 모두 분해하는 이자액을 만들어 작은창자로 보내요. 실제로는 위 뒤쪽에 숨어 있어요. 핏속 당의 양을 알맞게 조절하는 일도 해요." },
  villi: { id: "villi", title: "🔍 융털", text: "작은창자 안쪽 벽의 주름에 손가락 모양 돌기(길이 약 0.5~1mm)가 빽빽이 나 있어요. 주름과 융털 덕분에 벽 넓이가 약 30m², 교실 바닥 절반쯤이나 돼요. 넓을수록 영양소를 많이 흡수해요. 융털 속 가는 혈관으로 들어간 영양소는 피를 따라 온몸으로 가요." },
  colonWall: { id: "colon-wall", title: "🔍 큰창자 안쪽 벽", text: "큰창자 벽에는 융털이 없어요. 찌꺼기에 남은 물을 흡수해요. 물이 너무 적게 흡수되면 묽은 설사, 너무 많이 흡수되면 딱딱한 변비가 되기 쉬워요." },
};

/** 기관마다 정보판에 보여 줄 말 (넓은 화면에서만 stay 줄을 보인다) */
const INFO = {
  mouth: { name: "👄 입", what: "이로 잘게 씹고 침과 섞어요", stay: "약 30초 · 꼭꼭 씹을수록 좋아요", pin: "냠냠 꼭꼭" },
  esophagus: { name: "⬇️ 식도", what: "근육이 차례로 조여 밀어 보내요", up: "거꾸로 서도 근육이 밀어 보내요!", stay: "약 10초 · 길이 약 25cm", pin: "꿀꺽!" },
  stomach: { name: "🫧 위", what: "위액과 섞여 죽처럼 돼요", stay: "약 2~4시간 머물러요", pin: "주물주물" },
  small: { name: "✨ 작은창자", what: "영양소를 흡수해요 (융털!)", stay: "약 2~6시간 · 몸속 길이 약 3~5m", pin: "영양소 쏙쏙" },
  large: { name: "💧 큰창자", what: "남은 찌꺼기에서 물을 흡수해요", stay: "약 10~30시간, 더 걸리기도 해요 · 약 1.5m", pin: "물기 쏙" },
  anus: { name: "🚪 항문", what: "남은 찌꺼기(똥)가 나가요", stay: "먹고 보통 하루~사흘 뒤", pin: "안녕~" },
};

/* ---------------- 꿈틀꿈틀 관 (셰이더로 조이고 부풀린다) ---------------- */

const GUT_VERTEX_HEAD = /* glsl */ `
  attribute vec3 aCenter;
  attribute float aAlong;
  uniform float uTime;
  uniform float uBolus;
  uniform float uBulge;
  uniform float uRing;
  uniform float uWave;
  uniform float uWaveLen;
  uniform float uWaveSpeed;
  varying float vFood;
`;
// 음식이 있는 곳은 부풀고, 그 바로 뒤는 고리처럼 조여 음식을 앞으로 민다. 조임 물결(digest.js peristalsis 와 같은 식)도 앞으로 나아간다
const GUT_VERTEX_BODY = /* glsl */ `
  float dFood = aAlong - uBolus;
  float squeeze = 1.0 + uBulge * exp(-dFood * dFood / 0.06) - uRing * exp(-pow((dFood + 0.5) / 0.2, 2.0));
  float wave = 0.5 + 0.5 * cos(6.2831853 * (aAlong - uWaveSpeed * uTime) / uWaveLen);
  squeeze -= uWave * pow(wave, 6.0);
  vFood = exp(-dFood * dFood / 0.12);
  vec3 transformed = aCenter + (position - aCenter) * squeeze;
`;

/** 굵기가 바뀌는 관. radiusAt(u) 의 u 는 관을 따라 간 비율(0~1). 양 끝은 반구처럼 둥글게 닫는다 */
function gutGeometry(path, radiusAt, { perUnit = 14, radial = 20 } = {}) {
  const length = path.getLength();
  const segments = Math.ceil(length * perUnit);
  const geometry = new THREE.TubeGeometry(path, segments, 1, radial, false);
  const pos = geometry.attributes.position;
  const nor = geometry.attributes.normal;
  const uv = geometry.attributes.uv;
  const center = new Float32Array(pos.count * 3);
  const along = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i += 1) {
    const u = uv.getX(i);
    const s = u * length;
    let r = radiusAt(u);
    const end = Math.min(s, length - s);
    if (end < r) r *= Math.sqrt(1 - (1 - end / r) ** 2);
    const cx = pos.getX(i) - nor.getX(i);
    const cy = pos.getY(i) - nor.getY(i);
    const cz = pos.getZ(i) - nor.getZ(i);
    center[i * 3] = cx;
    center[i * 3 + 1] = cy;
    center[i * 3 + 2] = cz;
    pos.setXYZ(i, cx + nor.getX(i) * r, cy + nor.getY(i) * r, cz + nor.getZ(i) * r);
    along[i] = s;
  }
  geometry.setAttribute("aCenter", new THREE.BufferAttribute(center, 3));
  geometry.setAttribute("aAlong", new THREE.BufferAttribute(along, 1));
  geometry.computeVertexNormals();
  // 관을 한 바퀴 두른 이음매(첫 점 = 끝 점)의 법선을 맞춰 줄무늬가 생기지 않게
  const n = geometry.attributes.normal;
  for (let i = 0; i <= segments; i += 1) {
    const a = i * (radial + 1);
    const b = a + radial;
    const x = n.getX(a) + n.getX(b);
    const y = n.getY(a) + n.getY(b);
    const z = n.getZ(a) + n.getZ(b);
    const k = 1 / (Math.hypot(x, y, z) || 1);
    n.setXYZ(a, x * k, y * k, z * k);
    n.setXYZ(b, x * k, y * k, z * k);
  }
  geometry.userData.length = length;
  return geometry;
}

/** 소화관 재질: 반들반들한 살갗색 관. uniforms 로 음식 자리(uBolus)와 조임 물결을 바꾼다 */
function gutMaterial(color, time, { opacity = 1, glow = 0xffd36a, map = null } = {}) {
  const uniforms = {
    uTime: time,
    uBolus: { value: -100 },
    uBulge: { value: 0 },
    uRing: { value: 0 },
    uWave: { value: 0 },
    uWaveLen: { value: 1 },
    uWaveSpeed: { value: 0.4 },
    uGlow: { value: 0 },
    uGlowColor: { value: new THREE.Color(glow) },
  };
  const see = opacity < 1;
  const material = new THREE.MeshPhysicalMaterial({
    color,
    map,
    roughness: 0.34,
    clearcoat: 0.85,
    clearcoatRoughness: 0.22,
    sheen: 0.6,
    sheenColor: 0xfff0f0,
    transparent: see,
    opacity,
    depthWrite: !see,
    side: see ? THREE.DoubleSide : THREE.FrontSide,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = GUT_VERTEX_HEAD + shader.vertexShader.replace("#include <begin_vertex>", GUT_VERTEX_BODY);
    shader.fragmentShader =
      "uniform vec3 uGlowColor;\nuniform float uGlow;\nvarying float vFood;\n" +
      shader.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  totalEmissiveRadiance += uGlowColor * vFood * uGlow;");
  };
  material.userData.uniforms = uniforms;
  return material;
}

/* ---------------- 절차적 질감 ---------------- */

/** 몸속 벽: 연분홍 바탕에 아주 옅은 얼룩 */
const wallTexture = () => {
  const noise = tileNoise(23, 16);
  return paintTexture("dig-wall", {
    size: 256,
    pixel(u, v) {
      const n = fbm(noise, u * 16, v * 16, 4); // 주기(16)의 배수라 이어 붙여도 이음매가 없다
      const k = 0.92 + 0.1 * n;
      return [246 * k, 206 * k, 216 * k];
    },
  });
};

/** 간: 잔잔한 결 */
const liverTexture = () => {
  const noise = tileNoise(61, 16);
  return paintTexture("dig-liver", {
    size: 256,
    pixel(u, v) {
      const n = fbm(noise, u * 16, v * 16, 4);
      const k = 0.88 + 0.2 * n;
      return [206 * k, 92 * k, 78 * k];
    },
  });
};

/** 위 안쪽 주름(위 주름): 관 길이 방향(u)으로 물결 줄무늬 */
const rugaeTexture = () =>
  paintTexture("dig-rugae", {
    size: 256,
    pixel(u, v) {
      const k = 0.9 + 0.1 * Math.sin((v * 9 + Math.sin(u * Math.PI * 6) * 0.35) * Math.PI * 2);
      return [255 * k, 214 * k, 222 * k];
    },
  });

/** 확대경 속 배경: 가운데가 밝은 분홍빛 */
const lumenTexture = () =>
  paintTexture("dig-lumen", {
    size: 256,
    paint(ctx, size) {
      const g = ctx.createRadialGradient(size * 0.45, size * 0.35, 0, size / 2, size / 2, size * 0.6);
      g.addColorStop(0, "#fffaf2");
      g.addColorStop(0.6, "#ffe1e4");
      g.addColorStop(1, "#f7bfcb");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    },
  });

const glowTexture = () =>
  paintTexture("dig-glow", {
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

/** 몸통 윤곽 (뒷벽). k 배로 줄이고 cy 를 중심으로 */
function torsoShape(k = 1, cy = 0.4) {
  const P = (x, y) => [x * k, cy + (y - cy) * k];
  const s = new THREE.Shape();
  const bez = (a, b, c, d, e, f) => s.bezierCurveTo(...P(a, b), ...P(c, d), ...P(e, f));
  s.moveTo(...P(-0.66, 6.3));
  s.lineTo(...P(-0.7, 5.5));
  bez(-1.25, 5.15, -2.6, 5.2, -3.15, 4.55);
  bez(-3.45, 4.1, -3.2, 1.5, -3.0, 0);
  bez(-2.85, -1.2, -3.35, -2.8, -3.2, -4.2);
  bez(-3.05, -5.25, -1.6, -5.55, 0, -5.55);
  bez(1.6, -5.55, 3.05, -5.25, 3.2, -4.2);
  bez(3.35, -2.8, 2.85, -1.2, 3.0, 0);
  bez(3.2, 1.5, 3.45, 4.1, 3.15, 4.55);
  bez(2.6, 5.2, 1.25, 5.15, 0.7, 5.5);
  s.lineTo(...P(0.66, 6.3));
  s.closePath();
  return s;
}

export function createScene({ canvas, overlay, complete, signal, resume }) {
  const scene = new THREE.Scene();
  useStudioLight(scene, 0.6);
  scene.add(createSkyDome({ top: 0xdff0ee, horizon: 0xfdf1e8, bottom: 0xece3f4, exponent: 0.7 }));
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 400);
  const controls = createOrbitControls(camera, canvas, { minDistance: 7, maxDistance: 46 });
  controls.minAzimuthAngle = -1.0; // 뒤쪽은 열어 놓은 몸의 뒷벽이라 앞쪽만 돌려 본다
  controls.maxAzimuthAngle = 1.0;
  const framing = {
    direction: new THREE.Vector3(0.1, 0.06, 1).normalize(),
    wideTargetX: 1.25,
    narrowTargetX: 1.1, // 좁은 화면에서는 몸을 왼쪽으로 옮겨 오른쪽 위 정보판이 머리를 가리지 않게
    wideDistance: 25,
    narrowDistance: 31,
    targetY: 0.9,
    narrowTargetY: PIVOT_Y,
  };

  scene.add(new THREE.HemisphereLight(0xfff6f2, 0xa894c0, 0.8));
  const key = new THREE.DirectionalLight(0xfff3e8, 2.0);
  key.position.set(-6, 9, 12);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 2, far: 40 });
  key.shadow.bias = -0.0006;
  key.shadow.radius = 4;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xc9e8ff, 1.2); // 뒤에서 비추는 빛이 관 테두리를 살린다
  rim.position.set(5, 4, -9);
  scene.add(rim);

  // body 를 돌리면 PIVOT_Y 를 축으로 물구나무를 선다. 모든 몸 부품은 inner 에 몸 좌표로 넣는다
  const body = new THREE.Group();
  body.position.y = PIVOT_Y;
  const inner = new THREE.Group();
  inner.position.y = -PIVOT_Y;
  body.add(inner);
  scene.add(body);

  const pickTargets = [];
  const pickable = (mesh, info) => {
    mesh.userData.body = info;
    pickTargets.push(mesh);
    return mesh;
  };
  const touch = (geometry, info, position) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
    mesh.visible = false; // Raycaster 는 숨긴 물체도 맞힌다: 가는 기관을 누르기 쉽게 넉넉한 자리
    if (position) mesh.position.copy(position);
    inner.add(mesh);
    return pickable(mesh, info);
  };

  /* ---- 몸: 살갗 테두리가 있는 뒷벽과 앞쪽 윤곽선, 머리 ---- */
  const skin = new THREE.MeshPhysicalMaterial({ color: 0xf8c8a6, roughness: 0.55, sheen: 0.6, sheenColor: 0xffe6d6 });
  const slab = new THREE.Mesh(new THREE.ExtrudeGeometry(torsoShape(), { depth: 0.3, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.12, bevelSegments: 4, curveSegments: 24 }), skin);
  slab.position.z = WALL_Z - 0.46;
  slab.receiveShadow = true;
  const cavity = new THREE.Mesh(new THREE.ShapeGeometry(torsoShape(0.93), 32), new THREE.MeshStandardMaterial({ map: wallTexture(), roughness: 0.8 }));
  cavity.position.z = WALL_Z;
  cavity.receiveShadow = true;
  const outline = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(torsoShape().getPoints(48)),
    new THREE.LineBasicMaterial({ color: 0xd99aa8, transparent: true, opacity: 0.55 })
  );
  outline.position.z = 1.0; // 몸 앞면이 있던 자리: 몸이 납작한 판이 아니라 두께가 있다는 느낌
  inner.add(slab, cavity, outline);

  const head = new THREE.Group();
  head.position.copy(HEAD);
  inner.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(1.2, 48, 32), skin);
  skull.castShadow = true;
  head.add(skull);
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(1.25, 48, 24, 0, Math.PI * 2, 0, 1.2),
    new THREE.MeshPhysicalMaterial({ color: 0x5b3b2f, roughness: 0.45, clearcoat: 0.5, sheen: 0.4, sheenColor: 0xa57a60 })
  );
  hair.rotation.x = -0.32; // 앞머리를 뒤로 넘겨 이마가 보이게
  head.add(hair);
  const glossy = (color) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1 });
  const eyeMaterial = glossy(0x2a1a24);
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const cheekMaterial = new THREE.MeshStandardMaterial({ color: 0xff8f9e, transparent: true, opacity: 0.55, roughness: 0.6, depthWrite: false });
  const ear = new THREE.SphereGeometry(0.24, 20, 14);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 14), eyeMaterial);
    eye.position.set(side * 0.4, 0.14, 1.1);
    eye.scale.set(1, 1.2, 0.7);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), white);
    shine.position.set(side * 0.4 + 0.04, 0.2, 1.2);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), cheekMaterial);
    const at = V(side * 0.72, -0.26, 0).setZ(Math.sqrt(1.44 - 0.72 * 0.72 - 0.26 * 0.26) + 0.01);
    cheek.position.copy(at);
    cheek.scale.set(0.2, 0.12, 0.04);
    cheek.quaternion.setFromUnitVectors(V(0, 0, 1), at.clone().normalize());
    const earMesh = new THREE.Mesh(ear, skin);
    earMesh.position.set(side * 1.18, -0.05, -0.1);
    earMesh.scale.set(0.6, 1, 0.8);
    head.add(eye, shine, cheek, earMesh);
  }
  // 입: 동그랗게 벌린 입 속(어두운 분홍), 윗니, 아래턱(아랫니·혀)이 오르내리며 씹는다
  const mouthCavity = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.MeshPhysicalMaterial({ color: 0x8a2346, roughness: 0.55, clearcoat: 0.4 }));
  mouthCavity.position.set(0, -0.45, 1.08);
  head.add(mouthCavity);
  const toothMaterial = new THREE.MeshPhysicalMaterial({ color: 0xfffdf6, roughness: 0.2, clearcoat: 1 });
  const upperTeeth = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.08, 0.08, 2, 0.03), toothMaterial);
  upperTeeth.position.set(0, -0.3, 1.2);
  const jaw = new THREE.Group();
  head.add(upperTeeth, jaw);
  const lowerTeeth = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.07, 0.08, 2, 0.03), toothMaterial);
  lowerTeeth.position.set(0, -0.6, 1.13);
  const tongue = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 14), new THREE.MeshPhysicalMaterial({ color: 0xff7f90, roughness: 0.4, clearcoat: 0.6 }));
  tongue.position.set(0, -0.56, 1.13);
  tongue.scale.set(0.26, 0.08, 0.07);
  jaw.add(lowerTeeth, tongue);
  touch(new THREE.SphereGeometry(0.5, 16, 12), BODIES.mouth, MOUTH.clone().setZ(0.95));

  /* ---- 소화관 ---- */
  const time = { value: 0 };
  const esoMaterial = gutMaterial(0xf28ea2, time);
  const esophagus = new THREE.Mesh(gutGeometry(ESOPHAGUS, () => 0.15, { radial: 16 }), esoMaterial);
  touch(new THREE.TubeGeometry(ESOPHAGUS, 40, 0.55, 8), BODIES.esophagus); // 가는 식도를 손가락으로 누르기 쉽게

  const stoMaterial = gutMaterial(0xf57f98, time, { opacity: 0.62, map: rugaeTexture() });
  const stomachRadius = profile([[0, 0.28], [0.14, 0.52], [0.32, 0.66], [0.55, 0.6], [0.76, 0.44], [0.93, 0.24], [1, 0.2]]);
  const stomach = new THREE.Mesh(gutGeometry(STOMACH, stomachRadius, { perUnit: 18, radial: 28 }), stoMaterial);
  stomach.renderOrder = 4; // 반투명: 안의 죽을 먼저 그린 뒤

  const smallMaterial = gutMaterial(0xf7a59e, time);
  const small = new THREE.Mesh(gutGeometry(SMALL, () => 0.16, { perUnit: 12, radial: 16 }), smallMaterial);
  const LARGE_LEN = LARGE.getLength();
  const largeMaterial = gutMaterial(0xf3b47e, time, { glow: 0xffb35a });
  // 큰창자는 마디마디 볼록한 주머니(팽대)가 줄지어 있다. 곧은창자 쪽은 매끈하게
  const largeRadius = (u) => {
    const s = u * LARGE_LEN;
    const pouch = 1 + 0.11 * Math.cos((s / 0.44) * Math.PI * 2) * (1 - smooth(0.82, 0.9, u));
    const cecum = 1 + 0.18 * (1 - smooth(0.02, 0.1, u));
    return 0.27 * pouch * cecum * (1 - 0.3 * smooth(0.9, 1, u));
  };
  const large = new THREE.Mesh(gutGeometry(LARGE, largeRadius, { perUnit: 16, radial: 20 }), largeMaterial);
  // 막창자 끝의 막창자꼬리 (충수)
  const appendix = new THREE.Mesh(
    new THREE.TubeGeometry(curve([V(-2.2, -3.62, 0.12), V(-2.02, -3.92, 0.2), V(-1.75, -3.98, 0.25)]), 16, 0.05, 8),
    new THREE.MeshPhysicalMaterial({ color: 0xf3b47e, roughness: 0.35, clearcoat: 0.8 })
  );
  for (const [mesh, info] of [[esophagus, null], [stomach, BODIES.stomach], [small, BODIES.small], [large, BODIES.large], [appendix, BODIES.large]]) {
    mesh.castShadow = true;
    inner.add(mesh);
    if (info) pickable(mesh, info);
  }
  touch(new THREE.SphereGeometry(0.6, 12, 10), BODIES.anus, LARGE.getPointAt(1));

  /* ---- 도우미 기관: 간·쓸개·이자 (음식은 지나가지 않는다) ---- */
  // 간: 몸의 오른쪽(화면 왼쪽)이 크고 둥글며 왼쪽으로 갈수록 얇아지는 쿠션 모양
  const liverShape = new THREE.Shape();
  liverShape.moveTo(-1.45, 0.05);
  liverShape.bezierCurveTo(-1.5, 0.75, -0.6, 0.95, 0.25, 0.78);
  liverShape.bezierCurveTo(0.9, 0.66, 1.4, 0.5, 1.55, 0.28);
  liverShape.bezierCurveTo(1.25, 0.12, 0.8, -0.02, 0.35, -0.2);
  liverShape.bezierCurveTo(-0.2, -0.45, -0.8, -0.7, -1.15, -0.62);
  liverShape.bezierCurveTo(-1.4, -0.52, -1.44, -0.3, -1.45, 0.05);
  const liverGeometry = new THREE.ExtrudeGeometry(liverShape, { depth: 0.45, bevelEnabled: true, bevelThickness: 0.32, bevelSize: 0.22, bevelSegments: 8, curveSegments: 32 });
  liverGeometry.translate(0, 0, -0.22);
  const liver = new THREE.Mesh(liverGeometry, new THREE.MeshPhysicalMaterial({ map: liverTexture(), roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.3 }));
  liver.position.set(-1.25, 2.2, 0.15);
  liver.castShadow = true;
  inner.add(pickable(liver, BODIES.liver));

  const gallProfile = [[0, -0.3], [0.1, -0.27], [0.17, -0.14], [0.17, 0.04], [0.12, 0.18], [0.06, 0.28], [0.045, 0.34]].map(([x, y]) => new THREE.Vector2(x, y));
  const gallbladder = new THREE.Mesh(new THREE.LatheGeometry(gallProfile, 28), new THREE.MeshPhysicalMaterial({ color: 0x6ec25a, roughness: 0.25, clearcoat: 1, sheen: 0.4, sheenColor: 0xd8ffc8 }));
  gallbladder.position.set(-0.75, 1.28, 0.82);
  gallbladder.rotation.set(0.35, 0, 0.55);
  gallbladder.castShadow = true;
  inner.add(pickable(gallbladder, BODIES.gall));
  touch(new THREE.SphereGeometry(0.55, 12, 10), BODIES.gall, gallbladder.position); // 작은 쓸개를 손가락으로 누르기 쉽게
  const DUCT_END = V(-0.56, 0.5, 0.16);
  const bileDuct = new THREE.Mesh(
    new THREE.TubeGeometry(curve([V(-0.6, 1.55, 0.72), V(-0.42, 1.2, 0.48), V(-0.48, 0.85, 0.28), DUCT_END]), 24, 0.04, 8),
    new THREE.MeshPhysicalMaterial({ color: 0x5cae4a, roughness: 0.3, clearcoat: 0.8 })
  );
  inner.add(bileDuct);

  const PANCREAS = curve([V(-0.3, -0.12, -0.02), V(0.3, -0.06, -0.2), V(0.9, 0.0, -0.26), V(1.45, 0.1, -0.26), V(1.8, 0.24, -0.2)]);
  const pancreas = new THREE.Mesh(
    gutGeometry(PANCREAS, (u) => (0.25 - 0.12 * u) * (1 + 0.08 * Math.sin(u * 40)), { perUnit: 20, radial: 16 }),
    new THREE.MeshPhysicalMaterial({ color: 0xf5cd78, roughness: 0.5, sheen: 0.7, sheenColor: 0xfff2c8, clearcoat: 0.3 })
  );
  pancreas.castShadow = true;
  inner.add(pickable(pancreas, BODIES.pancreas));
  touch(new THREE.TubeGeometry(PANCREAS, 24, 0.42, 8), BODIES.pancreas);

  /* ---- 밥 한 입: 밥알 덩어리 → 씹은 덩어리 → 죽 → 찌꺼기 ---- */
  const random = seededRandom(11);
  const GRAINS = 34;
  const grains = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.032, 0.07, 3, 8), new THREE.MeshPhysicalMaterial({ color: 0xfffdf4, roughness: 0.3, clearcoat: 0.7, sheen: 0.5, sheenColor: 0xffffff }), GRAINS);
  grains.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const grainHome = new Float32Array(GRAINS * 3);
  const grainTurn = [];
  for (let i = 0; i < GRAINS; i += 1) {
    // 공 표면 가까이 고르게 (피보나치 나선)
    const yy = 1 - (2 * (i + 0.5)) / GRAINS;
    const rr = Math.sqrt(1 - yy * yy);
    const a = i * 2.39996;
    grainHome.set([Math.cos(a) * rr * 0.17, yy * 0.15, Math.sin(a) * rr * 0.15], i * 3);
    grainTurn.push(new THREE.Quaternion().setFromEuler(new THREE.Euler(random() * 6, random() * 6, random() * 6)));
  }
  grains.position.copy(MOUTH);
  inner.add(grains);

  const foodMaterial = new THREE.MeshPhysicalMaterial({ color: 0xf6ead0, roughness: 0.3, clearcoat: 0.8, sheen: 0.5, sheenColor: 0xffffff });
  const food = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), foodMaterial);
  food.castShadow = true;
  inner.add(food);
  const FOOD_COLORS = { chewed: new THREE.Color(0xf6ead0), chyme: new THREE.Color(0xf4d77a), waste: new THREE.Color(0xa8713f) };

  // 위 속 죽(유미즙) 알갱이: 위 안을 빙글빙글 돌며 날문 쪽으로 조금씩 나간다
  const CHYME = 44;
  const chyme = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 12, 8), new THREE.MeshPhysicalMaterial({ roughness: 0.35, clearcoat: 0.6 }), CHYME);
  chyme.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  chyme.renderOrder = 2;
  const chymeU = new Float32Array(CHYME);
  const chymeA = new Float32Array(CHYME);
  const chymeR = new Float32Array(CHYME);
  const chymeTint = new THREE.Color();
  for (let i = 0; i < CHYME; i += 1) {
    chymeU[i] = 0.2 + random() * 0.6;
    chymeA[i] = random() * Math.PI * 2;
    chymeR[i] = 0.25 + random() * 0.45;
    chyme.setColorAt(i, chymeTint.setHSL(0.11 + random() * 0.04, 0.75, 0.68 + random() * 0.14));
  }
  inner.add(chyme);
  const stomachFrames = STOMACH.computeFrenetFrames(64, false);

  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffe27a, transparent: true, opacity: 0.85, depthTest: false, depthWrite: false }));
  halo.scale.setScalar(0.95);
  halo.renderOrder = 8;
  inner.add(halo);

  // 침·물(파랑), 위액·이자액(노랑), 쓸개즙(초록) 방울
  const blueDrops = createPuffs(90, { color: 0x8fd3ff, size: 0.55 });
  const yellowDrops = createPuffs(90, { color: 0xffe98a, size: 0.5 });
  const greenDrops = createPuffs(50, { color: 0x86d86a, size: 0.5 });
  for (const p of [blueDrops, yellowDrops, greenDrops]) {
    p.points.renderOrder = 6;
    inner.add(p.points);
  }

  /* ---- 확대경: 작은창자에서는 융털이 영양소를, 큰창자에서는 벽이 물을 흡수한다 ---- */
  const mag = new THREE.Group();
  scene.add(mag);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(MAG_R, 64), new THREE.MeshBasicMaterial({ map: lumenTexture() }));
  const frame = new THREE.Mesh(new THREE.TorusGeometry(MAG_R, 0.075, 14, 80), new THREE.MeshPhysicalMaterial({ color: 0xfff1dc, roughness: 0.2, metalness: 0.3, clearcoat: 1 }));
  mag.add(lens, frame);
  const FOLD_Y = -0.28;
  const foldEdge = Math.sqrt(MAG_R * MAG_R - FOLD_Y * FOLD_Y);
  // 주름 윗면은 출렁이고 양 끝은 확대경 테두리에 닿는다
  const foldAt = (x) => FOLD_Y + 0.14 * Math.sin(x * 4.2 + 0.6) * (1 - (x / foldEdge) ** 4);
  const foldSlope = (x) => (foldAt(x + 0.01) - foldAt(x - 0.01)) / 0.02;
  const fold = new THREE.Shape();
  fold.moveTo(-foldEdge, FOLD_Y);
  for (let k = 1; k <= 48; k += 1) {
    const x = -foldEdge + (2 * foldEdge * k) / 48;
    fold.lineTo(x, foldAt(x));
  }
  const edgeAngle = Math.atan2(FOLD_Y, foldEdge);
  fold.absarc(0, 0, MAG_R, edgeAngle, -Math.PI - edgeAngle, true);
  const foldMaterial = new THREE.MeshStandardMaterial({ color: 0xf08aa0, roughness: 0.55 });
  const foldMesh = new THREE.Mesh(new THREE.ShapeGeometry(fold, 24), foldMaterial);
  foldMesh.position.z = 0.02;
  mag.add(foldMesh);
  // 융털 속 가는 혈관이 비치는 붉은 줄
  const VILLI = 13;
  const villi = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.07, 0.26, 4, 12), new THREE.MeshPhysicalMaterial({ color: 0xff9db0, roughness: 0.4, sheen: 0.8, sheenColor: 0xffe0e6, clearcoat: 0.5 }), VILLI);
  const capillary = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.022, 0.24, 3, 8), new THREE.MeshBasicMaterial({ color: 0xe0405e }), VILLI);
  const villusBase = [];
  const villusDir = [];
  {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (let i = 0; i < VILLI; i += 1) {
      const x = -1.0 + (2.0 * i) / (VILLI - 1);
      const dir = V(-foldSlope(x), 1, 0).normalize();
      const base = V(x, foldAt(x), 0.05);
      villusBase.push(base);
      villusDir.push(dir);
      q.setFromUnitVectors(V(0, 1, 0), dir);
      villi.setMatrixAt(i, m.compose(base.clone().addScaledVector(dir, 0.18), q, V(1, 1, 1)));
      capillary.setMatrixAt(i, m.compose(base.clone().addScaledVector(dir, 0.16).setZ(0.13), q, V(1, 1, 1)));
    }
  }
  mag.add(villi, capillary);
  // 영양소 알갱이 (작은창자) / 물방울 (큰창자): 위쪽 빈 곳에서 벽으로 들어가 사라진다
  const NUTRIENTS = 26;
  const nutrients = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 12, 8), new THREE.MeshPhysicalMaterial({ roughness: 0.25, clearcoat: 1 }), NUTRIENTS);
  nutrients.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const nutrientStart = [];
  const nutrientPhase = new Float32Array(NUTRIENTS);
  const nutrientVillus = new Uint8Array(NUTRIENTS);
  const NUTRIENT_COLORS = [0xffd84a, 0x86de5c, 0xffa04a, 0xc48cff].map((c) => new THREE.Color(c));
  const WATER = new THREE.Color(0x63bfff);
  for (let i = 0; i < NUTRIENTS; i += 1) {
    nutrientVillus[i] = Math.floor(random() * VILLI);
    nutrientPhase[i] = random();
    const x = villusBase[nutrientVillus[i]].x + (random() - 0.5) * 0.5;
    nutrientStart.push(V(x, 0.25 + random() * 0.55, 0.12));
  }
  mag.add(nutrients);
  // 확대경과 지금 음식 자리를 잇는 선
  const linkGeometry = new THREE.BufferGeometry();
  linkGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3));
  const link = new THREE.Line(linkGeometry, new THREE.LineBasicMaterial({ color: 0xd2557c, transparent: true, opacity: 0.85, depthTest: false }));
  link.renderOrder = 9;
  link.frustumCulled = false;
  scene.add(link);
  lens.renderOrder = frame.renderOrder = 7;

  /* ---- 화면 위 글씨 ---- */
  const labels = {
    mouth: createLabel(overlay, "입", "shadow"),
    esophagus: createLabel(overlay, "식도", "shadow"),
    stomach: createLabel(overlay, "위", "shadow"),
    small: createLabel(overlay, "작은창자", "shadow"),
    large: createLabel(overlay, "큰창자", "shadow"),
    anus: createLabel(overlay, "항문", "shadow"),
    liver: createLabel(overlay, "간", "low"),
    gall: createLabel(overlay, "쓸개", "low"),
    pancreas: createLabel(overlay, "이자", "low"),
    follow: createLabel(overlay, "", "pin"),
    mag: createLabel(overlay, "", "air"),
  };
  // 이름표 자리 (몸 좌표). 이름 붙인 기관을 가리지 않게 가장자리 바깥쪽에 둔다
  const LABEL_AT = {
    mouth: V(1.6, 6.5, 0.6),
    esophagus: V(-0.62, 4.1, 0),
    stomach: V(2.35, 2.75, 0.3),
    small: V(0.25, -2.12, 0.6),
    large: V(-2.95, -1.5, 0.5),
    anus: V(0.75, -5.05, 0.2),
    liver: V(-1.9, 2.95, 0.4),
    gall: V(-1.75, 1.05, 1.0),
    pancreas: V(3.0, 0.75, 0.3),
  };
  // 이자는 가늘어서 이름표가 다 덮는다: 몸 밖에 두고 선으로 가리킨다
  const pancreasLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([V(1.55, 0.12, 0), LABEL_AT.pancreas]),
    new THREE.LineBasicMaterial({ color: 0x4a3a2a, transparent: true, opacity: 0.6, depthTest: false })
  );
  pancreasLine.renderOrder = 6;
  inner.add(pancreasLine);

  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">지금 음식은</p>
    <p class="hud__value dig-stage"></p>
    <p class="hud__sub dig-what"></p>
    <p class="hud__sub dig-stay"></p>
    <div class="hud__actions">
      <button type="button" class="hud__btn" data-act="flip" aria-pressed="false">🙃 물구나무</button>
    </div>`;
  overlay.append(hud);
  const $ = (s) => hud.querySelector(s);
  const flipButton = $('[data-act="flip"]');
  let shown = "";

  let trip = 0; // 막대 값: 0 입 → TRIP_END 항문 밖
  let endWait = 0;
  let restart = false;
  let upright = true; // 바로 서 있나 (버튼 상태)
  let flip = 0; // 0 바로 섬 → 1 물구나무 (돌아가는 정도)
  let swallowedUpside = false;
  const STOMACH_AT = STAGES.slice(0, 2).reduce((sum, s) => sum + s.room, 0);
  flipButton.addEventListener(
    "click",
    () => {
      upright = !upright;
      flipButton.textContent = upright ? "🙃 물구나무" : "🙂 바로 서기";
      flipButton.setAttribute("aria-pressed", String(!upright));
      // 음식이 이미 위를 지났으면 새로 한 입 먹고 식도를 지나는 모습부터 보게 한다
      if (!upright && trip >= STOMACH_AT) restart = true;
      if (!upright) resume(); // 막대를 움직여 멈춰 있었어도 음식이 내려가는 모습을 바로 보여 준다
    },
    { signal }
  );

  // 이 길에서 작은창자 끝이 큰창자 어디쯤으로 들어가는지 (큰창자 길을 따라 간 거리)
  const ileumEnd = SMALL.getPointAt(1);
  let junction = 0;
  {
    let best = Infinity;
    const p = new THREE.Vector3();
    for (let k = 0; k <= 200; k += 1) {
      LARGE.getPointAt(k / 200, p);
      const d = p.distanceToSquared(ileumEnd);
      if (d < best) {
        best = d;
        junction = (k / 200) * LARGE_LEN;
      }
    }
  }
  const largeEndTangent = LARGE.getTangentAt(1);

  const size = { width: 0, height: 0, wide: true };
  const foodAt = new THREE.Vector3();
  const world = new THREE.Vector3();
  const anchor = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  const squash = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const magHome = new THREE.Vector3();
  const gutMats = { esophagus: esoMaterial, stomach: stoMaterial, small: smallMaterial, large: largeMaterial };
  const gutList = Object.entries(gutMats);
  // 조임 세기: 식도는 음식 바로 뒤를 세게 조이고, 위는 음식이 있을 때 출렁이고, 창자는 늘 조금씩 꿈틀거린다
  Object.entries({
    esophagus: { uBulge: 0.4, uRing: 0.55 },
    stomach: { uWaveLen: 0.9, uWaveSpeed: 0.35 },
    small: { uBulge: 0.35, uRing: 0.3, uWave: 0.07, uWaveLen: 0.7, uWaveSpeed: 0.45 },
    large: { uBulge: 0.22, uRing: 0.15, uWave: 0.03, uWaveLen: 1.2, uWaveSpeed: 0.25 },
  }).forEach(([name, values]) => {
    for (const [k, v] of Object.entries(values)) gutMats[name].userData.uniforms[k].value = v;
  });
  let anim = 0; // 멈추면 같이 멈추는 장면 시계(초)
  let dropClock = 0;
  let magMode = "";

  return {
    scene,
    camera,
    controls,
    pickTargets,

    resize(width, height) {
      size.width = width;
      size.height = height;
      size.wide = width / height > 1.05;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      applyResponsiveFraming(camera, controls, width, height, framing);
    },

    update(dt, state) {
      const t = state.paused ? 0 : dt * state.speed;
      anim += t;
      time.value = anim;

      /* ---- 여행 진행: 멈추면 막대를 따르고, 움직이는 동안에는 막대가 따라온다 ---- */
      if (restart) {
        restart = false;
        trip = 0;
        endWait = 0;
        state.slider = 0;
      } else {
        trip = state.slider; // 막대를 움직인 값에서 이어 간다 (움직이는 동안에는 장면이 쓴 값 그대로)
      }
      if (!state.paused) {
        if (trip >= TRIP_END) {
          endWait += t;
          if (endWait > END_HOLD) {
            trip = 0;
            endWait = 0;
          }
        } else {
          const { stage } = stageAt(trip);
          trip = Math.min(TRIP_END, trip + (t * stage.room) / PLAY_SECONDS[stage.id]);
        }
        state.slider = trip;
      } else endWait = 0;
      const { stage, f } = stageAt(trip);
      const id = stage.id;

      // 물구나무: 멈춰 있어도 돌아간다 (실제 시간으로 약 1.2초)
      flip = clamp01(flip + (upright ? -dt : dt) / 1.2);
      body.rotation.z = Math.PI * smooth(0, 1, flip);
      const upside = flip > 0.95;
      if (!upside) swallowedUpside = false;
      else if (id === "esophagus") swallowedUpside = true;
      if (swallowedUpside && trip >= STOMACH_AT) complete("upside");

      /* ---- 입: 씹기 ---- */
      const chewing = id === "mouth" && f < 0.82;
      const chew = chewing ? 0.5 - 0.5 * Math.cos(anim * Math.PI * 2 * 1.6) : 0;
      jaw.position.y = -0.09 * chew;
      mouthCavity.scale.set(0.42, 0.22 + 0.06 * chew, 0.16);
      mouthCavity.position.y = -0.45 - 0.04 * chew;
      // 밥알: 씹을수록 뭉개져 한 덩어리가 되고, 다 씹으면 사라진다
      const ricePart = id === "mouth" ? 1 - smooth(0.45, 0.62, f) : 0;
      grains.visible = ricePart > 0;
      if (grains.visible) {
        const mash = smooth(0, 0.55, f);
        for (let i = 0; i < GRAINS; i += 1) {
          const jiggle = chew * 0.03 * Math.sin(i * 1.7 + anim * 9);
          tmp.set(grainHome[i * 3] * (1 - 0.35 * mash) + jiggle, grainHome[i * 3 + 1] * (1 - 0.45 * mash * chew - 0.2 * mash), grainHome[i * 3 + 2] * (1 - 0.3 * mash));
          squash.setScalar(ricePart * (1 - 0.3 * mash));
          grains.setMatrixAt(i, matrix.compose(tmp, grainTurn[i], squash));
        }
        grains.instanceMatrix.needsUpdate = true;
      }

      /* ---- 음식 자리와 모양 ---- */
      let foodSize = 0.17;
      let along = -100; // 지금 관에서 음식이 있는 거리
      foodMaterial.color.copy(FOOD_COLORS.chewed);
      if (id === "mouth") {
        foodAt.copy(MOUTH).lerp(THROAT, smooth(0.8, 1, f));
        foodAt.x += Math.sin(anim * 9) * 0.02 * chew;
        foodSize = 0.16 * smooth(0.4, 0.62, f);
      } else if (id === "esophagus") {
        along = f * ESOPHAGUS.getLength();
        ESOPHAGUS.getPointAt(f, foodAt);
      } else if (id === "stomach") {
        // 위 속에서 빙글빙글 돌며 날문 쪽으로
        const s = 0.18 + 0.68 * smooth(0, 1, f);
        STOMACH.getPointAt(s, foodAt);
        const k = Math.round(s * 64);
        const a = anim * 2.2;
        foodAt.addScaledVector(stomachFrames.normals[k], Math.cos(a) * 0.22).addScaledVector(stomachFrames.binormals[k], Math.sin(a) * 0.16);
        foodSize = 0.17 * (1 - smooth(0, 0.35, f)) + 0.1;
        foodMaterial.color.lerp(FOOD_COLORS.chyme, smooth(0, 0.4, f));
      } else if (id === "small") {
        along = f * SMALL.getLength();
        SMALL.getPointAt(f, foodAt);
        foodSize = 0.12;
        foodMaterial.color.copy(FOOD_COLORS.chyme);
      } else {
        // 큰창자 → 곧은창자·항문 → 몸 밖
        const from = id === "large" ? junction : ANUS_AT * LARGE_LEN;
        const to = id === "large" ? ANUS_AT * LARGE_LEN : LARGE_LEN + EXIT;
        along = from + (to - from) * f;
        if (along <= LARGE_LEN) LARGE.getPointAt(along / LARGE_LEN, foodAt);
        else LARGE.getPointAt(1, foodAt).addScaledVector(largeEndTangent, along - LARGE_LEN);
        foodSize = 0.19 * (1 - smooth(LARGE_LEN + 0.25, LARGE_LEN + EXIT, along));
        foodMaterial.color.copy(FOOD_COLORS.chyme).lerp(FOOD_COLORS.waste, id === "large" ? smooth(0, 0.7, f) : 1);
      }
      food.visible = foodSize > 0.005;
      food.position.copy(foodAt);
      food.scale.setScalar(Math.max(foodSize, 0.001));
      halo.position.copy(foodAt);
      const gone = id === "anus" ? smooth(LARGE_LEN + 0.1, LARGE_LEN + EXIT, along) : 0;
      halo.material.opacity = (0.8 + 0.15 * Math.sin(anim * 5)) * (1 - gone) * (id === "mouth" ? smooth(0.5, 0.8, f) : 1);

      // 관마다 음식 자리·조임 세기
      for (const [name, material] of gutList) {
        const u = material.userData.uniforms;
        const here = name === id || (name === "large" && id === "anus");
        u.uBolus.value = here && name !== "stomach" ? along : -100;
        u.uGlow.value = here && name !== "stomach" ? 0.9 : 0;
      }
      stoMaterial.userData.uniforms.uWave.value = id === "stomach" ? 0.12 : 0.03;

      /* ---- 위 속 죽 ---- */
      const inStomach = id === "stomach";
      chyme.visible = inStomach;
      if (inStomach) {
        const left = 1 - 0.85 * smooth(0.35, 1, f); // 날문으로 조금씩 나가 줄어든다
        for (let i = 0; i < CHYME; i += 1) {
          const shown = i / CHYME < left ? smooth(0, 0.3, f) : 0;
          const s = Math.min(0.9, chymeU[i] + 0.12 * Math.sin(anim * 0.9 + i) + 0.1 * f);
          STOMACH.getPointAt(s, tmp);
          const k = Math.round(s * 64);
          const a = chymeA[i] + anim * (0.9 + (i % 3) * 0.3);
          const r = chymeR[i] * stomachRadius(s);
          tmp.addScaledVector(stomachFrames.normals[k], Math.cos(a) * r).addScaledVector(stomachFrames.binormals[k], Math.sin(a) * r);
          chyme.setMatrixAt(i, matrix.compose(tmp, q.identity(), squash.setScalar(Math.max(shown, 0.001))));
        }
        chyme.instanceMatrix.needsUpdate = true;
      }

      /* ---- 소화액·물 방울 ---- */
      dropClock += t;
      if (dropClock > 0.12) {
        dropClock = 0;
        const spray = (puffs, origin, n, spread, seconds) =>
          puffs.burst(origin, n, () => [(Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread * 0.5], seconds);
        if (id === "mouth" && f < 0.7) {
          for (const side of [-1, 1]) spray(blueDrops, tmp.set(MOUTH.x + side * 0.45, MOUTH.y + 0.05, MOUTH.z - 0.05), 1, 0.4, 0.8);
        } else if (id === "stomach") {
          STOMACH.getPointAt(0.25 + Math.random() * 0.5, tmp);
          spray(yellowDrops, tmp, 2, 0.9, 1.0);
        } else if (id === "small" && f < 0.3) {
          spray(greenDrops, DUCT_END, 2, 0.5, 0.9);
          spray(yellowDrops, PANCREAS.getPointAt(0.05, tmp), 1, 0.5, 0.9);
        } else if (id === "large" && f > 0.08) {
          // 물이 큰창자 벽 밖(몸속)으로 빠져나간다
          blueDrops.burst(foodAt, 2, () => [(Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.6, 0.4 + Math.random() * 0.5], 0.9);
        }
      }
      blueDrops.step(dt, 0, 1.6);
      yellowDrops.step(dt, 0, 2.2);
      greenDrops.step(dt, 0, 1.2);

      body.updateMatrixWorld(true);
      inner.localToWorld(world.copy(foodAt));

      /* ---- 확대경 ---- */
      const mode = id === "small" ? "villi" : id === "large" ? "water" : "";
      const magShow = id === "small" ? smooth(0.04, 0.14, f) * (1 - smooth(0.92, 1, f)) : id === "large" ? smooth(0.06, 0.16, f) * (1 - smooth(0.9, 1, f)) : 0;
      if (id === "small" && f >= 0.14) complete("absorb");
      mag.visible = magShow > 0.01;
      if (mode && mode !== magMode) {
        magMode = mode;
        const villiMode = mode === "villi";
        villi.visible = capillary.visible = villiMode;
        foldMaterial.color.set(villiMode ? 0xf08aa0 : 0xe9a07c);
        lens.userData.body = villiMode ? BODIES.villi : BODIES.colonWall;
        labels.mag.el.textContent = villiMode ? "🔍 작은창자 속 융털" : "🔍 큰창자 벽: 물 흡수";
        for (let i = 0; i < NUTRIENTS; i += 1) nutrients.setColorAt(i, villiMode ? NUTRIENT_COLORS[i % NUTRIENT_COLORS.length] : WATER);
        nutrients.instanceColor.needsUpdate = true;
      }
      const lensTouchable = magShow > 0.5;
      const at = pickTargets.indexOf(lens);
      if (lensTouchable && at < 0) pickTargets.push(lens);
      else if (!lensTouchable && at >= 0) pickTargets.splice(at, 1); // 숨은 확대경이 손가락을 가로채지 않게
      if (mag.visible) {
        // 넓은 화면은 몸 오른쪽 아래, 좁은 화면은 정보판 아래 몸 오른쪽 빈자리
        if (size.wide) magHome.set(5.5, PIVOT_Y - 2.0, 0.9);
        else magHome.set(4.65, PIVOT_Y - 0.9, 0.9);
        mag.position.copy(magHome);
        mag.quaternion.copy(camera.quaternion); // 늘 정면으로 보이게
        mag.scale.setScalar(magShow * 1.25);
        const villiMode = magMode === "villi";
        for (let i = 0; i < NUTRIENTS; i += 1) {
          const c = (anim / 2.4 + nutrientPhase[i]) % 1;
          const v = nutrientVillus[i];
          const base = villusBase[v];
          const dir = villusDir[v];
          // 위쪽에서 벽(융털 끝)으로 다가간 뒤 벽 속으로 들어가며 작아진다
          if (villiMode) tmp.set(base.x + dir.x * 0.36, base.y + dir.y * 0.36, 0.14);
          else tmp.set(base.x, base.y + 0.02, 0.14);
          let k = 1;
          if (c < 0.7) anchor.copy(nutrientStart[i]).lerp(tmp, smooth(0, 0.7, c));
          else {
            anchor.copy(tmp).addScaledVector(dir, -0.3 * smooth(0.7, 1, c));
            k = 1 - smooth(0.75, 1, c);
          }
          nutrients.setMatrixAt(i, matrix.compose(anchor, q.identity(), squash.setScalar(Math.max(k, 0.001))));
        }
        nutrients.instanceMatrix.needsUpdate = true;
        // 확대경 테두리에서 음식 자리로 선을 잇는다
        tmp.copy(world).sub(magHome).normalize().multiplyScalar(MAG_R * mag.scale.x).add(magHome);
        const ends = linkGeometry.attributes.position;
        ends.setXYZ(0, tmp.x, tmp.y, tmp.z);
        ends.setXYZ(1, world.x, world.y, world.z);
        ends.needsUpdate = true;
      }
      link.visible = mag.visible;
      controls.update();

      /* ---- 정보판 ---- */
      const roomy = size.width > 560; // 좁은 화면에서는 정보판 글을 줄여 장면을 덜 가린다
      const info = INFO[id];
      const what = id === "esophagus" && upside ? info.up : info.what;
      const keyText = `${id}|${what}|${roomy}`;
      if (keyText !== shown) {
        shown = keyText;
        $(".dig-stage").textContent = id === "esophagus" && upside ? "⬆️ 식도" : info.name;
        $(".dig-what").textContent = what;
        const stay = $(".dig-stay");
        stay.textContent = info.stay;
        stay.hidden = !roomy;
      }

      /* ---- 이름표 ---- */
      const { width, height } = size;
      const show = !isZoomedOut(controls, 1.45);
      const place = (name, visible = true, dy = 0) => labels[name].place(inner.localToWorld(anchor.copy(LABEL_AT[name])), camera, width, height, show && visible, dy);
      place("mouth", roomy);
      place("esophagus", !(upside && id === "esophagus")); // 거꾸로 서면 「꿀꺽!」과 겹친다
      place("stomach");
      place("small");
      place("large");
      place("anus", roomy || id === "anus");
      place("liver");
      place("gall", roomy);
      place("pancreas", roomy);
      pancreasLine.visible = show && roomy;
      if (labels.follow.el.textContent !== info.pin) labels.follow.el.textContent = info.pin;
      labels.follow.place(world, camera, width, height, (id === "mouth" || halo.material.opacity > 0.3) && gone < 0.5, -26);
      labels.mag.place(tmp.copy(magHome).addScaledVector(camera.up, (size.wide ? 1 : -1) * (MAG_R + 0.3) * mag.scale.x), camera, width, height, mag.visible && magShow > 0.6);
    },
  };
}
