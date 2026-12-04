import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { createSkyDome, fbm, paintTexture, seededRandom, tileNoise, useStudioLight } from "../../../shared/three/look.js";
import { createStars } from "../../../shared/three/space.js";
import { hotMetalName, kelvinRgb, kelvinSlider, lightName, NAMED_STARS, peakNm, planckShape, sliderKelvin, starColorName } from "../../../shared/cosmos.js";

const STAR_R = 1.05;
const NM_MIN = 60; // 무지개 띠 왼쪽 끝 파장(nm). 4만K 별의 가장 센 빛(약 72nm)까지 들어오게
const NM_MAX = 1100; // 오른쪽 끝. 3천K 별의 가장 센 빛(약 970nm)까지
const COLUMNS = 180;
const CURVE_H = 1.05;
const ROD_L = 1.9;
const ROD_R = 0.045;
// 막대 위치(0~1) → 쇠막대 끝 온도(°C). 별과 쇠가 같은 색 이름일 때 같은 자리에 오도록 고른 마디
const ROD_KNOTS = [
  [0, 720],
  [kelvinSlider(3700), 900],
  [kelvinSlider(5200), 1050],
  [kelvinSlider(6000), 1250],
  [kelvinSlider(10000), 1400],
  [1, 1450],
];
const FLAME_X = -0.45; // 실험대 안에서 버너 불꽃 자리
const ROD_X = -0.25; // 쇠막대 가운데 자리. 손잡이는 오른쪽 끝

// 넓은 화면: [이름난 별 사다리(위가 뜨겁다)] [별 + 무지개 띠] [쇠막대 실험대]
// 세로 화면: 이름난 별 줄(오른쪽이 뜨겁다) / 별 / 무지개 띠 / 실험대를 위아래로 쌓는다
const LAYOUTS = {
  wide: { star: [0, 0.78, 1], spectrum: [0, -1.5, 4.6], ladder: [-3.9, 1.55, -1.45], lab: [3.5, -1.5, 1.2], flameTag: [FLAME_X, -0.3], framing: { wideTargetX: 0, narrowTargetX: 0, wideDistance: 7.4, narrowDistance: 7.4, targetY: -0.2 } },
  tall: { star: [0, 1.32, 0.8], spectrum: [0, -1.27, 3.9], row: [3.75, -2.1, 2.1], lab: [0.55, -4.05, 0.85], flameTag: [FLAME_X - 1.45, 0.45], framing: { wideTargetX: 0, narrowTargetX: 0, wideDistance: 13.5, narrowDistance: 13.5, targetY: -0.5 } },
};
const VIEW = new THREE.Vector3(0, 0.12, 1).normalize();

const STAR_BODIES = {
  betelgeuse: ["🔴 베텔게우스", "오리온자리 어깨에 있는 붉은 별이에요. 표면 온도는 약 3,500K로 태양보다 차갑지만, 지름은 태양의 약 700배나 되는 엄청나게 큰 별이에요. 겨울밤 맨눈으로 볼 수 있어요."],
  sun: ["🟡 태양", "우리에게 빛과 열을 주는 별이에요. 표면 온도가 약 5,800K인 노란색 별이에요(교과서에서는 노란색 별로 나눠요). 초록빛을 가장 세게 내지만 여러 색이 함께 섞여 우주에서 보면 거의 하얗게 보여요."],
  sirius: ["⚪ 시리우스", "밤하늘에서 가장 밝게 보이는 별이에요. 표면 온도가 약 9,900K인 흰색 별이고, 오리온자리 띠의 세 별을 왼쪽 아래로 이어 가면 찾을 수 있어요."],
  rigel: ["🔵 리겔", "오리온자리 발에 있는 청백색 별이에요. 표면 온도가 약 12,000K로 태양의 2배가 넘게 뜨거워요. 같은 별자리의 붉은 베텔게우스와 색을 비교해 보세요."],
};

/* ---------------- 색 ---------------- */

/** 온도(K)의 빛 색을 눈에 잘 띄게 더 진하게 (실제 별빛은 이보다 연하다). 가장 밝은 채널이 1 */
function vividColor(kelvin, out) {
  const [r, g, b] = kelvinRgb(kelvin);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // 붉은 쪽 근사색은 특히 연하다: 초록은 덜, 파랑은 더 빼서 태양 쪽이 분홍빛이 아니라 노랗게 보이게
  const k = kelvin < 6600 ? [3, 2, 4] : [2, 2, 2];
  const c = [r, g, b].map((v, i) => Math.max(lum + (v - lum) * k[i], 0));
  const max = Math.max(...c);
  return out.setRGB(c[0] / max, c[1] / max, c[2] / max, THREE.SRGBColorSpace);
}

