import * as THREE from "three";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { createSkyDome, fbm, paintTexture, seededRandom, tileNoise, useStudioLight } from "../../../shared/three/look.js";
import { pressureFromWind, seaPotentialWind, TYPHOON_LEVELS, TYPHOON_MIN_WIND, typhoonLevel, WARM_SEA_C } from "../../../shared/storm.js";

const R = 9; // 태풍 구름 반지름 (화면 칸)
const WALL_MAX = 2.4; // 가장 센 태풍의 눈벽 높이 (실제 약 15km 를 크게 늘려 그렸다)
const CUT_LIFT = 2.4; // 단면에서는 공기 길이 잘 보이게 높이를 더 늘린다
const START_WIND = 20; // 막 태어난 태풍
const GROW = 0.3; // 바다가 키울 수 있는 세기까지 다가가는 빠르기 (1/화면 초)
const DECAY = 0.45; // 약해지는 쪽이 조금 더 빠르다
const SUN = new THREE.Vector3(-0.55, 0.75, -0.38).normalize(); // 왼쪽 뒤 위에서 비추는 해
const HAZE = 0x5f93c4;
const WARM_SEA = new THREE.Color(0x0b5c8e);
const COOL_SEA = new THREE.Color(0x1b3550);
const INFLOW_COUNT = 420;
const SIDE_COUNT = 110; // 단면 한쪽에서 돌아다니는 공기 알갱이
const EYE_COUNT = 26;
const LEVEL_COLORS = ["#7fd0ff", "#5fe0a0", "#ffd166", "#ff9a3d", "#ff4d6d"];

const BODIES = {
  eye: {
    id: "eye",
    title: "👁️ 태풍의 눈",
    text: "태풍 한가운데의 동그란 구멍이에요. 지름이 보통 수십 km 나 돼요. 눈벽에서 솟은 공기 일부가 이곳으로 천천히 내려오는데, 내려오는 공기는 데워지고 말라서 구름이 사라져요. 그래서 눈 속은 하늘이 맑고 바람도 약해요. 하지만 눈이 지나가면 반대쪽 눈벽의 센 비바람이 다시 몰아쳐요!",
  },
  wall: {
    id: "wall",
    title: "🌪️ 눈벽",
    text: "눈을 둘러싼 높은 구름 벽이에요. 빙글빙글 빨려 든 따뜻하고 습한 공기가 이곳에서 높이 솟아올라요. 수증기가 물방울로 바뀌며 내놓은 열이 공기를 더 띄워 태풍을 키워요. 바람과 비가 가장 센 곳이에요.",
  },
  storm: {
    id: "storm",
    title: "🌀 나선 구름띠와 태풍 이름",
    text: "중심으로 휘감겨 드는 공기를 따라 구름이 길게 늘어서요. 구름띠가 지나갈 때마다 소나기가 쏟아졌다 그쳐요. 태풍 이름은 우리나라를 비롯한 14개 나라·지역이 10개씩 낸 140개를 차례로 써요. 우리나라가 낸 이름에는 개미, 나리, 장미, 너구리, 고사리가 있어요.",
  },
  sea: {
    id: "sea",
    title: "🌊 따뜻한 바다",
    text: "태풍의 밥은 따뜻한 바닷물에서 증발한 수증기예요. 바닷물이 약 26°C 보다 따뜻하면 수증기를 듬뿍 받아 강해지고, 차가운 바다나 육지로 가면 수증기가 모자라 약해져요. 그래서 태풍은 바닷물이 가장 따뜻한 여름과 초가을에 많이 와요.",
  },
  wind: {
    id: "wind",
    title: "↺ 바람이 도는 방향",
    text: "태풍 중심은 기압이 아주 낮아서 둘레 공기가 중심으로 불어 들어가요. 지구가 돌고 있어서 바람이 휘어지는데, 북반구에서는 시계 반대 방향, 남반구에서는 시계 방향으로 휘감겨 들어가요.",
  },
  section: {
    id: "section",
    title: "✂️ 태풍 속 공기의 길",
    text: "주황 알갱이는 바다 위를 스치며 수증기를 머금은 따뜻한 공기예요. 중심으로 빨려 들어가 눈벽에서 솟아오르며 구름이 되고(하양), 꼭대기에서 바깥으로 퍼져 나가요(파랑). 한가운데 눈에서는 공기가 천천히 내려와요.",
  },
};

/* ---------------- 질감 ---------------- */

/** 구름 무늬에 쓰는 이어 붙여도 티 나지 않는 노이즈 (0~1) */
function noiseTexture() {
  const noise = tileNoise(71, 16);
  const texture = paintTexture("typhoon-noise", {
    size: 256,
    color: false,
    pixel(u, v) {
      const n = Math.round(fbm(noise, u * 16, v * 16, 5) * 255);
      return [n, n, n];
    },
  });
  // 각도로 무늬를 찾으면 한 줄에서 좌표가 뚝 끊긴다. 밉맵을 끄면 그 줄에 생기는 실금이 사라진다
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  return texture;
}

