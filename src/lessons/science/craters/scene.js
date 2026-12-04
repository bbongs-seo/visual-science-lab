import * as THREE from "three";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { createEarth, createStars } from "../../../shared/three/space.js";
import { createPuffs, createSkyDome, fbm, paintTexture, seededRandom, tileNoise, useStudioLight } from "../../../shared/three/look.js";
import { burnsUpInAir, craterDiameter, EARTH_G, impactorMass, lengthText, MOON_G, tonText } from "../../../shared/impact.js";

const SUN_DIR = new THREE.Vector3(-0.9, 0.34, -0.26).normalize(); // 왼쪽 낮은 해: 구덩이마다 긴 그림자가 진다
const RINGS = 170; // 땅은 가운데(새 구덩이 자리)가 촘촘한 둥근 그물
const SPOKES = 288;
const GROUND_R = 58;
const PATH_LEN = 46; // 돌이 날아오는 길이(화면 단위)
const FLY = 1.5; // 날아오는 시간(초)
const FORM = 0.9; // 구덩이가 파이는 시간
const SETTLE = 2.4; // 흙이 내려앉기를 기다리는 시간
const LAPSE = 6.5; // 오랜 세월을 빨리 돌려 보는 시간
const BURN_Y = 3.4; // 지구에서 작은 돌이 타 버리는 높이(화면 단위)
const SLANT = 30; // 비스듬히: 땅과 30도
const EJECTA = 1600;

/** 화면에 그리는 구덩이 지름: 실제 100m~24km 를 2.6~10 칸으로 줄인다. 실제 크기는 자 막대가 알려 준다 */
const worldWidth = (d) => 2.6 * (d / 100) ** 0.25;

const ease = (t) => 1 - (1 - t) ** 3;
const smooth = THREE.MathUtils.smoothstep;

// 해가 뜨고 지는 일 없이 달과 지구의 하늘·빛·땅을 바꾼다
const LOOK = {
  moon: { sky: [0x000000, 0x020308], hemi: [0x30343c, 0x1a1a1c, 0.32], sun: 3.1, fog: null, curve: 150 },
  earth: { sky: [0x2c6cd2, 0xcfe6fa], hemi: [0xc8e2ff, 0x4a5a30, 0.95], sun: 2.4, fog: [0xc6dcf0, 34, 110], curve: 600 },
};

/* ---------------- 질감 ---------------- */

function regolithTexture() {
  const noise = tileNoise(41, 32);
  const random = seededRandom(43);
  return paintTexture("crater-regolith", {
    size: 256,
    pixel(u, v) {
      const n = fbm(noise, u * 32, v * 32, 5);
      const speck = random();
      const g = 92 + n * 92 + (speck > 0.985 ? 46 : speck < 0.02 ? -30 : 0);
      return [g, g * 0.99, g * 0.96];
    },
  });
}

function fieldTexture() {
  // 무늬가 이어 붙도록 노이즈 주기(8, 32)의 배수로만 잰다
  const patches = tileNoise(47, 8);
  const grain = tileNoise(48, 32);
  const random = seededRandom(53);
  return paintTexture("crater-fields", {
    size: 256,
    repeat: 0.14, // 들판·숲 무늬는 크게 (달 흙보다 7배쯤 큰 무늬)
    pixel(u, v) {
      const forest = smooth(fbm(patches, u * 8, v * 8, 3), 0.45, 0.6);
      const dry = smooth(fbm(patches, u * 8 + 3.5, v * 8 + 5.5, 3), 0.58, 0.7);
      const fine = fbm(grain, u * 32, v * 32, 3);
      let rgb = [122 + fine * 44, 158 + fine * 40, 76 + fine * 24];
      rgb = rgb.map((c, i) => c + ([58, 100, 48][i] - c) * forest);
      rgb = rgb.map((c, i) => c + ([156, 138, 96][i] - c) * dry * 0.7);
      const s = (random() - 0.5) * 14;
      return rgb.map((c) => c + s);
    },
  });
}