/** 파장(nm)의 무지개 색. 눈에 안 보이는 자외선·적외선은 어둡게 흐린다 */
const SPECTRUM = [
  [60, 0x0c0518],
  [300, 0x24104a],
  [380, 0x5a2ad0],
  [440, 0x4a5cff],
  [480, 0x30b4ff],
  [530, 0x4ce07a],
  [578, 0xf5e43a],
  [605, 0xff9a2a],
  [660, 0xff3b2a],
  [740, 0xb01820],
  [820, 0x3a0c14],
  [1100, 0x12050a],
];
const spectrumA = new THREE.Color();
const spectrumB = new THREE.Color();
function spectrumColor(nm, out) {
  const i = SPECTRUM.findIndex(([w]) => w >= nm);
  if (i <= 0) return out.set(SPECTRUM[i === 0 ? 0 : SPECTRUM.length - 1][1]);
  const [w0, c0] = SPECTRUM[i - 1];
  const [w1, c1] = SPECTRUM[i];
  return out.copy(spectrumA.set(c0)).lerp(spectrumB.set(c1), (nm - w0) / (w1 - w0));
}

/** 달군 쇠가 눈에 보이는 색: 흑체 색에, 아주 밝아지면 눈이 부셔 노랗고 하얗게 보이는 것을 더한다 */
const metalYellow = new THREE.Color().setRGB(1, 0.82, 0.3, THREE.SRGBColorSpace);
const metalWhite = new THREE.Color().setRGB(1, 0.97, 0.88, THREE.SRGBColorSpace);
function hotMetalColor(celsius, out) {
  const [r, g, b] = kelvinRgb(celsius + 273);
  out.setRGB(r, g, b, THREE.SRGBColorSpace);
  out.lerp(metalYellow, THREE.MathUtils.smoothstep(celsius, 980, 1250) * 0.85);
  return out.lerp(metalWhite, THREE.MathUtils.smoothstep(celsius, 1240, 1450) * 0.8);
}

const lerpKnots = (knots, x) => {
  const i = knots.findIndex(([k]) => k >= x);
  if (i <= 0) return knots[i === 0 ? 0 : knots.length - 1][1];
  const [x0, y0] = knots[i - 1];
  const [x1, y1] = knots[i];
  return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
};

/* ---------------- 질감 ---------------- */

const softGlow = () =>
  paintTexture("starcolor-glow", {
    size: 128,
    paint(ctx, size) {
      const c = size / 2;
      const g = ctx.createRadialGradient(c, c, 0, c, c, c);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.18, "rgba(255,255,255,0.55)");
      g.addColorStop(0.45, "rgba(255,255,255,0.14)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    },
  });

/** 큰 별 둘레의 빛 번짐: 별 원반 가장자리(반지름의 30%)에서 가장 밝고 바깥으로 흐려진다 */
const coronaGlow = () =>
  paintTexture("starcolor-corona", {
    size: 256,
    paint(ctx, size) {
      const c = size / 2;
      const g = ctx.createRadialGradient(c, c, 0, c, c, c);
      [[0, 1], [0.29, 1], [0.33, 0.6], [0.42, 0.28], [0.58, 0.1], [0.8, 0.03], [1, 0]].forEach(([at, a]) => g.addColorStop(at, `rgba(255,255,255,${a})`));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    },
  });

/** 망원경 사진의 별처럼 네 갈래로 뻗는 빛줄기 */
const spikes = () =>
  paintTexture("starcolor-spikes", {
    size: 256,
    paint(ctx, size) {
      const c = size / 2;
      ctx.globalCompositeOperation = "lighter";
      [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4].forEach((angle, i) => {
        ctx.save();
        ctx.translate(c, c);
        ctx.rotate(angle);
        const long = i < 2 ? c : c * 0.45;
        const g = ctx.createLinearGradient(-long, 0, long, 0);
        g.addColorStop(0, "rgba(255,255,255,0)");
        g.addColorStop(0.5, `rgba(255,255,255,${i < 2 ? 0.9 : 0.35})`);
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect(-long, -1.4, long * 2, 2.8);
        ctx.restore();
      });
    },
  });

/** 멀리 깔린 성운: 보랏빛·푸른빛 구름 */
function nebulaTexture() {
  const noise = tileNoise(91, 8);
  const noise2 = tileNoise(37, 8);
  return paintTexture("starcolor-nebula", {
    size: 256,
    pixel(u, v) {
      const n = fbm(noise, u * 8, v * 8, 5);
      const m = fbm(noise2, u * 8 + 3, v * 8, 4);
      const edge = Math.min(u, 1 - u, v, 1 - v) * 4; // 판 가장자리는 까맣게 녹여 이음매가 안 보이게
      const a = Math.max(n - 0.42, 0) * 2.4 * Math.min(edge, 1);
      return [Math.min(255, a * (120 + m * 140)), Math.min(255, a * (50 + m * 40)), Math.min(255, a * (170 + (1 - m) * 70))];
    },
  });
}

/** 무지개 띠 질감 */
const stripTexture = () =>
  paintTexture("starcolor-strip", {
    size: 256,
    paint(ctx, size) {
      const c = new THREE.Color();
      for (let x = 0; x < size; x += 1) {
        spectrumColor(NM_MIN + ((x + 0.5) / size) * (NM_MAX - NM_MIN), c);
        ctx.fillStyle = `#${c.getHexString()}`;
        ctx.fillRect(x, 0, 1, size);
      }
      // 눈에 안 보이는 빛은 빗금으로
      ctx.strokeStyle = "rgba(255,255,255,0.13)";
      ctx.lineWidth = 3;
      const visibleFrom = ((380 - NM_MIN) / (NM_MAX - NM_MIN)) * size;
      const visibleTo = ((750 - NM_MIN) / (NM_MAX - NM_MIN)) * size;
      for (let x = -size; x < size * 2; x += 14) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, visibleFrom, size);
        ctx.rect(visibleTo, 0, size - visibleTo, size);
        ctx.clip();
        ctx.beginPath();
        ctx.moveTo(x, size);
        ctx.lineTo(x + size, 0);
        ctx.stroke();
        ctx.restore();
      }
    },
  });