/** 잔물결 노멀맵: 높이 노이즈의 기울기를 색으로 담는다 */
function waveNormals() {
  const noise = tileNoise(19, 16);
  const height = (u, v) => fbm(noise, u * 16, v * 16, 3);
  const e = 1 / 256;
  return paintTexture("typhoon-waves-2", {
    size: 256,
    color: false,
    repeat: 40,
    pixel(u, v) {
      const dx = (height(u + e, v) - height(u - e, v)) * 12;
      const dy = (height(u, v + e) - height(u, v - e)) * 12;
      const len = Math.hypot(dx, dy, 1);
      return [((-dx / len) * 0.5 + 0.5) * 255, ((-dy / len) * 0.5 + 0.5) * 255, (1 / len) * 255];
    },
  });
}

/* ---------------- 셰이더 ---------------- */

// 구름 높이·짙기: 각도에 log(반지름)을 더해 무늬가 나선으로 휘감긴다 (안으로 갈수록 시계 반대 방향으로 감긴다)
const CLOUD_GLSL = /* glsl */ `
  uniform sampler2D noiseMap;
  uniform float eyeR;
  uniform float wallH;
  uniform float organize;
  uniform float clarity;
  uniform float amount;
  uniform float spin;
  const float RADIUS = ${R.toFixed(1)};
  const float TAU = 6.2831853;

  float noiseAt(vec2 uv) { return (texture2D(noiseMap, uv).r - 0.5) * 2.2; }

  // p = (x, -z): 위에서 볼 때 시계 반대 방향이 각도가 커지는 쪽. 돌려주는 값 x = 짙기, y = 높이
  vec2 cloudAt(vec2 p) {
    float r = length(p) + 1e-4;
    float s = atan(p.y, p.x) - spin + (1.7 + 0.9 * organize) * log(r + 0.35);
    float n = noiseAt(vec2(s / TAU * 4.0, r * 0.32));
    float bump = noiseAt(vec2(s / TAU * 3.0, r * 0.22 + 0.37));
    float coreR = eyeR + 1.2 + 2.6 * organize;
    float core = 1.0 - smoothstep(coreR * 0.55, coreR * 1.2, r + n * 0.9);
    float wave = 0.5 + 0.5 * cos(3.0 * s);
    float band = smoothstep(0.4, 0.9, wave * mix(0.5, 1.0, organize) + n * 0.5 + 0.18);
    float edge = 1.0 - smoothstep(RADIUS * 0.6, RADIUS * 1.0, r + n * 1.4);
    float d = max(core, band * edge) * amount;
    d *= mix(1.0, smoothstep(eyeR * 0.75, eyeR * 1.2, r), clarity);
    // 눈 둘레는 경기장 관중석처럼 바깥으로 비스듬히 솟은 벽, 그 바깥은 천천히 낮아지는 구름 지붕
    float rise = smoothstep(eyeR * 0.8, eyeR * 1.45, r);
    float coreH = wallH * (1.0 - 0.45 * smoothstep(eyeR * 1.4, coreR * 1.2, r)) * mix(1.0, rise, clarity);
    float h = mix(wallH * 0.32 * band * edge, coreH, core) * (0.9 + 0.16 * bump) * amount;
    return vec2(clamp(d, 0.0, 1.0), h);
  }
`;

const CLOUD_VERTEX = /* glsl */ `
  ${CLOUD_GLSL}
  uniform vec3 sunDir;
  uniform float shadow;
  varying float vD;
  varying float vH;
  varying vec3 vNormal;
  varying vec3 vWorld;
  varying vec2 vPolar;
  void main() {
    vec2 p = vec2(position.x, -position.z);
    vec2 c = cloudAt(p);
    float e = 0.14; // 넓게 재어 잔주름 없이 부드러운 구름 지붕으로
    float hx = cloudAt(p + vec2(e, 0.0)).y;
    float hz = cloudAt(p + vec2(0.0, e)).y;
    vNormal = normalize(vec3(-(hx - c.y) / e, 1.0, (hz - c.y) / e));
    vec3 pos = vec3(position.x, 0.06 + c.y, position.z);
    // 그림자: 구름 꼭대기에서 햇빛 반대쪽으로 바다 위에 비춘 자리
    if (shadow > 0.5) pos = vec3(position.x - sunDir.x / sunDir.y * c.y, 0.03, position.z - sunDir.z / sunDir.y * c.y);
    vD = c.x;
    vH = c.y;
    vPolar = p;
    vec4 world = modelMatrix * vec4(pos, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const CLOUD_FRAGMENT = /* glsl */ `
  uniform sampler2D noiseMap;
  uniform vec3 sunDir;
  uniform float shadow;
  uniform float spin;
  uniform float cutZ;
  varying float vD;
  varying float vH;
  varying vec3 vNormal;
  varying vec3 vWorld;
  varying vec2 vPolar;
  void main() {
    if (vWorld.z > cutZ) discard;
    float r = length(vPolar) + 1e-4;
    float s = atan(vPolar.y, vPolar.x) - spin;
    float detail = texture2D(noiseMap, vec2(s / 6.2831853 * 10.0 + log(r + 0.35) * 2.0, r * 1.1)).r - 0.5;
    float d = clamp(vD + detail * 0.5, 0.0, 1.0);
    float alpha = smoothstep(0.12, 0.55, d);
    if (alpha < 0.01) discard;
    if (shadow > 0.5) {
      gl_FragColor = vec4(0.0, 0.01, 0.04, alpha * 0.42);
    } else {
      float lit = max(dot(normalize(vNormal), sunDir), 0.0);
      vec3 color = mix(vec3(0.36, 0.42, 0.55), vec3(1.0), smoothstep(0.25, 0.9, d));
      color *= 0.5 + 0.6 * lit;
      color += vec3(0.05, 0.06, 0.08) * vH;
      gl_FragColor = vec4(color, alpha * mix(0.7, 1.0, d));
    }
    #include <colorspace_fragment>
  }