/** 가장자리가 부드러운 빛 점: 번쩍임·흙 알갱이·불꽃에 함께 쓴다 */
function glowTexture() {
  return paintTexture("crater-glow", {
    size: 128,
    paint(ctx, size) {
      const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.25, "rgba(255,255,255,0.6)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    },
  });
}

/* ---------------- 새 구덩이 둘레의 밝은 흙과 줄무늬(광조) ---------------- */

const RAY_GLSL = /* glsl */ `
  uniform vec3 uCrater;
  uniform float uFresh;
  uniform vec2 uSlant;
  uniform float uEarth;
  varying vec2 vGround;
  float rayHash(float i) { return fract(sin(i * 127.1 + 17.3) * 43758.5453); }
  float rayNoise(float t, float n) {
    float i = floor(t);
    float f = fract(t);
    f = f * f * (3.0 - 2.0 * f);
    return mix(rayHash(mod(i, n)), rayHash(mod(i + 1.0, n)), f);
  }
  vec3 ejecta(vec3 base) {
    if (uFresh <= 0.001 || uCrater.z <= 0.0) return base;
    vec2 d = vGround - uCrater.xy;
    float dist = length(d);
    float q = dist / uCrater.z;
    if (q > 10.0) return base;
    float a = atan(d.y, d.x) / 6.2831853 + 0.5;
    // 비스듬히 떨어지면 나아가던 쪽(uSlant)으로 흙이 조금 더 멀리 튄다. 구덩이 모양은 그대로 둥글다
    float bias = 1.0 + 0.45 * (dist > 0.0 ? dot(d, uSlant) / dist : 0.0);
    // 줄무늬는 가늘고 몇 가닥만 길다. 줄을 따라 밝기가 얼룩덜룩하다
    float rays = clamp(pow(rayNoise(a * 40.0, 40.0), 14.0) * 1.5 + pow(rayNoise(a * 97.0 + 7.0, 97.0), 18.0), 0.0, 1.0);
    rays *= 0.45 + 0.55 * rayNoise(a * 260.0 + q * 1.3, 260.0);
    float reach = (2.0 + 4.0 * pow(rayNoise(a * 40.0 + 3.0, 40.0), 2.0)) * bias;
    float rayMask = smoothstep(0.95, 1.3, q) * (1.0 - smoothstep(reach * 0.3, reach, q));
    float edge = 1.6 + 0.5 * rayNoise(a * 31.0 + 5.0, 31.0);
    float blanket = smoothstep(0.8, 1.0, q) * (1.0 - smoothstep(1.0, edge * bias, q)) * (0.6 + 0.4 * rayNoise(a * 90.0, 90.0));
    float inside = 1.0 - smoothstep(0.85, 1.0, q);
    float bright = uFresh * (0.75 * blanket + 0.85 * rays * rayMask + 0.25 * inside);
    float soil = uFresh * (0.85 * blanket + 0.9 * inside + 0.3 * rays * rayMask);
    vec3 moon = mix(base, vec3(1.0, 0.99, 0.96), clamp(bright, 0.0, 0.85));
    vec3 earth = mix(base, vec3(0.5, 0.39, 0.28), clamp(soil, 0.0, 0.9));
    return mix(moon, earth, uEarth);
  }
`;

/* ---------------- 땅 ---------------- */

/** 가운데가 촘촘하고 바깥이 성긴 둥근 그물. 둥근 구덩이와 줄무늬가 매끄럽게 그려진다 */
function createGroundGeometry() {
  const count = (RINGS + 1) * SPOKES;
  const position = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const radii = new Float32Array(RINGS + 1);
  for (let k = 0; k <= RINGS; k += 1) {
    radii[k] = GROUND_R * (k / RINGS) ** 1.5;
    for (let j = 0; j < SPOKES; j += 1) {
      const a = (j / SPOKES) * Math.PI * 2;
      const i = k * SPOKES + j;
      position[i * 3] = Math.cos(a) * radii[k];
      position[i * 3 + 2] = Math.sin(a) * radii[k];
      uv[i * 2] = position[i * 3] / 3;
      uv[i * 2 + 1] = position[i * 3 + 2] / 3;
    }
  }
  const index = [];
  for (let k = 0; k < RINGS; k += 1) {
    for (let j = 0; j < SPOKES; j += 1) {
      const a = k * SPOKES + j;
      const b = (k + 1) * SPOKES + j;
      const c = (k + 1) * SPOKES + ((j + 1) % SPOKES);
      const d = k * SPOKES + ((j + 1) % SPOKES);
      index.push(a, c, b, a, d, c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), GROUND_R + 5);
  return { geometry, radii };
}

/** 오래된 구덩이가 겹겹이 있는 달 땅(또는 구덩이가 지워진 지구 땅)의 높이 */
function createBase(world) {
  const moon = world === "moon";
  const noise = tileNoise(moon ? 17 : 23, 64);
  const random = seededRandom(moon ? 29 : 31);
  const look = LOOK[world];
  const craters = [];
  if (moon) {
    for (let i = 0; i < 190; i += 1) {
      const r = 0.16 * 24 ** (random() ** 2.4); // 작은 구덩이는 많고 큰 구덩이는 드물다
      const angle = random() * Math.PI * 2;
      const dist = Math.sqrt(random()) * 50;
      const age = random(); // 오래될수록 가장자리가 닳아 얕고 부드럽다
      craters.push({ x: Math.cos(angle) * dist, z: Math.sin(angle) * dist, r, depth: 0.2 - age * 0.13, rim: 0.16 + age * 0.22 });
    }
    craters.push(OLD_CRATER);
  }
  const hills = moon ? 1.3 : 2.2;
  const smoothH = (x, z) => hills * (fbm(noise, x * 0.022 + 5, z * 0.022 + 5, 4) - 0.5) * 2 - (x * x + z * z) / (2 * look.curve);
  const full = (x, z) => {
    let h = smoothH(x, z) + (fbm(noise, x * 0.4 + 11, z * 0.4 + 11, 3) - 0.5) * (moon ? 0.12 : 0.18);
    for (const c of craters) {
      const dx = x - c.x;
      const dz = z - c.z;
      if (Math.abs(dx) > c.r * 1.8 || Math.abs(dz) > c.r * 1.8) continue;
      const q = Math.sqrt(dx * dx + dz * dz) / c.r;
      if (q > 1.8) continue;
      const bowl = q < 1 ? -c.depth * 2 * c.r * (1 - q * q) ** 1.2 : 0;
      h += bowl + c.depth * c.r * 0.32 * Math.exp(-(((q - 1) / c.rim) ** 2));
    }
    return h;
  };
  const shade = (x, z) =>
    moon ? 0.8 + 0.3 * fbm(noise, x * 0.03 + 40, z * 0.03 + 40, 4) : 0.84 + 0.3 * fbm(noise, x * 0.05 + 40, z * 0.05 + 40, 3);
  return { smooth: smoothH, full, shade };
}

const OLD_CRATER = { x: -12, z: -9, r: 3.8, depth: 0.12, rim: 0.3 };

/* ---------------- 장면 ---------------- */

export function createScene({ canvas, overlay, complete, signal }) {
  const scene = new THREE.Scene();
  useStudioLight(scene, 0.12);
  const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 600);
  const controls = createOrbitControls(camera, canvas, { minDistance: 4, maxDistance: 46 });
  controls.maxPolarAngle = Math.PI / 2 - 0.1;
  controls.maxTargetRadius = 12;
  const framing = { direction: new THREE.Vector3(0, 0.42, 1).normalize(), wideTargetX: 0, narrowTargetX: 0, wideDistance: 14, narrowDistance: 22, targetY: 0 };
  // 지구에서는 하늘에서 타 버리는 별똥별이 보이도록 고개를 조금 든다
  const fitFraming = (w) => {
    const earthView = world === "earth";
    framing.direction.set(0, earthView ? 0.2 : 0.42, 1).normalize();
    framing.wideDistance = 5.5 + w * 1.4;
    framing.narrowDistance = (5.5 + w * 1.4) * 1.6;
    framing.targetY = earthView ? 2 : -w * 0.04; // 달에서는 구덩이를 조금 위로 올려 앞쪽 자 막대가 보이게 한다
    framing.narrowTargetY = earthView ? 2.6 : w * 0.4; // 휴대폰에서는 위쪽 안내판이 커서 구덩이를 화면 아래쪽으로 내린다
  };


  const sky = createSkyDome({ top: 0, horizon: 0, sunDir: SUN_DIR.toArray(), sunSize: 0.0012, sunGlow: 0.25 });
  scene.add(sky);
  const stars = createStars(71, 1100);
  stars.scale.setScalar(2.8);
  scene.add(stars);

  // 하늘에 뜬 지구: 해가 비추는 쪽만 밝다. 아주 멀어서 카메라가 움직여도 늘 같은 쪽에 보인다(달에서 본 크기 약 2도)
  const EARTH_DIR = new THREE.Vector3(-0.26, -0.085, -1).normalize();
  const earth = createEarth(5, SUN_DIR);
  const earthGroup = new THREE.Group();
  earthGroup.add(earth.mesh, earth.atmosphere);
  earth.mesh.rotation.y = 2.2;
  earth.mesh.userData.body = {
    id: "earth",
    title: "🌍 달 하늘의 지구",
    text: "달의 앞면에서 보면 지구는 하늘의 거의 같은 자리에 떠 있어요. 지구를 향한 이 앞면에만 지름 1km 넘는 구덩이가 30만 개쯤 있어요.",
  };
  scene.add(earthGroup);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x202020, 0.3);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff8ee, 3);
  sun.position.copy(SUN_DIR).multiplyScalar(70);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 150 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.06;
  scene.add(sun, sun.target);

  /* ---- 땅 ---- */
  const { geometry: groundGeometry, radii } = createGroundGeometry();
  const vertexCount = (RINGS + 1) * SPOKES;
  const pos = groundGeometry.attributes.position;
  const nor = groundGeometry.attributes.normal;
  const col = groundGeometry.attributes.color;
  const baseFull = new Float32Array(vertexCount);
  const baseSmooth = new Float32Array(vertexCount);
  const rayUniforms = {
    uCrater: { value: new THREE.Vector3() },
    uFresh: { value: 0 },
    uSlant: { value: new THREE.Vector2() },
    uEarth: { value: 0 },
  };
  const groundMaterial = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, vertexColors: true });
  groundMaterial.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, rayUniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vGround;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGround = position.xz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${RAY_GLSL}`)
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = ejecta(diffuseColor.rgb);");
  };
  groundMaterial.customProgramCacheKey = () => "crater-ground";
  const ground = new THREE.Mesh(groundGeometry, groundMaterial);
  ground.castShadow = ground.receiveShadow = true;
  scene.add(ground);
  const textures = { moon: regolithTexture(), earth: fieldTexture() };

  /** 그물 꼭짓점(k 번째 고리, j 번째 살) 의 법선을 이웃 꼭짓점 높이로 구한다. 바꾼 고리까지만 다시 잰다 */
  const ta = new THREE.Vector3();
  const tr = new THREE.Vector3();
  const nv = new THREE.Vector3();
  function updateNormals(kMax) {
    const p = pos.array;
    for (let k = 0; k <= Math.min(kMax, RINGS); k += 1) {
      const k0 = Math.max(k - 1, 0);
      const k1 = Math.min(k + 1, RINGS);
      for (let j = 0; j < SPOKES; j += 1) {
        const jm = (j + SPOKES - 1) % SPOKES;
        const jp = (j + 1) % SPOKES;
        const i = (k * SPOKES + j) * 3;
        if (k === 0) {
          nor.array[i] = 0;
          nor.array[i + 1] = 1;
          nor.array[i + 2] = 0;
          continue;
        }
        const a = (k1 * SPOKES + j) * 3;
        const b = (k0 * SPOKES + j) * 3;
        const c = (k * SPOKES + jp) * 3;
        const d = (k * SPOKES + jm) * 3;
        tr.set(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]);
        ta.set(p[c] - p[d], p[c + 1] - p[d + 1], p[c + 2] - p[d + 2]);
        nv.crossVectors(ta, tr).normalize();
        if (nv.y < 0) nv.negate();
        nor.array[i] = nv.x;
        nor.array[i + 1] = nv.y;
        nor.array[i + 2] = nv.z;
      }
    }
    // 가운데 한 점은 첫 고리의 평균
    let sx = 0;
    let sy = 0;
    let sz = 0;
    for (let j = 0; j < SPOKES; j += 1) {
      sx += nor.array[(SPOKES + j) * 3];
      sy += nor.array[(SPOKES + j) * 3 + 1];
      sz += nor.array[(SPOKES + j) * 3 + 2];
    }
    nv.set(sx, sy, sz).normalize();
    for (let j = 0; j < SPOKES; j += 1) {
      nor.array[j * 3] = nv.x;
      nor.array[j * 3 + 1] = nv.y;
      nor.array[j * 3 + 2] = nv.z;
    }
    nor.needsUpdate = true;
  }

  /** 지금 구덩이 반지름 r 까지 들어가는 마지막 고리 번호 */
  const ringAt = (r) => {
    let k = 0;
    while (k < RINGS && radii[k] < r) k += 1;
    return k;
  };

  /* ---- 새 구덩이 ---- */
  // R: 화면 반지름, depth: 둑 꼭대기에서 바닥까지, rim: 둑 높이, peak: 큰 구덩이 가운데 봉우리, grow: 파인 정도, wear: 지구에서 깎인 정도
  const crater = { on: false, R: 1, depth: 0.4, rim: 0.08, flat: 0, peak: 0, grow: 0, wear: 0, rimSeed: 1 };
  let dirtyRings = 0; // 지난번 구덩이가 차지했던 고리(새로 그릴 때 함께 되돌린다)

  function craterHeight(i, x, z) {
    if (!crater.on || crater.grow <= 0) return baseFull[i];
    const g = ease(crater.grow);
    const R = crater.R * (0.3 + 0.7 * g);
    const keep = 1 - 0.88 * crater.wear;
    const dist = Math.sqrt(x * x + z * z);
    const q = dist / R;
    if (q > 4) return baseFull[i];
    const a = Math.atan2(z, x);
    const lumpy = 1 + 0.22 * Math.sin(3 * a + crater.rimSeed) * Math.sin(5 * a + crater.rimSeed * 2.3); // 둑이 고르지 않다
    const rimFlat = crater.rim * g * keep;
    const rim = rimFlat * lumpy;
    const depth = crater.depth * (0.4 + 0.6 * g) * keep;
    // 큰 구덩이는 바닥이 평평하고 가운데 봉우리가 솟는다
    const f = crater.flat > 0 ? smooth(q, crater.flat, 1) : q;
    const inside = rimFlat + (rim - rimFlat) * q * q - depth * (1 - f * f) + crater.peak * depth * Math.exp(-((q / 0.14) ** 2));
    const outside = rim * Math.min(1, q ** -3);
    // 둑 바로 바깥의 오래된 작은 구덩이는 쏟아진 흙에 묻힌다
    const buried = g * (1 - smooth(q, 1.1, 2.2));
    const around = baseFull[i] + (baseSmooth[i] - baseFull[i]) * buried;
    const w = 1 - smooth(q, 0.9, 1.06);
    return (baseSmooth[i] + inside) * w + (around + outside) * (1 - w);
  }

  function writeHeights(kMax) {
    const k = Math.min(Math.max(kMax, dirtyRings), RINGS);
    for (let i = 0, n = (k + 1) * SPOKES; i < n; i += 1) {
      pos.array[i * 3 + 1] = craterHeight(i, pos.array[i * 3], pos.array[i * 3 + 2]);
    }
    pos.needsUpdate = true;
    updateNormals(k + 1);
    dirtyRings = kMax;
  }

  /** 땅 위 아무 곳의 높이 (자 막대·흙 알갱이가 내려앉을 자리) */
  let base = null;
  function heightAt(x, z) {
    const dist = Math.hypot(x, z);
    const k = Math.min(ringAt(dist), RINGS);
    const j = Math.round(((Math.atan2(z, x) + Math.PI * 2) % (Math.PI * 2)) / ((Math.PI * 2) / SPOKES)) % SPOKES;
    return pos.array[(k * SPOKES + j) * 3 + 1];
  }

  /* ---- 날아오는 돌 ---- */
  const rockGeometry = new THREE.IcosahedronGeometry(1, 2);
  {
    const noise = tileNoise(61, 16);
    const p = rockGeometry.attributes.position;
    for (let i = 0; i < p.count; i += 1) {
      const k = 0.78 + 0.44 * noise(p.getX(i) * 2.2 + 4, p.getY(i) * 2.2 + p.getZ(i) * 1.6 + 4);
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.85, p.getZ(i) * k);
    }
    rockGeometry.computeVertexNormals();
  }
  const rockMaterial = new THREE.MeshStandardMaterial({ color: 0x6a625a, roughness: 0.9, flatShading: true, emissive: 0xff6a1a, emissiveIntensity: 0 });
  const rock = new THREE.Mesh(rockGeometry, rockMaterial);
  rock.castShadow = true;
  rock.visible = false;
  scene.add(rock);

  const glow = glowTexture();
  const additive = (color, opacity, blending = THREE.AdditiveBlending) =>
    new THREE.SpriteMaterial({ map: glow, color, transparent: true, opacity, blending, depthWrite: false });
  /** 돌 뒤로 갈수록 옅어지는 꼬리 (아래 끝이 돌 자리) */
  const tailGeometry = (tip, base) => {
    const g = new THREE.CylinderGeometry(tip, base, 1, 16, 10, true).translate(0, 0.5, 0);
    const p = g.attributes.position;
    const c = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i += 1) c.set([1, 1, 1, (1 - p.getY(i)) ** 1.5], i * 4);
    g.setAttribute("color", new THREE.BufferAttribute(c, 4));
    return g;
  };
  // 달: 공기가 없어 불꽃 없이 날아온다 (빠르기를 보여 주는 희미한 줄만)
  const streak = new THREE.Mesh(
    tailGeometry(0.02, 0.09),
    new THREE.MeshBasicMaterial({ color: 0xdfe6f2, vertexColors: true, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  streak.visible = false;
  scene.add(streak);
  // 지구: 공기와 부딪쳐 달아오른 불덩이와 꼬리
  const fireTail = new THREE.Mesh(
    tailGeometry(0.04, 0.36),
    new THREE.MeshBasicMaterial({ color: 0xffa040, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })
  );
  fireTail.visible = false;
  scene.add(fireTail);
  // 낮 하늘은 밝아서 빛을 더하는 방식으로는 하얗게 묻힌다: 색을 덮어 그린다
  const fireCore = new THREE.Sprite(additive(0xfff2c0, 0, THREE.NormalBlending));
  const fireHalo = new THREE.Sprite(additive(0xff7a20, 0, THREE.NormalBlending));
  fireCore.renderOrder = 2;
  scene.add(fireCore, fireHalo);
  const sparks = createPuffs(260, { color: 0xffa040, size: 0.25 });
  const smoke = createPuffs(260, { color: 0x8a8a90, size: 0.5 }); // 타면서 남기는 연기 꼬리
  scene.add(sparks.points, smoke.points);

  /* ---- 부딪칠 때: 번쩍임, 충격파 고리, 흙 알갱이 ---- */
  const flash = new THREE.Sprite(additive(0xfff6e0, 0));
  scene.add(flash);
  const flashLight = new THREE.PointLight(0xffe2b0, 0, 0, 0);
  scene.add(flashLight);
  const shockRing = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1, 96).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xfff0d0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  scene.add(shockRing);
  const dustCloud = createPuffs(220, { color: 0xb8a07c, size: 1.2 });
  scene.add(dustCloud.points);

  // 흙 알갱이: 공기가 없으면 저마다 정확한 포물선을 그리며 날아가 내려앉는다
  const ej = {
    p0: new Float32Array(EJECTA * 3),
    v: new Float32Array(EJECTA * 3),
    age: new Float32Array(EJECTA).fill(99),
    land: new Float32Array(EJECTA),
    g: 10,
  };
  const ejectaGeometry = new THREE.BufferGeometry();
  ejectaGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(EJECTA * 3), 3));
  ejectaGeometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(EJECTA * 4), 4));
  const ejectaMaterial = new THREE.PointsMaterial({ size: 0.2, map: glow, vertexColors: true, transparent: true, depthWrite: false });
  const ejecta = new THREE.Points(ejectaGeometry, ejectaMaterial);
  ejecta.frustumCulled = false;
  scene.add(ejecta);
  const dustColor = new THREE.Color();

  function launchEjecta(slant, earthy) {
    const random = Math.random;
    const R = crater.R;
    ej.g = 3.2 * R;
    dustColor.setHex(earthy ? 0x8a6c4c : 0xd8d4cc);
    const c = ejectaGeometry.attributes.color.array;
    for (let i = 0; i < EJECTA; i += 1) {
      const a = random() * Math.PI * 2;
      const r0 = R * (0.15 + 0.45 * random());
      const ray = random() < 0.1; // 몇 알은 아주 멀리 날아가 줄무늬를 만든다
      let reach = R * (ray ? 3 + random() * 4 : 1 + 2.2 * random() ** 2);
      if (slant) reach *= 1 + 0.4 * Math.cos(a - drop.yaw);
      if (earthy) reach *= 0.7;
      const range = Math.max(reach - r0, 0.2);
      const up = THREE.MathUtils.degToRad(40 + random() * 12);
      const speed = Math.sqrt((range * ej.g) / Math.sin(2 * up));
      ej.p0[i * 3] = Math.cos(a) * r0;
      ej.p0[i * 3 + 1] = heightAt(0, 0) + 0.05;
      ej.p0[i * 3 + 2] = Math.sin(a) * r0;
      ej.v[i * 3] = Math.cos(a) * Math.cos(up) * speed;
      ej.v[i * 3 + 1] = Math.sin(up) * speed;
      ej.v[i * 3 + 2] = Math.sin(a) * Math.cos(up) * speed;
      ej.land[i] = (2 * Math.sin(up) * speed) / ej.g;
      ej.age[i] = -random() * 0.25; // 한꺼번에가 아니라 짧은 사이에 연달아 튀어 나간다
      const tone = 0.75 + random() * 0.35;
      c[i * 4] = dustColor.r * tone;
      c[i * 4 + 1] = dustColor.g * tone;
      c[i * 4 + 2] = dustColor.b * tone;
    }
    ejectaMaterial.size = 0.04 * R + 0.03;
  }

  function stepEjecta(step) {
    const p = ejectaGeometry.attributes.position.array;
    const c = ejectaGeometry.attributes.color.array;
    for (let i = 0; i < EJECTA; i += 1) {
      ej.age[i] += step;
      const t = Math.min(Math.max(ej.age[i], 0), ej.land[i]);
      p[i * 3] = ej.p0[i * 3] + ej.v[i * 3] * t;
      p[i * 3 + 1] = ej.p0[i * 3 + 1] + ej.v[i * 3 + 1] * t - 0.5 * ej.g * t * t;
      p[i * 3 + 2] = ej.p0[i * 3 + 2] + ej.v[i * 3 + 2] * t;
      const after = ej.age[i] - ej.land[i];
      c[i * 4 + 3] = ej.age[i] < 0 ? 0 : after < 0 ? 1 : Math.max(0, 1 - after / 0.5);
    }
    ejectaGeometry.attributes.position.needsUpdate = true;
    ejectaGeometry.attributes.color.needsUpdate = true;
  }

  /* ---- 자 막대: 구덩이 앞에 놓아 실제 크기를 잰다 ---- */
  const ruler = new THREE.Group();
  // 밝은 흙 위에서도 보이게 노랑·검정 줄무늬 자
  const rulerMaterials = [new THREE.MeshStandardMaterial({ color: 0xffc53d, roughness: 0.45, emissive: 0x6a4a00, emissiveIntensity: 0.4 }), new THREE.MeshStandardMaterial({ color: 0x1c1e24, roughness: 0.5 })];
  const segments = [0, 1, 2, 3].map((s) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.03, 0.12), rulerMaterials[s % 2]);
    m.castShadow = true;
    ruler.add(m);
    return m;
  });
  const ticks = [0, 1].map(() => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.12), rulerMaterials[1]);
    ruler.add(m);
    return m;
  });
  ruler.visible = false;
  scene.add(ruler);

  /** 구덩이 지름의 절반쯤 되는 딱 떨어지는 길이 */
  function niceLength(d) {
    const options = [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];
    let best = options[0];
    for (const o of options) if (o <= d * 0.62) best = o;
    return best;
  }

  function placeRuler(mpu, d) {
    const meters = niceLength(d);
    const len = meters / mpu;
    const thick = 0.6 + crater.R * 0.12; // 굵기 배율
    segments.forEach((m, s) => {
      m.scale.set(len / 4 / 0.25, thick, thick);
      m.position.set(-len / 2 + (len / 4) * (s + 0.5), 0, 0);
    });
    ticks.forEach((m, s) => {
      m.scale.setScalar(thick);
      m.position.set((s ? 1 : -1) * len / 2, thick * 0.05, 0);
    });
    const z = crater.R * 1.3 + 0.35;
    let y = -Infinity;
    for (let s = 0; s <= 6; s += 1) y = Math.max(y, heightAt(-len / 2 + (len * s) / 6, z));
    ruler.position.set(0, y + thick * 0.03, z);
    labels.ruler.el.textContent = lengthText(meters);
  }

  /* ---- 눌러 보는 곳 ---- */
  const touch = (radius, body) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.6, 32), new THREE.MeshBasicMaterial());
    m.visible = false;
    m.userData.body = body;
    scene.add(m);
    return m;
  };
  const freshTouch = touch(1, {
    id: "fresh",
    title: "💥 새 구덩이",
    text: "가운데가 우묵하게 파이고 가장자리는 둑처럼 솟았어요. 둑 바깥에는 튀어 나간 흙이 쌓였고, 아주 멀리 날아간 흙은 밝은 줄무늬(광조)를 남겨요. 아주 큰 구덩이는 바닥이 평평하고 가운데에 봉우리가 솟아요.",
  });
  const oldTouch = touch(OLD_CRATER.r, {
    id: "old",
    title: "🌑 오래된 구덩이",
    text: "수억 년보다 더 전에 생긴 구덩이예요. 바람이나 비는 없지만 아주 작은 돌 부스러기가 끊임없이 떨어져 가장자리가 아주 천천히 둥글게 닳았어요. 그 위에 새 구덩이가 또 겹쳐 생겼어요.",
  });
  oldTouch.position.set(OLD_CRATER.x, 0, OLD_CRATER.z);
  const pickTargets = [];

  /* ---- 이름표와 정보판 ---- */
  const labels = {
    rock: createLabel(overlay, "", "warm"),
    ruler: createLabel(overlay, "", "season"),
    meteor: createLabel(overlay, "불덩이 별똥별(화구)", "day"),
    old: createLabel(overlay, "오래된 구덩이", "low"),
  };

  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  const btn = "min-height:38px;padding:4px 6px;font-size:14px;white-space:nowrap";
  hud.innerHTML = `
    <p class="hud__place"></p>
    <div class="hud__actions" style="margin-bottom:6px">
      <button type="button" class="hud__btn" data-act="angle" style="${btn}"></button>
      <button type="button" class="hud__btn" data-act="world" style="${btn}"></button>
    </div>
    <div class="hud__actions" style="margin-top:0">
      <button type="button" class="hud__btn" data-act="drop" style="${btn}">☄️ 한 번 더 떨어뜨리기</button>
    </div>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const hudPlace = hud.querySelector(".hud__place");
  const hudValue = hud.querySelector(".hud__value");
  const hudSub = hud.querySelector(".hud__sub");
  const angleButton = hud.querySelector('[data-act="angle"]');
  const worldButton = hud.querySelector('[data-act="world"]');

  /* ---- 상태 ---- */
  let world = null;
  let slanted = false;
  let size = 10; // 돌 지름(m)
  let shownSlider = null;
  let waitDrop = 0.8; // 막대를 멈춘 뒤 이만큼 지나면 떨어뜨린다
  let mpu = 100; // 화면 한 칸이 실제 몇 m 인지
  // 지금 떨어지는 돌: t 는 출발 뒤 흐른 시간
  const drop = { active: false, t: 0, size: 10, rockScale: 1, angle: 90, burn: false, d: 0, w: 0, start: new THREE.Vector3(), end: new THREE.Vector3(), dir: new THREE.Vector3(), yaw: 0, formed: false, lapseShown: "" };
  const glide = { t: 1, fromPos: new THREE.Vector3(), fromTarget: new THREE.Vector3(), toPos: new THREE.Vector3(), toTarget: new THREE.Vector3() };
  controls.addEventListener("start", () => (glide.t = 1));
  const view = { width: 0, height: 0 };
  const anchor = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  function setWorld(id) {
    world = id;
    const look = LOOK[id];
    const moon = id === "moon";
    base = createBase(id);
    for (let i = 0; i < vertexCount; i += 1) {
      const x = pos.array[i * 3];
      const z = pos.array[i * 3 + 2];
      baseFull[i] = base.full(x, z);
      baseSmooth[i] = base.smooth(x, z);
      const s = base.shade(x, z);
      col.array[i * 3] = col.array[i * 3 + 1] = col.array[i * 3 + 2] = s;
    }
    col.needsUpdate = true;
    // 달 땅은 둥글게 휘고 언덕도 있다: 실제 땅 높이에 맞춰 놓아야 눌린다
    oldTouch.position.y = base.full(OLD_CRATER.x, OLD_CRATER.z);
    crater.on = false;
    dirtyRings = RINGS;
    writeHeights(RINGS);
    rayUniforms.uFresh.value = 0;
    rayUniforms.uEarth.value = moon ? 0 : 1;
    groundMaterial.map = textures[id];
    groundMaterial.needsUpdate = true;

    const u = sky.userData.uniforms;
    u.top.value.setHex(look.sky[0]);
    u.horizon.value.setHex(look.sky[1]);
    u.bottom.value.setHex(look.fog ? look.fog[0] : look.sky[1]);
    u.sunSize.value = moon ? 0.0012 : 0.0016;
    u.sunGlow.value = moon ? 0.25 : 0.8;
    u.haze.value = moon ? 0 : 0.3;
    scene.fog = look.fog ? new THREE.Fog(...look.fog) : null;
    hemi.color.setHex(look.hemi[0]);
    hemi.groundColor.setHex(look.hemi[1]);
    hemi.intensity = look.hemi[2];
    sun.intensity = look.sun;
    stars.visible = earthGroup.visible = moon;
    ruler.visible = false;
    pickTargets.splice(0, pickTargets.length, ...(moon ? [earth.mesh, oldTouch] : [])); // 새 구덩이는 생긴 뒤에 넣는다
    hudPlace.textContent = moon ? "🌕 달 표면" : "🌍 지구의 땅";
    worldButton.textContent = moon ? "🌍 지구라면?" : "🌕 달로";
    hud.dataset.time = moon ? "day" : "sunset";
  }

  function startDrop() {
    waitDrop = Infinity;
    drop.active = true;
    drop.t = 0;
    drop.size = size;
    drop.angle = slanted ? SLANT : 90;
    drop.burn = world === "earth" && burnsUpInAir(size);
    drop.formed = false;
    drop.lapseShown = "";
    drop.d = craterDiameter(size, { gravity: world === "moon" ? MOON_G : EARTH_G, angle: drop.angle });
    drop.w = worldWidth(drop.d);
    const angle = THREE.MathUtils.degToRad(drop.angle);
    // 넓은 화면에서는 왼쪽 위에서 오른쪽 아래로 날아온다. 세로로 긴 화면은 옆이 좁아 뒤쪽 하늘에서 비스듬히 다가온다
    drop.yaw = view.width && view.width < view.height ? Math.PI / 3 : 0;
    drop.dir.set(Math.cos(angle) * Math.cos(drop.yaw), -Math.sin(angle), Math.cos(angle) * Math.sin(drop.yaw));
    drop.end.set(0, heightAt(0, 0), 0);
    drop.start.copy(drop.end).addScaledVector(drop.dir, -PATH_LEN);
    // 돌은 실제 크기 비율로 그리면 점처럼 작아서 조금 크게 그린다 (이름표가 실제 크기를 알려 준다)
    drop.rockScale = Math.max(size / 2 / (drop.d / drop.w), 0.16);
    rock.scale.setScalar(drop.rockScale);
    rock.visible = true;
    rockMaterial.emissiveIntensity = 0;
    labels.rock.el.textContent = `돌 ${lengthText(size)}`;
    streak.visible = world === "moon";
    fireTail.visible = world === "earth";
    hudValue.innerHTML = `돌 지름 ${lengthText(size)} · ${tonText(impactorMass(size))}`;
    hudSub.textContent =
      world === "moon" ? "공기가 없어 불타지 않고 초속 20km로 그대로 날아와요" : "공기와 세게 부딪쳐 뜨겁게 달아올라요";
    // 새 구덩이 크기에 맞춰 카메라가 물러나거나 다가간다
    fitFraming(drop.w);
    moveCamera();
  }

  function moveCamera() {
    if (!view.width) return;
    glide.fromPos.copy(camera.position);
    glide.fromTarget.copy(controls.target);
    applyResponsiveFraming(camera, controls, view.width, view.height, framing);
    glide.toPos.copy(camera.position);
    glide.toTarget.copy(controls.target);
    camera.position.copy(glide.fromPos);
    controls.target.copy(glide.fromTarget);
    glide.t = 0;
  }

  function impact() {
    const d = drop.d;
    mpu = d / drop.w;
    crater.on = true;
    crater.R = drop.w / 2;
    crater.grow = 0;
    crater.wear = 0;
    crater.rimSeed = Math.random() * 6;
    // 지름에 견준 깊이와 둑 높이는 실제 비율 그대로: 작은 구덩이는 지름의 1/5 깊이, 큰 구덩이는 얕고 봉우리가 있다
    const complexAt = world === "moon" ? 15000 : 3500;
    const complex = smooth(d, complexAt * 0.8, complexAt * 1.6);
    crater.depth = drop.w * THREE.MathUtils.lerp(0.2, 0.11, complex);
    crater.rim = drop.w * 0.036;
    crater.flat = complex * 0.55;
    crater.peak = complex * 0.3;
    rayUniforms.uCrater.value.set(0, 0, crater.R);
    rayUniforms.uFresh.value = 0;
    if (drop.angle < 90) rayUniforms.uSlant.value.set(Math.cos(drop.yaw), Math.sin(drop.yaw));
    else rayUniforms.uSlant.value.set(0, 0);
    freshTouch.scale.set(crater.R, 1, crater.R);
    freshTouch.position.y = heightAt(0, 0);
    if (!pickTargets.includes(freshTouch)) pickTargets.push(freshTouch);

    rock.visible = streak.visible = fireTail.visible = false;
    fireCore.material.opacity = fireHalo.material.opacity = 0;
    launchEjecta(drop.angle < 90, world === "earth");
    shockRing.position.set(0, drop.end.y + 0.05, 0);
    flash.position.set(0, drop.end.y + crater.R * 0.2, 0);
    flashLight.position.set(0, drop.end.y + crater.R * 0.6, 0);
    if (world === "earth") {
      dustCloud.burst(drop.end, 120, () => {
        const a = Math.random() * Math.PI * 2;
        const s = crater.R * (0.6 + Math.random() * 1.4);
        return [Math.cos(a) * s, crater.R * (0.4 + Math.random() * 1.2), Math.sin(a) * s];
      }, 3.2, crater.R * 0.9);
    }
    ruler.visible = false;
  }

  function describeCrater() {
    const ratio = Math.round(drop.d / drop.size);
    hudValue.innerHTML = `구덩이 지름 ${lengthText(drop.d)}<br>돌(${lengthText(drop.size)})보다 ${ratio}배 넓어요`;
  }

  /** 오랜 세월을 빨리 돌려 볼 때 보여 줄 글: 달은 그대로, 지구는 깎이고 메워진다 */
  const LAPSE_TEXT = {
    moon: [
      [0, "⏳ 1만 년 뒤: 그대로예요"],
      [0.3, "⏳ 100만 년 뒤: 그대로예요"],
      [0.55, "⏳ 1억 년 뒤: 거의 그대로예요"],
      [0.8, "⏳ 10억 년 뒤: 줄무늬가 흐려지고 둑도 조금 닳았어요"],
    ],
    earth: [
      [0, "⏳ 1만 년 뒤: 비바람이 둑을 깎아요"],
      [0.3, "⏳ 10만 년 뒤: 빗물이 고여 호수가 돼요"],
      [0.55, "⏳ 100만 년 뒤: 흙이 메우고 풀과 나무가 덮어요"],
      [0.8, "⏳ 1000만 년 뒤: 거의 알아볼 수 없어요"],
    ],
  };

  // 지구의 오래된 구덩이에 고이는 호수
  const lake = new THREE.Mesh(
    new THREE.CircleGeometry(1, 72).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x2c6c9c, roughness: 0.12, metalness: 0.2, transparent: true, opacity: 0.85 })
  );
  lake.visible = false;
  scene.add(lake);

  function updateDrop(step) {
    if (!drop.active) return;
    drop.t += step;
    const t = drop.t;

    if (!drop.formed) {
      // 날아오는 중: 지구에서 작은 돌은 BURN_Y 높이에서 다 타 버린다
      const burnAt = drop.burn ? (drop.start.y - BURN_Y) / (drop.start.y - drop.end.y) : 1;
      const p = Math.min(t / FLY, burnAt);
      rock.position.copy(drop.start).lerp(drop.end, p);
      rock.rotation.x += step * 3;
      rock.rotation.z += step * 2;
      const back = -1;
      if (world === "moon") {
        streak.position.copy(rock.position);
        streak.quaternion.setFromUnitVectors(up, anchor.copy(drop.dir).multiplyScalar(back));
        streak.scale.set(rock.scale.x * 3, 3 + rock.scale.x * 6, rock.scale.x * 3);
      } else {
        const heat = smooth(p, 0.05, 0.4);
        rockMaterial.emissiveIntensity = heat * 2.5;
        fireTail.position.copy(rock.position);
        fireTail.quaternion.setFromUnitVectors(up, anchor.copy(drop.dir).multiplyScalar(back));
        const tail = 2 + heat * 10;
        fireTail.scale.set(rock.scale.x * 1.6, tail, rock.scale.x * 1.6);
        fireTail.material.opacity = heat * 0.8;
        fireCore.position.copy(rock.position);
        fireHalo.position.copy(rock.position);
        fireCore.scale.setScalar(rock.scale.x * 4 + heat * 0.5);
        fireHalo.scale.setScalar(rock.scale.x * 8 + heat * 1.6);
        fireCore.material.opacity = heat;
        fireHalo.material.opacity = heat * 0.75;
        if (heat > 0.1 && step > 0) {
          sparks.burst(rock.position, 3, sparkSpeed, 0.6);
          smoke.burst(rock.position, 2, sparkSpeed, 2.2, 1 + heat);
        }
      }

      if (drop.burn && t / FLY >= burnAt) {
        // 다 타 버리는 순간: 한 번 번쩍이고 사라진다
        const after = t - FLY * burnAt;
        const fade = Math.max(0, 1 - after / 0.9);
        rock.scale.setScalar(drop.rockScale * fade);
        fireCore.scale.setScalar(2 + (1 - fade) * 3);
        fireCore.material.opacity = fade;
        fireHalo.material.opacity = fade * 0.7;
        fireTail.material.opacity = fade * 0.5;
        if (after > 0.9) {
          rock.visible = fireTail.visible = false;
          drop.active = false;
          // 수십 m 돌은 조용히 타지 않고 공기에 부딪쳐 하늘에서 터진다
          hudValue.innerHTML = drop.size < 20 ? "하늘에서 부서지며 터졌어요!" : "하늘에서 크게 터졌어요!";
          hudSub.textContent =
            drop.size < 20
              ? "땅에 구덩이는 생기지 않아요. 공기가 지구를 지켜 줘요"
              : "구덩이는 없지만 충격파가 땅까지 닿아요";
          complete("meteor");
        }
        return;
      }
      if (t >= FLY) {
        drop.formed = true;
        impact();
      }
      return;
    }

    // 부딪친 뒤
    const since = t - FLY;
    crater.grow = Math.min(since / FORM, 1);
    const growing = since <= FORM + 0.05;
    const f = Math.max(0, 1 - since / 0.55);
    flash.scale.setScalar(crater.R * (1.5 + since * 8));
    flash.material.opacity = f;
    flashLight.intensity = f * f * 14 * crater.R;
    shockRing.scale.setScalar(crater.R * (0.6 + since * 4));
    shockRing.material.opacity = Math.max(0, 0.8 - since * 1.2);
    rayUniforms.uFresh.value = smooth(since, 0.4, 1.8);

    let lapse = 0;
    if (since > FORM + SETTLE) lapse = Math.min((since - FORM - SETTLE) / LAPSE, 1);
    if (world === "earth") {
      crater.wear = smooth(lapse, 0.05, 1) * 0.92;
      rayUniforms.uFresh.value *= 1 - smooth(lapse, 0.1, 0.7);
      const fill = smooth(lapse, 0.2, 0.4);
      lake.visible = fill > 0;
      const floorY = heightAt(0, 0);
      lake.position.set(0, floorY + crater.depth * (1 - 0.88 * crater.wear) * 0.25 * fill, 0);
      lake.scale.setScalar(crater.R * (0.35 + 0.25 * fill) * (1 - 0.4 * smooth(lapse, 0.7, 1)));
    } else {
      rayUniforms.uFresh.value *= 1 - 0.45 * smooth(lapse, 0.8, 1);
    }
    if (growing || (world === "earth" && lapse > 0 && lapse < 1)) writeHeights(ringAt(crater.R * 4) + 1);

    if (since >= FORM && !ruler.visible) {
      describeCrater();
      placeRuler(mpu, drop.d);
      ruler.visible = true;
      hudSub.textContent = world === "moon" ? "공기가 없어 흙이 포물선을 그리며 날아가요" : "흙먼지가 공기 속에 오래 떠 있어요";
      if (drop.d > 1000) complete("big");
      if (drop.angle < 90) complete("slant");
    }
    if (lapse > 0) {
      const list = LAPSE_TEXT[world];
      let text = list[0][1];
      for (const [at, s] of list) if (lapse >= at) text = s;
      if (text !== drop.lapseShown) {
        drop.lapseShown = text;
        hudSub.textContent = text;
        if (world === "earth") placeRuler(mpu, drop.d);
      }
    }
    if (lapse >= 1) drop.active = false;
  }

  const sparkSpeed = () => [(Math.random() - 0.5) * 0.8, (Math.random() - 0.3) * 0.8, (Math.random() - 0.5) * 0.8];

  function setAngle(on) {
    slanted = on;
    angleButton.textContent = on ? "⬇️ 똑바로" : "↘️ 비스듬히";
  }

  angleButton.addEventListener(
    "click",
    () => {
      setAngle(!slanted);
      startDrop();
    },
    { signal }
  );
  worldButton.addEventListener(
    "click",
    () => {
      setWorld(world === "moon" ? "earth" : "moon");
      lake.visible = false;
      startDrop();
    },
    { signal }
  );
  hud.querySelector('[data-act="drop"]').addEventListener("click", startDrop, { signal });

  setAngle(false);
  setWorld("moon");

  return {
    scene,
    camera,
    controls,
    pickTargets,

    resize(width, height) {
      view.width = width;
      view.height = height;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      // 세로로 긴 휴대폰 화면에서는 옆이 좁아 지구가 잘린다: 가운데 쪽으로 당긴다
      EARTH_DIR.set(-Math.min(0.26, 0.22 * camera.aspect), -0.085, -1).normalize();
      hud.style.width = width < 560 ? "192px" : "236px";
      if (!drop.w) fitFraming(worldWidth(craterDiameter(size)));
      glide.t = 1;
      applyResponsiveFraming(camera, controls, width, height, framing);
    },

    update(dt, state) {
      const step = state.paused ? 0 : dt * state.speed;
      if (state.slider !== shownSlider) {
        shownSlider = state.slider;
        size = 10 ** state.slider;
        waitDrop = 0.45;
      }
      if (waitDrop !== Infinity) {
        waitDrop -= step;
        if (waitDrop <= 0) startDrop();
      }
      updateDrop(step);
      stepEjecta(step);
      sparks.step(step, 0, 2.5);
      smoke.step(step, -0.1, 1.5);
      dustCloud.step(step, crater.R * 0.08, 1.2);

      if (glide.t < 1) {
        glide.t = Math.min(1, glide.t + dt / 1.1);
        const e = ease(glide.t);
        camera.position.lerpVectors(glide.fromPos, glide.toPos, e);
        controls.target.lerpVectors(glide.fromTarget, glide.toTarget, e);
      }
      controls.update();
      earthGroup.position.copy(camera.position).addScaledVector(EARTH_DIR, 160);

      const { width, height } = view;
      const show = !isZoomedOut(controls, 1.8);
      const burning = drop.active && drop.burn && rock.visible && rockMaterial.emissiveIntensity > 1;
      labels.rock.place(anchor.copy(rock.position).add(up), camera, width, height, rock.visible && drop.active && !drop.formed && !burning, -14);
      labels.meteor.place(anchor.copy(rock.position), camera, width, height, burning, 34);
      labels.ruler.place(anchor.set(0, ruler.position.y, ruler.position.z + 0.2), camera, width, height, ruler.visible && show, 18);
      labels.old.place(anchor.set(OLD_CRATER.x, heightAt(OLD_CRATER.x, OLD_CRATER.z + OLD_CRATER.r) + 0.4, OLD_CRATER.z + OLD_CRATER.r), camera, width, height, world === "moon" && show && width > 520);
    },
  };
}