/* ---------------- 별 표면 ---------------- */

const STAR_VERTEX = /* glsl */ `
  varying vec3 vObjectPos;
  varying vec3 vNormalV;
  void main() {
    vObjectPos = position;
    vNormalV = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const STAR_FRAGMENT = /* glsl */ `
  uniform float time;
  uniform vec3 tint;
  varying vec3 vObjectPos;
  varying vec3 vNormalV;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }
  float fbm(vec3 p) {
    float value = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 5; i++) {
      value += amp * noise(p);
      p *= 2.03;
      amp *= 0.5;
    }
    return value;
  }

  void main() {
    vec3 p = normalize(vObjectPos) * 4.0;
    float boil = fbm(p + vec3(0.0, time * 0.06, time * 0.04));
    float cells = fbm(p * 3.4 - vec3(time * 0.1));
    float heat = boil * 0.55 + cells * 0.45;
    float mu = clamp(vNormalV.z, 0.0, 1.0);

    // 끓어오르는 쌀알 무늬: 밝은 곳은 하얗게 달아오르고 어두운 틈은 짙은 색
    vec3 color = tint * (0.62 + 0.5 * smoothstep(0.28, 0.78, heat));
    color = mix(color, vec3(1.0), 0.2 * pow(mu, 1.5) * smoothstep(0.5, 0.85, heat));
    // 가장자리가 어두워지는 별 원반의 특징
    color *= 0.62 + 0.38 * pow(mu, 0.5);
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

const additive = (map, color = 0xffffff, opacity = 1) =>
  new THREE.SpriteMaterial({ map, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });

/** 작은 이름난 별: 빛나는 알갱이 + 번짐 + 빛줄기 */
function createLittleStar(kelvin) {
  const group = new THREE.Group();
  const color = vividColor(kelvin, new THREE.Color());
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.1, 24, 16), new THREE.MeshBasicMaterial({ color: color.clone().lerp(new THREE.Color(1, 1, 1), 0.35) }));
  const halo = new THREE.Sprite(additive(softGlow(), color, 0.95));
  halo.scale.setScalar(0.95);
  const rays = new THREE.Sprite(additive(spikes(), color, 0.8));
  rays.scale.setScalar(1.05);
  group.add(halo, rays, core);
  return { group, rays };
}

/* ---------------- 장면 ---------------- */