`;

// 단면: 가운데를 세로로 자른 면. 구름 지붕 높이는 위 구름과 같은 식에서 나선 무늬만 뺐다
const SECTION_VERTEX = /* glsl */ `
  varying vec2 vXY;
  void main() {
    vXY = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SECTION_FRAGMENT = /* glsl */ `
  ${CLOUD_GLSL}
  varying vec2 vXY;
  void main() {
    float r = abs(vXY.x);
    float y = vXY.y;
    float n = noiseAt(vec2(vXY.x * 0.09 + 0.5, y * 0.3 + 0.2));
    float coreR = eyeR + 1.2 + 2.6 * organize;
    float core = 1.0 - smoothstep(coreR * 0.55, coreR * 1.2, r + n * 0.5);
    float edge = 1.0 - smoothstep(RADIUS * 0.6, RADIUS * 1.0, r + n);
    float rise = smoothstep(eyeR * 0.8, eyeR * 1.45, r);
    float coreH = wallH * (1.0 - 0.45 * smoothstep(eyeR * 1.4, coreR * 1.2, r)) * mix(1.0, rise, clarity);
    float bandH = wallH * 0.32 * edge * smoothstep(-0.2, 0.6, sin(r * 2.3 + n * 2.0 - spin * 2.0));
    float top = mix(bandH, coreH, core) * amount + n * 0.1;
    float base = 0.2 + 0.18 * (1.0 - core);
    float inEye = (1.0 - smoothstep(eyeR * 0.75, eyeR * 1.2, r)) * clarity;
    float cloud = (1.0 - smoothstep(top - 0.14, top, y)) * smoothstep(base - 0.06, base + 0.08, y);
    // 눈 속 맑은 공기는 엷은 하늘빛으로만 칠해 뒤쪽 구름벽이 어른거리지 않게 한다
    float clear = inEye * smoothstep(0.1, 0.4, y) * (1.0 - smoothstep(wallH * 0.85, wallH, y));
    float fill = cloud * (1.0 - inEye);
    if (fill + clear < 0.02) discard;
    float up = clamp(y / max(top, 0.2), 0.0, 1.0);
    // 자른 면은 속이 보이게 회청색으로 칠한다 (하얀 겉면과 구별되고 공기 알갱이가 잘 보인다)
    vec3 color = mix(vec3(0.2, 0.25, 0.36), vec3(0.62, 0.68, 0.8), up);
    color = mix(vec3(0.55, 0.75, 0.95), color, step(0.02, fill));
    gl_FragColor = vec4(color, max(fill * 0.94, clear * 0.35));
    #include <colorspace_fragment>
  }
`;

const DOT_VERTEX = /* glsl */ `
  attribute float aAlpha;
  attribute vec3 aColor;
  uniform float size;
  uniform float pixelRatio;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vAlpha = aAlpha;
    vColor = aColor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * pixelRatio * 300.0 / -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const DOT_FRAGMENT = /* glsl */ `
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    float a = (1.0 - smoothstep(0.15, 0.5, length(gl_PointCoord - 0.5))) * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor, a);
    #include <colorspace_fragment>
  }