export function createScene({ canvas, overlay, complete, signal }) {
  const scene = new THREE.Scene();
  useStudioLight(scene, 0.5);
  scene.add(createSkyDome({ top: 0x050617, horizon: 0x0b0d26, bottom: 0x030410, exponent: 0.7 }));
  scene.add(createStars(57, 2400));
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 400);
  const controls = createOrbitControls(camera, canvas, { minDistance: 4, maxDistance: 22 });
  const framing = { direction: VIEW, ...LAYOUTS.wide.framing };

  scene.add(new THREE.HemisphereLight(0xcfd8ff, 0x140c20, 0.55));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(-4, 6, 8);
  scene.add(key);

  // 멀리 깔린 성운 두 장
  const nebulaMap = nebulaTexture();
  [
    [-6, 3, -26, 34, 0.55],
    [10, -4, -30, 40, 0.4],
  ].forEach(([x, y, z, size, opacity]) => {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(size, size * 0.62), new THREE.MeshBasicMaterial({ map: nebulaMap, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
    plane.position.set(x, y, z);
    plane.rotation.z = x * 0.04;
    scene.add(plane);
  });

  /* ---- 가운데 큰 별 ---- */
  const starGroup = new THREE.Group();
  scene.add(starGroup);
  const starUniforms = { time: { value: 0 }, tint: { value: new THREE.Color() } };
  const starMesh = new THREE.Mesh(new THREE.SphereGeometry(STAR_R, 72, 48), new THREE.ShaderMaterial({ uniforms: starUniforms, vertexShader: STAR_VERTEX, fragmentShader: STAR_FRAGMENT }));
  starMesh.userData.body = { id: "star", title: "⭐ 표면 온도를 바꾸는 별", text: "막대로 표면 온도를 바꿔 보세요. 차가운 별은 붉고, 뜨거워질수록 주황색 → 노란색 → 흰색 → 파란색이 돼요. 크기가 같다면 뜨거운 별일수록 훨씬 더 밝게 빛나요." };
  const glowMap = softGlow();
  const starHalo = new THREE.Sprite(additive(coronaGlow(), 0xffffff, 1));
  const starHaze = new THREE.Sprite(additive(glowMap, 0xffffff, 0.3));
  const starRays = new THREE.Sprite(additive(spikes(), 0xffffff, 0.55));
  [starHaze, starHalo, starRays].forEach((s) => (s.renderOrder = 1));
  starGroup.add(starHaze, starHalo, starRays, starMesh);

  /* ---- 무지개 띠와 플랑크 곡선 ---- */
  const spectrum = new THREE.Group();
  scene.add(spectrum);
  const stripMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.17), new THREE.MeshBasicMaterial({ map: stripTexture() }));
  stripMesh.position.y = -0.1;
  const stripFrame = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.21), new THREE.MeshBasicMaterial({ color: 0x2a3366 }));
  stripFrame.position.set(0, -0.1, -0.005);
  // 곡선 아래 채움: 파장마다 그 빛의 색
  const fillPositions = new Float32Array(COLUMNS * 2 * 3);
  const fillColors = new Float32Array(COLUMNS * 2 * 3);
  const fillGeometry = new THREE.BufferGeometry();
  fillGeometry.setAttribute("position", new THREE.BufferAttribute(fillPositions, 3));
  fillGeometry.setAttribute("color", new THREE.BufferAttribute(fillColors, 3));
  const ribbonPositions = new Float32Array(COLUMNS * 2 * 3);
  const ribbonGeometry = new THREE.BufferGeometry();
  ribbonGeometry.setAttribute("position", new THREE.BufferAttribute(ribbonPositions, 3));
  const index = [];
  for (let i = 0; i < COLUMNS - 1; i += 1) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  fillGeometry.setIndex(index);
  ribbonGeometry.setIndex(index);
  const c = new THREE.Color();
  for (let i = 0; i < COLUMNS; i += 1) {
    spectrumColor(NM_MIN + (i / (COLUMNS - 1)) * (NM_MAX - NM_MIN), c);
    c.clone().multiplyScalar(0.25).toArray(fillColors, i * 6);
    c.toArray(fillColors, i * 6 + 3);
  }
  const fill = new THREE.Mesh(fillGeometry, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const ribbon = new THREE.Mesh(ribbonGeometry, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, side: THREE.DoubleSide }));
  [fill, ribbon].forEach((m) => (m.frustumCulled = false));
  // 가장 센 빛 표시: 띠까지 내려오는 점선과 빛나는 점
  const peakLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0.01), new THREE.Vector3(0, 1, 0.01)]), new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.06, gapSize: 0.05, transparent: true, opacity: 0.75 }));
  const peakDot = new THREE.Sprite(additive(glowMap, 0xffffff, 1));
  peakDot.scale.setScalar(0.32);
  const peakPin = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.12, 3).rotateZ(Math.PI), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  spectrum.add(stripFrame, stripMesh, fill, ribbon, peakLine, peakDot, peakPin);

  /* ---- 이름난 별 사다리 (위가 뜨겁다) ---- */
  const ladder = new THREE.Group();
  scene.add(ladder);
  const rungs = NAMED_STARS.slice()
    .reverse()
    .map((star) => {
      const little = createLittleStar(star.kelvin);
      const touch = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 8), new THREE.MeshBasicMaterial());
      touch.visible = false;
      const [title, text] = STAR_BODIES[star.id];
      touch.userData.body = { id: star.id, title, text };
      touch.userData.kelvin = star.kelvin;
      little.group.add(touch);
      ladder.add(little.group);
      return { ...star, ...little, touch };
    });
  const ladderLine = new THREE.Mesh(
    new THREE.PlaneGeometry(0.035, 1, 1, 8),
    new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  {
    const colors = [];
    const pos = ladderLine.geometry.attributes.position;
    for (let i = 0; i < pos.count; i += 1) vividColor(sliderKelvin(0.12 + (pos.getY(i) + 0.5) * 0.5), c).toArray(colors, i * 3);
    ladderLine.geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  }
  ladder.add(ladderLine);
  const selectRing = new THREE.Mesh(new THREE.RingGeometry(0.27, 0.3, 48), new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.9, depthWrite: false }));
  const selectPulse = new THREE.Mesh(selectRing.geometry, selectRing.material.clone());
  ladder.add(selectRing, selectPulse);

  /* ---- 실험대: 가스 버너와 달군 쇠막대 ---- */
  const lab = new THREE.Group();
  scene.add(lab);
  const brass = new THREE.MeshStandardMaterial({ color: 0xcaa24e, metalness: 0.9, roughness: 0.32 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x3a3f4c, metalness: 0.7, roughness: 0.45 });
  const slab = new THREE.Mesh(new RoundedBoxGeometry(2.4, 0.14, 1.1, 4, 0.05), new THREE.MeshStandardMaterial({ color: 0x232838, metalness: 0.2, roughness: 0.7 }));
  slab.position.set(0.05, -0.07, 0);
  const burnerBase = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.33, 0.07, 40), darkMetal);
  burnerBase.position.set(FLAME_X, 0.035, 0);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.16, 28), brass);
  collar.position.set(FLAME_X, 0.15, 0);
  const airHole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 28, 1, true, 0, 1.2), new THREE.MeshBasicMaterial({ color: 0x0b0a10, side: THREE.DoubleSide }));
  airHole.position.copy(collar.position);
  airHole.rotation.y = -0.6;
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.075, 0.62, 28, 1, true), brass);
  tube.position.set(FLAME_X, 0.54, 0);
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.012, 8, 28).rotateX(Math.PI / 2), brass);
  mouth.position.set(FLAME_X, 0.85, 0);
  const hose = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[FLAME_X - 0.06, 0.12, 0.08], [FLAME_X - 0.4, 0.08, 0.3], [FLAME_X - 0.9, 0.04, 0.38], [-1.3, 0.04, 0.2]].map((p) => new THREE.Vector3(...p))), 30, 0.03, 8),
    new THREE.MeshStandardMaterial({ color: 0xd8562a, roughness: 0.55 })
  );
  // 쇠막대를 잡아 주는 받침대와 나무 손잡이
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.25, 12), darkMetal);
  pole.position.set(1.05, 0.62, -0.18);
  const standFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.05, 24), darkMetal);
  standFoot.position.set(1.05, 0.025, -0.18);
  const ROD_Y = 1.12;
  const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.22), darkMetal);
  clamp.position.set(1.05, ROD_Y, -0.08);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.42, 20).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x7a4a26, roughness: 0.6 }));
  handle.position.set(ROD_X + ROD_L / 2 + 0.2, ROD_Y, 0);
  const rodGeometry = new THREE.CylinderGeometry(ROD_R, ROD_R, ROD_L, 18, 70).rotateZ(Math.PI / 2);
  const rod = new THREE.Mesh(rodGeometry, new THREE.MeshStandardMaterial({ color: 0x5c6170, metalness: 0.85, roughness: 0.38 }));
  rod.position.set(ROD_X, ROD_Y, 0);
  rod.userData.body = { id: "rod", title: "🔩 불에 달군 쇠막대", text: "쇠는 뜨거워질수록 검붉은색 → 빨간색 → 주황색 → 노란색 → 흰색으로 빛나요. 불꽃에서 먼 쪽은 덜 뜨거워서 색이 차례로 늘어서 보여요. 별의 색이 바뀌는 차례와 같아요!" };
  // 쇠막대 위에 덧씌운 빛 껍질: 꼭짓점마다 그 자리 온도의 빛 색을 칠한다
  const glowGeometry = new THREE.CylinderGeometry(ROD_R * 1.25, ROD_R * 1.25, ROD_L, 18, 70).rotateZ(Math.PI / 2);
  const glowColors = new Float32Array(glowGeometry.attributes.position.count * 3);
  glowGeometry.setAttribute("color", new THREE.BufferAttribute(glowColors, 3));
  const rodGlow = new THREE.Mesh(glowGeometry, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  rodGlow.position.copy(rod.position);
  const rodHalo = new THREE.Sprite(additive(glowMap, 0xffffff, 0.8));
  rodHalo.position.set(FLAME_X, ROD_Y, 0.05);
  // 불꽃: 바깥 불꽃과 안쪽 원뿔
  const flameProfile = (w, h) =>
    [
      [0, 0],
      [0.55, 0.06],
      [0.95, 0.2],
      [1, 0.34],
      [0.8, 0.55],
      [0.45, 0.78],
      [0.15, 0.94],
      [0, 1],
    ].map(([x, y]) => new THREE.Vector2(x * w, y * h));
  const flameShade = (geometry) => {
    // 아래가 밝고 위로 갈수록 흐려지는 불꽃
    const pos = geometry.attributes.position;
    const colors = [];
    let top = 0;
    for (let i = 0; i < pos.count; i += 1) top = Math.max(top, pos.getY(i));
    for (let i = 0; i < pos.count; i += 1) {
      const k = (1 - pos.getY(i) / top) ** 0.8;
      colors.push(k, k, k);
    }
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    return geometry;
  };
  const flameMaterial = (opacity) => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  // 노란 불꽃(공기가 모자람)과 파란 불꽃(공기가 넉넉함)을 겹쳐 두고 서로 바꿔 보인다. 색을 섞으면 분홍빛이 돼 버린다
  const yellowFlame = new THREE.Mesh(flameShade(new THREE.LatheGeometry(flameProfile(0.17, 1.25), 32)), flameMaterial(0.9));
  yellowFlame.material.color.setRGB(1, 0.6, 0.14);
  const yellowCore = new THREE.Mesh(flameShade(new THREE.LatheGeometry(flameProfile(0.1, 0.7), 24)), flameMaterial(0.8));
  yellowCore.material.color.setRGB(1, 0.85, 0.35);
  const outerFlame = new THREE.Mesh(flameShade(new THREE.LatheGeometry(flameProfile(0.12, 0.72), 32)), flameMaterial(0.8));
  outerFlame.material.color.setRGB(0.3, 0.36, 1);
  const innerFlame = new THREE.Mesh(flameShade(new THREE.LatheGeometry(flameProfile(0.06, 0.24), 24)), flameMaterial(1));
  innerFlame.material.color.setRGB(0.5, 0.9, 1);
  const flameGlow = new THREE.Sprite(additive(glowMap, 0xffffff, 0.5));
  const flame = new THREE.Group();
  flame.position.set(FLAME_X, 0.86, 0);
  flame.add(yellowFlame, yellowCore, outerFlame, innerFlame, flameGlow);
  const flameTouch = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1, 10), new THREE.MeshBasicMaterial());
  flameTouch.position.y = 0.4;
  flameTouch.visible = false;
  flameTouch.userData.body = { id: "flame", title: "🔥 가스 버너 불꽃", text: "버너 아래 공기 구멍으로 공기가 넉넉히 들어오면 가스가 잘 타서 파란 불꽃(약 1,500°C 안팎)이 돼요. 공기가 모자라면 덜 뜨거운 노란 불꽃(약 1,000°C)이 되는데, 이 노란빛은 불꽃 속 그을음 알갱이가 달궈져 내는 빛이에요." };
  flame.add(flameTouch);
  const fireLight = new THREE.PointLight(0xffa040, 2, 4, 1.6);
  fireLight.position.set(FLAME_X, 1.1, 0.4);
  lab.add(slab, burnerBase, collar, airHole, tube, mouth, hose, pole, standFoot, clamp, handle, rod, rodGlow, rodHalo, flame, fireLight);

  /* ---- 이름표 ---- */
  const tag = (text, modifier, style = {}) => {
    const label = createLabel(overlay, text, modifier);
    Object.assign(label.el.style, style);
    return label;
  };
  const small = { fontSize: "12.5px", padding: "3px 9px" };
  const labels = {
    star: tag("", "day"),
    peak: tag("", "season", { whiteSpace: "pre", textAlign: "center", borderRadius: "14px", fontSize: "13px" }),
    uv: tag("자외선", "season", small),
    visible: tag("보이는 빛", "season", small),
    ir: tag("적외선", "season", small),
    rungs: rungs.map(() => tag("", "night", { ...small, textAlign: "center", borderRadius: "12px" })),
    rod: tag("", "warm", { whiteSpace: "pre", textAlign: "center", borderRadius: "14px", fontSize: "13px" }),
    flame: tag("", "air", small),
  };

  const pickTargets = [starMesh, ...rungs.map((r) => r.touch), rod, flameTouch];

  // 이름난 별을 누르면 그 온도로 찾아간다 (설명 카드는 공통 화면이 띄운다)
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let down = null;
  let visit = null; // 다음 프레임에 막대를 옮길 온도
  canvas.addEventListener("pointerdown", (event) => (down = { x: event.clientX, y: event.clientY }), { signal });
  canvas.addEventListener(
    "pointerup",
    (event) => {
      if (!down || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 8) return;
      const rect = canvas.getBoundingClientRect();
      pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(pickTargets, false)[0];
      if (hit?.object.userData.kelvin) visit = hit.object.userData.kelvin;
    },
    { signal }
  );

  let layout = null;
  const size = { width: 0, height: 0 };
  let shown = null; // 화면에 보이는 막대 위치. 누른 별로 부드럽게 옮겨 간다
  let tapped = null; // 별을 눌러 정한 막대 값 (아이가 막대를 직접 움직이면 null)
  let time = 0;
  const tint = new THREE.Color();
  const white = new THREE.Color(1, 1, 1);
  const point = new THREE.Vector3();
  const tmp = new THREE.Color();
  const W = () => layout.spectrum[2];
  const xOfNm = (nm) => ((nm - NM_MIN) / (NM_MAX - NM_MIN) - 0.5) * W();
  const rodX = Float32Array.from({ length: glowGeometry.attributes.position.count }, (_, i) => glowGeometry.attributes.position.getX(i));

  function applyLayout(name) {
    if (layout === LAYOUTS[name]) return;
    layout = LAYOUTS[name];
    starGroup.position.set(layout.star[0], layout.star[1], 0);
    starGroup.scale.setScalar(layout.star[2]);
    spectrum.position.set(0, layout.spectrum[1], 0.2);
    spectrum.position.x = layout.spectrum[0];
    stripMesh.scale.x = W();
    stripFrame.scale.x = W() + 0.06;
    ladder.position.z = -0.4;
    if (layout.row) {
      const [y, left, right] = layout.row;
      rungs.forEach((r, i) => r.group.position.set(right + ((left - right) * i) / (rungs.length - 1), y, 0)); // rungs 는 뜨거운 별부터
      ladderLine.position.set((left + right) / 2, y, -0.05);
      ladderLine.scale.y = right - left;
      ladderLine.rotation.z = -Math.PI / 2; // 뜨거운 쪽(+y)이 오른쪽으로
    } else {
      const [x, top, bottom] = layout.ladder;
      rungs.forEach((r, i) => r.group.position.set(x, top + ((bottom - top) * i) / (rungs.length - 1), 0));
      ladderLine.position.set(x, (top + bottom) / 2, -0.05);
      ladderLine.scale.y = top - bottom;
      ladderLine.rotation.z = 0;
    }
    // 좁은 화면의 별 줄은 이름표를 두 줄로 써서 옆 이름표와 겹치지 않게
    labels.rungs.forEach((label, i) => {
      label.el.style.whiteSpace = layout.row ? "pre" : "nowrap";
      label.el.textContent = `${rungs[i].name}${layout.row ? "\n" : " "}${rungs[i].kelvin.toLocaleString("ko-KR")}K`;
    });
    lab.position.set(layout.lab[0], layout.lab[1], 0.3);
    lab.scale.setScalar(layout.lab[2]);
    Object.assign(framing, layout.framing);
  }

  /** 막대 위치 v 의 별·곡선·쇠막대를 그린다 */
  function draw(v) {
    const kelvin = sliderKelvin(v);
    vividColor(kelvin, tint);
    starUniforms.tint.value.copy(tint);
    // 뜨거운 별일수록 훨씬 밝다: 번짐을 크고 진하게
    const bright = 0.75 + 0.5 * v;
    starHalo.material.color.copy(tint).lerp(white, 0.25);
    starHalo.scale.setScalar((STAR_R / 0.3) * 2 * (0.85 + 0.25 * v));
    starHaze.material.color.copy(tint);
    starHaze.scale.setScalar(STAR_R * 12 * bright);
    starRays.material.color.copy(tint).lerp(white, 0.4);
    starRays.scale.setScalar(STAR_R * 6.4 * bright);

    // 플랑크 곡선: 높이는 보기 좋게 0.6제곱으로 눌러 그린다 (뜨거운 별의 보이는 빛 쪽도 보이게)
    for (let i = 0; i < COLUMNS; i += 1) {
      const nm = NM_MIN + (i / (COLUMNS - 1)) * (NM_MAX - NM_MIN);
      const h = CURVE_H * planckShape(nm, kelvin) ** 0.6;
      const x = xOfNm(nm);
      fillPositions.set([x, 0, 0, x, h, 0], i * 6);
    }
    for (let i = 0; i < COLUMNS; i += 1) {
      const a = Math.max(i - 1, 0);
      const b = Math.min(i + 1, COLUMNS - 1);
      const dx = fillPositions[b * 6 + 3] - fillPositions[a * 6 + 3];
      const dy = fillPositions[b * 6 + 4] - fillPositions[a * 6 + 4];
      const n = Math.hypot(dx, dy) || 1;
      const ox = (-dy / n) * 0.018;
      const oy = (dx / n) * 0.018;
      const x = fillPositions[i * 6 + 3];
      const y = fillPositions[i * 6 + 4];
      ribbonPositions.set([x + ox, y + oy, 0.004, x - ox, y - oy, 0.004], i * 6);
    }
    fillGeometry.attributes.position.needsUpdate = true;
    ribbonGeometry.attributes.position.needsUpdate = true;
    fillGeometry.computeBoundingSphere();

    const nm = peakNm(kelvin);
    const px = xOfNm(nm);
    peakLine.position.x = px;
    peakLine.scale.y = CURVE_H;
    peakLine.computeLineDistances();
    peakDot.position.set(px, CURVE_H, 0.02);
    peakPin.position.set(px, 0.07, 0.02);
    spectrumColor(Math.min(Math.max(nm, 400), 700), tmp);
    peakDot.material.color.copy(tmp).lerp(white, 0.35);
    peakPin.material.color.copy(tmp).lerp(white, 0.5);

    // 쇠막대: 불꽃 자리에서 멀어질수록 식는다
    const rodC = lerpKnots(ROD_KNOTS, v);
    for (let i = 0; i < rodX.length; i += 1) {
      const d = Math.abs(rodX[i] + ROD_X - FLAME_X);
      const cel = 20 + (rodC - 20) * Math.exp(-((d / 0.55) ** 1.6));
      const glow = THREE.MathUtils.smoothstep(cel, 480, 1000);
      hotMetalColor(cel, tmp);
      tmp.multiplyScalar(glow * 1.3).toArray(glowColors, i * 3);
    }
    glowGeometry.attributes.color.needsUpdate = true;
    hotMetalColor(rodC, rodHalo.material.color);
    rodHalo.scale.setScalar(0.5 + 0.7 * THREE.MathUtils.smoothstep(rodC, 700, 1450));
    fireLight.color.copy(rodHalo.material.color);

    // 공기를 넉넉히 넣을수록 노란 불꽃이 파랗고 뜨거워진다
    const air = THREE.MathUtils.smoothstep(v, 0.15, 0.27);
    yellowFlame.material.opacity = 0.9 * (1 - air);
    yellowCore.material.opacity = 0.8 * (1 - air);
    outerFlame.material.opacity = 0.85 * air;
    innerFlame.material.opacity = air;
    flameGlow.material.color.setRGB(1, 0.6, 0.2).lerp(tmp.setRGB(0.35, 0.45, 1), air);
    return { kelvin, nm, rodC, air };
  }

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
      applyLayout(camera.aspect < 1 ? "tall" : "wide");
      applyResponsiveFraming(camera, controls, width, height, framing);
    },

    update(dt, state) {
      if (visit) {
        state.slider = tapped = kelvinSlider(visit);
        visit = null;
      }
      if (tapped !== null && Math.abs(state.slider - tapped) > 1e-4) tapped = null;
      shown = shown === null ? state.slider : shown + (state.slider - shown) * (1 - Math.exp(-dt * 5));
      if (Math.abs(shown - state.slider) < 1e-4) shown = state.slider;
      if (!state.paused) time += dt;
      starUniforms.time.value = time;

      const { kelvin, nm, rodC, air } = draw(shown);
      const name = starColorName(kelvin);
      if (name === "파란색") complete("blue");
      if (name === "노란색" && tapped === null) complete("sun");

      // 불꽃 일렁임: 노란 불꽃은 크고 흔들리고, 파란 불꽃은 작고 단단하다
      const wobble = Math.sin(time * 13) * 0.04 + Math.sin(time * 23 + 1) * 0.03;
      yellowFlame.scale.y = 1 + wobble * 2.2;
      yellowFlame.rotation.z = Math.sin(time * 7) * 0.06;
      yellowCore.scale.y = 1 + wobble * 1.2;
      outerFlame.scale.y = 1 + wobble * 0.6;
      innerFlame.scale.y = 1 + wobble * 0.3;
      flameGlow.scale.setScalar(0.9 + wobble);
      flameGlow.position.y = 0.4;
      fireLight.intensity = 1.6 + 1.6 * THREE.MathUtils.smoothstep(rodC, 700, 1400) + wobble * 3;

      // 지금 온도와 같은 이름난 별에 고리를 두른다
      const here = rungs.find((r) => Math.abs(kelvin - r.kelvin) / r.kelvin < 0.02);
      selectRing.visible = selectPulse.visible = Boolean(here);
      if (here) {
        const pulse = (time * 0.6) % 1;
        selectRing.position.copy(here.group.position);
        selectPulse.position.copy(here.group.position);
        selectPulse.scale.setScalar(1 + pulse * 0.9);
        selectPulse.material.opacity = (1 - pulse) * 0.6;
      }
      rungs.forEach((r, i) => (r.rays.material.rotation = Math.sin(time * 0.4 + i) * 0.08));
      starRays.material.rotation = time * 0.03;
      controls.update();

      /* ---- 이름표 ---- */
      const { width, height } = size;
      const far = isZoomedOut(controls, 1.6);
      const starText = `${here ? `${here.name} · ` : ""}${name} 별`;
      if (labels.star.el.textContent !== starText) labels.star.el.textContent = starText;
      point.copy(starGroup.position);
      point.y += (STAR_R + 0.42) * starGroup.scale.y;
      labels.star.place(point, camera, width, height);

      const lightText = nm < 380 ? "자외선(눈에 안 보여요)" : nm >= 750 ? "적외선(눈에 안 보여요)" : lightName(nm);
      const peakText = `가장 센 빛 ${Math.round(nm / 10) * 10}nm\n${lightText}`;
      if (labels.peak.el.textContent !== peakText) labels.peak.el.textContent = peakText;
      point.set(xOfNm(nm), CURVE_H + 0.42, 0).add(spectrum.position);
      // 띠 끝에서는 이름표가 바깥으로 넘치지 않게 안쪽으로 당긴다
      point.x = THREE.MathUtils.clamp(point.x, spectrum.position.x - W() / 2 + 0.55, spectrum.position.x + W() / 2 - 0.55);
      labels.peak.place(point, camera, width, height, !far);
      const under = (label, nmAt) => {
        point.set(xOfNm(nmAt), -0.42, 0).add(spectrum.position);
        label.place(point, camera, width, height, !far);
      };
      under(labels.uv, 190);
      under(labels.visible, 565);
      under(labels.ir, 930);

      rungs.forEach((r, i) => {
        r.group.getWorldPosition(point);
        labels.rungs[i].place(point, camera, width, height, !far, 34);
      });

      const rodText = `쇠막대 ${Math.round(rodC / 10) * 10}°C\n${hotMetalName(rodC)}으로 빛나요`;
      if (labels.rod.el.textContent !== rodText) labels.rod.el.textContent = rodText;
      point.set(FLAME_X + 0.55, ROD_Y + 0.62, 0);
      lab.localToWorld(point);
      labels.rod.place(point, camera, width, height, !far);
      const flameText = air > 0.5 ? "파란 불꽃 · 더 뜨거워요" : "노란 불꽃 · 덜 뜨거워요";
      if (labels.flame.el.textContent !== flameText) labels.flame.el.textContent = flameText;
      point.set(layout.flameTag[0], layout.flameTag[1], 0.4);
      lab.localToWorld(point);
      labels.flame.place(point, camera, width, height, !far);
    },
  };
}