`;

/** 알갱이 무리: pos·alpha·color 배열을 고친 뒤 flush() */
function createDots(count, size, blending = THREE.NormalBlending) {
  const pos = new Float32Array(count * 3);
  const alpha = new Float32Array(count);
  const color = new Float32Array(count * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute("aAlpha", new THREE.BufferAttribute(alpha, 1));
  geometry.setAttribute("aColor", new THREE.BufferAttribute(color, 3));
  const uniforms = { size: { value: size }, pixelRatio: { value: 1 } };
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({ uniforms, vertexShader: DOT_VERTEX, fragmentShader: DOT_FRAGMENT, transparent: true, depthWrite: false, blending }));
  points.frustumCulled = false;
  points.onBeforeRender = (renderer) => (uniforms.pixelRatio.value = renderer.getPixelRatio());
  return {
    points,
    pos,
    alpha,
    color,
    flush() {
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.aAlpha.needsUpdate = true;
      geometry.attributes.aColor.needsUpdate = true;
    },
  };
}

/** 극좌표 격자: 가운데(눈 둘레)는 촘촘하게, 바깥은 성기게 */
function polarGrid(rings, sectors, radius, power) {
  const positions = new Float32Array((rings + 1) * (sectors + 1) * 3);
  for (let i = 0; i <= rings; i += 1) {
    const r = radius * (i / rings) ** power;
    for (let j = 0; j <= sectors; j += 1) {
      const a = (j / sectors) * Math.PI * 2;
      positions.set([r * Math.cos(a), 0, -r * Math.sin(a)], (i * (sectors + 1) + j) * 3);
    }
  }
  const index = [];
  for (let i = 0; i < rings; i += 1) {
    for (let j = 0; j < sectors; j += 1) {
      const a = i * (sectors + 1) + j;
      const b = a + sectors + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1); // 위에서 볼 때 시계 반대 방향으로 감아야 앞면이 위를 본다
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), radius * 1.3); // 꼭짓점은 셰이더가 올리고 옮긴다
  return geometry;
}

/** 단면 속 공기 길 (한쪽, 바깥 → 눈벽 → 꼭대기 → 바깥) 꺾은선 네 점 [x0, y0, x1, y1, …] 과 세 토막 길이를 채운다 */
function sectionPath(eyeR, wallH, path, lengths) {
  const wall = eyeR * 1.3;
  path.set([R * 0.92, 0.24, wall, 0.24, wall + 0.35 * wallH, wallH * 0.9, R * 0.92, wallH * 0.74]);
  for (let j = 0; j < 3; j += 1) lengths[j] = Math.hypot(path[j * 2 + 2] - path[j * 2], path[j * 2 + 3] - path[j * 2 + 1]);
}

export function createScene({ canvas, overlay, complete, signal }) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(HAZE, 60, 240);
  useStudioLight(scene, 0.3);
  // 아주 높은 곳에서 본 하늘: 위는 우주처럼 검고, 지평선은 공기층이 엷게 빛난다
  scene.add(createSkyDome({ top: 0x01030c, horizon: 0x8cc0ea, bottom: HAZE, exponent: 0.32, sunDir: SUN.toArray(), sunColor: 0xfff2dc, sunSize: 0.004, sunGlow: 0.5 }));
  scene.add(new THREE.HemisphereLight(0xd4e6ff, 0x0a2240, 0.7));
  const sunLight = new THREE.DirectionalLight(0xfff4e2, 2.4);
  sunLight.position.copy(SUN).multiplyScalar(60);
  scene.add(sunLight);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 900);
  const controls = createOrbitControls(camera, canvas, { minDistance: 8, maxDistance: 70 });
  controls.minPolarAngle = 0.06; // 바로 위에서 내려다보는 위성 사진처럼 볼 수 있게
  controls.maxPolarAngle = Math.PI / 2 - 0.06; // 바다 밑으로는 못 들어간다
  const framings = {
    space: { direction: new THREE.Vector3(0, 0.78, 0.62).normalize(), wideTargetX: 1.4, narrowTargetX: 0, wideDistance: 26, narrowDistance: 42, targetY: 0, shiftZ: [0, -3.2] },
    cut: { direction: new THREE.Vector3(0, 0.3, 1).normalize(), wideTargetX: 1.6, narrowTargetX: 0, wideDistance: 18, narrowDistance: 28, targetY: 2.2, narrowTargetY: 6.2, shiftZ: [0, 0] },
  };

  /* ---- 바다 ---- */
  const seaMaterial = new THREE.MeshStandardMaterial({ color: WARM_SEA.clone(), roughness: 0.5, metalness: 0, normalMap: waveNormals(), normalScale: new THREE.Vector2(0.1, 0.1), envMapIntensity: 0.12 });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), seaMaterial);
  sea.userData.body = BODIES.sea;
  scene.add(sea);

  /* ---- 태풍 구름 (짙기·높이를 셰이더가 정한다) ---- */
  const noiseMap = noiseTexture();
  const cloudUniforms = {
    noiseMap: { value: noiseMap },
    eyeR: { value: 1 },
    wallH: { value: 1.5 },
    organize: { value: 0.3 },
    clarity: { value: 0 },
    amount: { value: 1 },
    spin: { value: 0 },
    sunDir: { value: SUN },
    shadow: { value: 0 },
    cutZ: { value: 1e4 },
  };
  const grid = polarGrid(120, 256, R * 1.02, 1.7);
  const cloud = new THREE.Mesh(grid, new THREE.ShaderMaterial({ uniforms: cloudUniforms, vertexShader: CLOUD_VERTEX, fragmentShader: CLOUD_FRAGMENT, transparent: true }));
  cloud.renderOrder = 3;
  const shadowUniforms = { ...cloudUniforms, shadow: { value: 1 } }; // 나머지 값은 구름과 같은 객체를 나눠 쓴다
  const cloudShadow = new THREE.Mesh(grid, new THREE.ShaderMaterial({ uniforms: shadowUniforms, vertexShader: CLOUD_VERTEX, fragmentShader: CLOUD_FRAGMENT, transparent: true, depthWrite: false }));
  cloudShadow.renderOrder = 1;
  scene.add(cloudShadow, cloud);

  // 단면 (속 들여다보기에서만)
  const section = new THREE.Mesh(
    new THREE.PlaneGeometry(R * 2, WALL_MAX * CUT_LIFT * 1.3, 1, 1).translate(0, WALL_MAX * CUT_LIFT * 0.65, 0),
    new THREE.ShaderMaterial({ uniforms: cloudUniforms, vertexShader: SECTION_VERTEX, fragmentShader: SECTION_FRAGMENT, transparent: true, side: THREE.DoubleSide })
  );
  section.renderOrder = 4;
  section.userData.body = BODIES.section;
  section.visible = false;
  scene.add(section);

  /* ---- 누르는 자리 (보이지 않는다) ---- */
  const hidden = new THREE.MeshBasicMaterial();
  const eyeTouch = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 24).translate(0, 0.5, 0), hidden);
  eyeTouch.visible = false;
  eyeTouch.userData.body = BODIES.eye;
  const wallTouch = new THREE.Mesh(new THREE.TorusGeometry(1, 0.3, 8, 32).rotateX(Math.PI / 2), hidden);
  wallTouch.visible = false;
  wallTouch.userData.body = BODIES.wall;
  const stormTouch = new THREE.Mesh(new THREE.CircleGeometry(R * 0.95, 48).rotateX(-Math.PI / 2), hidden);
  stormTouch.visible = false;
  stormTouch.userData.body = BODIES.storm;
  scene.add(eyeTouch, wallTouch, stormTouch);

  /* ---- 바람 방향 화살표: 바깥에서 시계 반대 방향으로 휘감겨 든다 ---- */
  const arrowMaterial = new THREE.MeshStandardMaterial({ color: 0x8ae6ff, emissive: 0x2a9ad0, emissiveIntensity: 0.7, roughness: 0.4, transparent: true, opacity: 0.92 });
  const UP = new THREE.Vector3(0, 1, 0);
  const arrows = [0.4, 0.4 + (Math.PI * 2) / 3, 0.4 + (Math.PI * 4) / 3].map((a0) => {
    const points = [];
    for (let k = 0; k <= 16; k += 1) {
      const t = k / 16;
      const r = 11.4 - 3.6 * t;
      const a = a0 + 1.3 * t;
      points.push(new THREE.Vector3(r * Math.cos(a), 0.4, -r * Math.sin(a)));
    }
    const curve = new THREE.CatmullRomCurve3(points);
    const group = new THREE.Group();
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.085, 8), arrowMaterial);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.62, 16), arrowMaterial);
    head.position.copy(curve.getPoint(1));
    head.quaternion.setFromUnitVectors(UP, curve.getTangent(1));
    tube.userData.body = head.userData.body = BODIES.wind;
    group.add(tube, head);
    group.userData.mid = curve.getPoint(0.35);
    scene.add(group);
    return group;
  });

  /* ---- 공기 알갱이 ---- */
  // 위에서 볼 때: 수증기를 머금은 바다 위 공기가 중심으로 휘감겨 든다
  const inflow = createDots(INFLOW_COUNT, 0.26, THREE.AdditiveBlending);
  inflow.points.renderOrder = 2;
  const random = seededRandom(9);
  const inR = new Float32Array(INFLOW_COUNT);
  const inA = new Float32Array(INFLOW_COUNT);
  const inAge = new Float32Array(INFLOW_COUNT);
  const respawn = (i, anywhere) => {
    inR[i] = anywhere ? 2 + random() * (R * 1.3 - 2) : R * (0.95 + random() * 0.4);
    inA[i] = random() * Math.PI * 2;
    inAge[i] = anywhere ? 1 : 0;
    inflow.pos[i * 3 + 1] = 0.18 + random() * 0.22;
  };
  const vapor = new THREE.Color(0xe2f6ff);
  for (let i = 0; i < INFLOW_COUNT; i += 1) {
    respawn(i, true);
    vapor.toArray(inflow.color, i * 3);
  }

  // 단면: 양쪽 공기 길과 눈 속에서 내려오는 공기
  const loop = createDots(SIDE_COUNT * 2 + EYE_COUNT, 0.5);
  loop.points.renderOrder = 5;
  loop.points.visible = false;
  const loopS = Float32Array.from({ length: SIDE_COUNT * 2 + EYE_COUNT }, random);
  const loopJitter = Float32Array.from({ length: SIDE_COUNT * 2 + EYE_COUNT }, () => random() * 2 - 1);
  const loopZ = Float32Array.from({ length: SIDE_COUNT * 2 + EYE_COUNT }, () => 0.12 + random() * 0.35);
  const AIR_WARM = new THREE.Color(0xffa040);
  const AIR_CLOUD = new THREE.Color(0xfff3c4);
  const AIR_HIGH = new THREE.Color(0x6cc4ff);
  scene.add(inflow.points, loop.points);
  const tint = new THREE.Color();
  const path = new Float32Array(8);
  const lengths = new Float32Array(3);

  /* ---- 이름표 · 정보판 ---- */
  const labels = {
    eye: createLabel(overlay, "태풍의 눈", "day"),
    wall: createLabel(overlay, "눈벽 · 가장 센 바람", "warm"),
    bands: createLabel(overlay, "나선 구름띠", "season"),
    wind: createLabel(overlay, "", "air"),
    sea: createLabel(overlay, "", "warm"),
    in: createLabel(overlay, "", "warm"),
    up: createLabel(overlay, "", "season"),
    out: createLabel(overlay, "", "air"),
  };

  const hud = document.createElement("div");
  hud.className = "hud hud--sky hud--typhoon";
  hud.innerHTML = `
    <p class="hud__place"></p>
    <div class="hud__actions">
      <button type="button" class="hud__btn" data-act="cut">✂️ 속 들여다보기</button>
    </div>
    <svg class="gauge" viewBox="0 0 200 96" role="img" aria-label="중심 기압, 최대 풍속, 태풍 강도">
      <rect width="200" height="96" fill="#0d1436"/>
      <text x="8" y="14" font-size="10" fill="#c9b8ff">중심 기압</text>
      <text class="typ-t-p" x="192" y="14" text-anchor="end" font-size="11" font-weight="700" fill="#e6dcff"></text>
      <rect x="8" y="19" width="184" height="9" rx="4.5" fill="#1e2a5c"/>
      <rect class="typ-g-p" x="8" y="19" height="9" rx="4.5" fill="#a98cff"/>
      <text x="8" y="44" font-size="10" fill="#bfe6ff">최대 풍속</text>
      <text class="typ-t-w" x="192" y="44" text-anchor="end" font-size="11" font-weight="700" fill="#e2f4ff"></text>
      <rect x="8" y="49" width="184" height="9" rx="4.5" fill="#1e2a5c"/>
      <rect class="typ-g-w" x="8" y="49" height="9" rx="4.5"/>
      ${TYPHOON_LEVELS.map(({ from }) => `<line x1="${(8 + (from / 65) * 184).toFixed(1)}" y1="47" x2="${(8 + (from / 65) * 184).toFixed(1)}" y2="60" stroke="#fff" stroke-opacity="0.45" stroke-width="1"/>`).join("")}
      <text x="8" y="76" font-size="10" fill="#c6d0f0">강도</text>
      ${TYPHOON_LEVELS.map(({ level }, i) => `<rect class="typ-l" x="${36 + i * 32}" y="66" width="28" height="22" rx="6" fill="#1e2a5c" data-color="${LEVEL_COLORS[i]}"/><text x="${50 + i * 32}" y="81" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0d1436" class="typ-ln">${level}</text>`).join("")}
    </svg>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const $ = (s) => hud.querySelector(s);
  const hudPlace = $(".hud__place");
  const hudValue = $(".hud__value");
  const hudSub = $(".hud__sub");
  const cutButton = $('[data-act="cut"]');
  const levelBoxes = [...hud.querySelectorAll(".typ-l")];
  const levelNumbers = [...hud.querySelectorAll(".typ-ln")];
  let shown = "";

  const pickTargets = [];
  const spaceTargets = [eyeTouch, wallTouch, stormTouch, ...arrows.flatMap((g) => g.children), sea];
  const cutTargets = [eyeTouch, section, sea];
  const size = { width: 1, height: 1 };
  let cut = false;

  function frame() {
    const framing = framings[cut ? "cut" : "space"];
    camera.aspect = size.width / size.height;
    camera.updateProjectionMatrix();
    const damping = controls.enableDamping;
    controls.enableDamping = false;
    applyResponsiveFraming(camera, controls, size.width, size.height, framing);
    // 좁은 화면에서는 태풍을 위쪽 정보판 아래로 내린다 (위에서 내려다보니 앞뒤로 옮긴다)
    const wide = THREE.MathUtils.clamp((size.width / size.height - 0.85) / 0.75, 0, 1);
    const shift = THREE.MathUtils.lerp(framing.shiftZ[1], framing.shiftZ[0], wide);
    controls.target.z += shift;
    camera.position.z += shift;
    controls.update();
    controls.enableDamping = damping;
  }

  function setCut(on) {
    cut = on;
    cloudUniforms.cutZ.value = on ? 0 : 1e4;
    section.visible = loop.points.visible = on;
    inflow.points.visible = !on;
    arrows.forEach((g) => (g.visible = !on));
    cutButton.textContent = on ? "🛰️ 위에서 보기" : "✂️ 속 들여다보기";
    hudPlace.textContent = on ? "✂️ 태풍을 반으로 자른 모습" : "🛰️ 우주에서 본 태풍";
    pickTargets.splice(0, pickTargets.length, ...(on ? cutTargets : spaceTargets));
    frame();
  }
  cutButton.addEventListener("click", () => setCut(!cut), { signal });
  setCut(false);

  let wind = START_WIND;
  let lift = 1; // 단면에서 높이를 늘린 배율 (부드럽게 바뀐다)
  let spin = 0;
  const anchor = new THREE.Vector3();

  return {
    scene,
    camera,
    controls,
    pickTargets,

    resize(width, height) {
      size.width = width || 1;
      size.height = height || 1;
      frame();
    },

    update(dt, state) {
      const t = state.paused ? 0 : dt * state.speed;
      const seaC = state.slider;

      // 바다가 키울 수 있는 세기 쪽으로 천천히 다가간다 (따뜻하면 세지고, 차가우면 약해진다)
      const target = seaPotentialWind(seaC);
      wind += (target - wind) * (1 - Math.exp(-(target > wind ? GROW : DECAY) * t));
      if (wind >= 44) complete("strong");
      if (wind < TYPHOON_MIN_WIND) complete("weaken");

      // 세질수록 구름이 잘 짜이고, 눈이 작고 또렷해지고, 눈벽이 높아진다
      const organize = THREE.MathUtils.smoothstep(wind, 8, 46);
      const clarity = THREE.MathUtils.smoothstep(wind, 26, 46);
      const eyeR = THREE.MathUtils.lerp(1.25, 0.8, THREE.MathUtils.smoothstep(wind, 30, 60));
      lift += ((cut ? CUT_LIFT : 1) - lift) * Math.min(1, dt * 4);
      const wallH = WALL_MAX * (0.45 + 0.55 * THREE.MathUtils.smoothstep(wind, 8, 58)) * lift;
      spin += t * (0.05 + 0.0055 * wind);
      cloudUniforms.organize.value = organize;
      cloudUniforms.clarity.value = clarity;
      cloudUniforms.eyeR.value = eyeR;
      cloudUniforms.wallH.value = wallH;
      cloudUniforms.amount.value = 0.45 + 0.55 * THREE.MathUtils.smoothstep(wind, 0, 22);
      cloudUniforms.spin.value = spin;

      const warmth = THREE.MathUtils.clamp((seaC - 24) / 7, 0, 1);
      seaMaterial.color.lerpColors(COOL_SEA, WARM_SEA, warmth);

      const eyeTouchR = Math.max(eyeR, 0.75) + 0.2;
      eyeTouch.scale.set(eyeTouchR, wallH + 0.1, eyeTouchR);
      wallTouch.scale.set(eyeR * 1.45, 1, eyeR * 1.45);
      wallTouch.position.y = wallH * 0.85;
      stormTouch.position.y = wallH * 0.45;

      // 바다 위 공기: 바깥쪽은 느리고 눈벽 가까이 갈수록 빨라지며, 시계 반대 방향으로 돌면서 안으로 들어간다
      if (!cut) {
        const peak = 0.03 * wind;
        const show = 0.25 + 0.75 * warmth; // 바닷물이 따뜻할수록 수증기를 머금은 공기가 많다
        for (let i = 0; i < INFLOW_COUNT; i += 1) {
          const k = i * 3;
          const r = inR[i];
          const rm = eyeR * 1.4;
          const v = (0.25 + peak * (r < rm ? r / rm : (rm / r) ** 0.6)) * t;
          inA[i] += v / Math.max(r, 0.5);
          inR[i] -= v * 0.38;
          inAge[i] += t;
          if (inR[i] < eyeR * 1.3) respawn(i, false);
          inflow.pos[k] = inR[i] * Math.cos(inA[i]);
          inflow.pos[k + 2] = -inR[i] * Math.sin(inA[i]);
          const fadeIn = Math.min(1, inAge[i] / 0.8);
          const fadeOut = THREE.MathUtils.smoothstep(inR[i], eyeR * 1.3, eyeR * 2.4);
          inflow.alpha[i] = (i / INFLOW_COUNT < show ? 0.75 : 0) * fadeIn * fadeOut;
        }
        inflow.flush();
      } else {
        // 단면: 바깥에서 눈벽으로(주황) → 솟아올라 구름(하양) → 꼭대기에서 바깥으로(파랑). 눈 속은 천천히 내려온다
        sectionPath(eyeR, wallH, path, lengths);
        const total = lengths[0] + lengths[1] + lengths[2];
        const flow = (0.03 + 0.0018 * wind) * t;
        for (let i = 0; i < SIDE_COUNT * 2; i += 1) {
          const k = i * 3;
          loopS[i] = (loopS[i] + flow) % 1;
          let d = loopS[i] * total;
          let j = 0;
          while (j < 2 && d > lengths[j]) d -= lengths[j++];
          const f = d / lengths[j];
          const x0 = path[j * 2];
          const y0 = path[j * 2 + 1];
          const x1 = path[j * 2 + 2];
          const y1 = path[j * 2 + 3];
          const nx = -(y1 - y0) / lengths[j];
          const ny = (x1 - x0) / lengths[j];
          const side = i < SIDE_COUNT ? 1 : -1;
          loop.pos[k] = side * (x0 + (x1 - x0) * f + nx * loopJitter[i] * 0.16);
          loop.pos[k + 1] = y0 + (y1 - y0) * f + ny * loopJitter[i] * 0.16;
          loop.pos[k + 2] = loopZ[i];
          if (j === 0) tint.copy(AIR_WARM);
          else if (j === 1) tint.lerpColors(AIR_WARM, AIR_CLOUD, Math.min(1, f * 1.6));
          else tint.lerpColors(AIR_CLOUD, AIR_HIGH, Math.min(1, f * 2));
          tint.toArray(loop.color, k);
          const s = loopS[i];
          loop.alpha[i] = Math.min(1, s / 0.04) * Math.min(1, (1 - s) / 0.08) * 0.95;
        }
        for (let i = SIDE_COUNT * 2; i < loop.alpha.length; i += 1) {
          const k = i * 3;
          loopS[i] = (loopS[i] + (0.02 + 0.0016 * wind) * t * 0.6) % 1;
          const s = loopS[i];
          loop.pos[k] = loopJitter[i] * eyeR * 0.55;
          loop.pos[k + 1] = wallH * 0.9 - s * (wallH * 0.9 - 0.3);
          loop.pos[k + 2] = loopZ[i];
          AIR_HIGH.toArray(loop.color, k);
          loop.alpha[i] = Math.min(1, s / 0.1) * Math.min(1, (1 - s) / 0.15) * 0.9 * clarity;
        }
        loop.flush();
      }
      controls.update();

      /* ---- 정보판 ---- */
      const hPa = pressureFromWind(wind);
      const level = typhoonLevel(wind);
      const trend = target > wind + 0.6 ? "↑ 세지는 중" : target < wind - 0.6 ? "↓ 약해지는 중" : "세기를 그대로 지켜요";
      const reason = seaC >= WARM_SEA_C ? "따뜻한 바다에서 수증기를 듬뿍 받아요" : "바다가 차가워 수증기가 모자라요";
      const roomy = size.width > 560; // 좁은 화면에서는 꼭 필요한 글만
      const key = `${Math.round(hPa)}|${Math.round(wind)}|${level}|${trend}|${seaC}|${roomy}`;
      if (key !== shown) {
        shown = key;
        $(".typ-t-p").textContent = `${Math.round(hPa)} hPa`;
        $(".typ-g-p").setAttribute("width", (THREE.MathUtils.clamp((1010 - hPa) / 130, 0.02, 1) * 184).toFixed(1));
        $(".typ-t-w").textContent = `${Math.round(wind)} m/s`;
        const bar = $(".typ-g-w");
        bar.setAttribute("width", (THREE.MathUtils.clamp(wind / 65, 0.02, 1) * 184).toFixed(1));
        bar.setAttribute("fill", level ? LEVEL_COLORS[level - 1] : "#6a7aa8");
        levelBoxes.forEach((box, i) => box.setAttribute("fill", i < level ? box.dataset.color : "#1e2a5c"));
        levelNumbers.forEach((n, i) => n.setAttribute("fill", i < level ? "#0d1436" : "#6a78a8"));
        const old = level ? TYPHOON_LEVELS[level - 1].old : "";
        hudValue.textContent = level ? `강도 ${level}${old ? ` (${old})` : ""} 태풍` : "열대 저압부 · 태풍 아님";
        hudSub.textContent = roomy ? `${trend} · ${reason}` : trend;
        hud.dataset.time = level >= 4 ? "sunset" : "day";
      }

      /* ---- 이름표 ---- */
      const { width, height } = size;
      const show = !isZoomedOut(controls, 1.5);
      labels.eye.el.textContent = clarity < 0.3 ? "눈이 구름에 가려 흐려요" : !cut ? "태풍의 눈" : roomy ? "눈: 공기가 내려와 맑아요" : "눈: 맑아요";
      labels.eye.place(anchor.set(0, wallH + 0.7, 0), camera, width, height, show, -46);
      labels.wall.place(anchor.set(eyeR * 1.5, wallH, eyeR * 0.6), camera, width, height, show && roomy && !cut && clarity > 0.3, 34);
      labels.bands.place(anchor.set(-R * 0.62, 0.8, R * 0.42), camera, width, height, show && roomy && !cut);
      const mid = arrows[roomy ? 0 : 1].userData.mid;
      labels.wind.el.textContent = roomy ? "↺ 시계 반대 방향으로 빨려 들어가요" : "↺ 시계 반대 방향";
      // 좁은 화면에서는 정보판에 가리지 않게 왼쪽 화살표 안쪽에 둔다
      labels.wind.place(anchor.copy(mid).multiplyScalar(roomy ? 1 : 0.72).setY(1.2), camera, width, height, show && !cut);
      labels.sea.el.textContent = `바닷물 ${seaC.toFixed(1)}°C`;
      labels.sea.place(roomy ? anchor.set(R, 0.2, R * 0.35) : anchor.set(-R * 0.55, 0.2, R * 0.75), camera, width, height, show && !cut);
      labels.in.el.textContent = roomy ? "따뜻하고 습한 공기가 빨려 들어와요" : "따뜻하고 습한 공기";
      labels.in.place(anchor.set(R * (roomy ? 0.62 : 0.4), -0.25, 0.3), camera, width, height, show && cut);
      labels.up.el.textContent = roomy ? "솟아오르며 구름이 돼요" : "솟아올라 구름으로";
      labels.up.place(anchor.set(-(eyeR * 1.3 + 0.2 * wallH) - 1.6, wallH * 0.5, 0.3), camera, width, height, show && cut);
      labels.out.el.textContent = roomy ? "꼭대기에서 바깥으로 퍼져 나가요" : "위에서 퍼져 나가요";
      labels.out.place(anchor.set(R * (roomy ? 0.6 : 0.4), wallH * 0.95 + 0.6, 0.3), camera, width, height, show && cut);
    },
  };
}
