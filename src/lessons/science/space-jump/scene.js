import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { createStars, loadTexture } from "../../../shared/three/space.js";
import { createPuffs, createSkyDome, fbm, paintTexture, seededRandom, tileNoise, useStudioLight } from "../../../shared/three/look.js";
import { airTime, EARTH_G, jumpHeight, JUMP_SPEED, scaleReading, WORLDS } from "../../../shared/astro.js";

const KID_KG = 30;
const REST = 1.0; // 내려앉은 뒤 다시 뛰기까지 쉬는 시간(초)
const RULER_TOP = 8;
const SUN_DIR = new THREE.Vector3(-0.55, 0.85, 0.5).normalize(); // 왼쪽 앞 높이서 비춘다: 얼굴이 밝고 그림자는 뒤로 진다

/** 세계마다 하늘·땅·빛. sky: [위, 지평선], fog: [색, 시작, 끝], hemi: [하늘빛, 땅빛, 세기], dust: 착지 먼지 색(없으면 먼지 없음) */
const LOOK = {
  pluto: {
    sky: [0x010209, 0x0b1026], sun: { size: 0.00012, glow: 0.5, haze: 0, color: 0xfff3dc, light: 1.5 },
    hemi: [0x3a4060, 0x2a2018, 0.35], stars: true, extra: "charon",
    ground: { dark: [176, 160, 146], light: [242, 236, 226], patch: [196, 140, 104] },
    terrain: { hills: 2.2, craters: 9, seed: 11 }, rocks: { count: 90, color: 0xd8cab6 }, dust: 0xe8dccb,
  },
  moon: {
    sky: [0x000003, 0x05070e], sun: { size: 0.0009, glow: 0.45, haze: 0, color: 0xffffff, light: 2.6 },
    hemi: [0x20242e, 0x262422, 0.25], stars: true, extra: "earth",
    ground: { dark: [70, 70, 72], light: [176, 174, 170] },
    terrain: { hills: 1.6, craters: 24, seed: 7 }, rocks: { count: 140, color: 0x8e8c88 }, dust: 0xb8b6b0,
  },
  mars: {
    sky: [0x8a6048, 0xe3b48a], fog: [0xd9a57c, 30, 190], sun: { size: 0.0006, glow: 0.9, haze: 0.3, color: 0xfff2e2, light: 1.7 },
    hemi: [0xf0c09a, 0x6a3420, 0.75], extra: "phobos",
    ground: { dark: [110, 44, 24], light: [206, 118, 70] },
    terrain: { hills: 3.6, craters: 6, seed: 5 }, rocks: { count: 120, color: 0x6e3420 }, dust: 0xc8784a,
  },
  earth: {
    sky: [0x2a68d0, 0xd2e8fa], fog: [0xcfe4f6, 45, 240], sun: { size: 0.0011, glow: 0.8, haze: 0.25, color: 0xfffaf0, light: 1.9 },
    hemi: [0xc4e2ff, 0x4a6a30, 0.95], extra: "moon",
    ground: { dark: [52, 104, 36], light: [128, 178, 72] },
    terrain: { hills: 4.5, craters: 0, seed: 3 }, rocks: { count: 28, color: 0x8c8a84 },
  },
  saturn: {
    sky: [0x9c8050, 0xf2e2b8], fog: [0xead6a6, 20, 150], sun: { size: 0.00008, glow: 0.35, haze: 0.2, color: 0xfff4dc, light: 1.3 },
    hemi: [0xf8e8c4, 0xb89c66, 0.95], extra: "rings",
    ground: { dark: [196, 168, 112], light: [246, 232, 196], bands: true },
    terrain: { hills: 0.9, craters: 0, seed: 9 },
  },
  jupiter: {
    sky: [0x6e4026, 0xe6ae78], fog: [0xd8a06c, 16, 120], sun: { size: 0.0001, glow: 0.35, haze: 0.2, color: 0xfff0d8, light: 1.2 },
    hemi: [0xf2c890, 0x8a5030, 0.95], extra: "io",
    ground: { dark: [168, 98, 60], light: [246, 216, 174], bands: true },
    terrain: { hills: 0.9, craters: 0, seed: 13 },
  },
};

/* ---------------- 땅 ---------------- */

/** 세계마다 다른 흙 무늬. 레슨끼리 나눠 쓰도록 한 번만 그린다 */
function groundTexture(id, { dark, light, patch, bands }) {
  const noise = tileNoise(id.length * 31 + 7, 32);
  const random = seededRandom(id.length * 97);
  return paintTexture(`jump-ground-${id}`, {
    size: 256,
    repeat: 48,
    pixel(u, v) {
      // 가스 행성은 뭉게뭉게 흐르는 구름, 나머지는 자잘한 흙과 알갱이
      let t = bands
        ? fbm(noise, u * 8 + fbm(noise, u * 4, v * 4, 3) * 2.5, v * 8, 5)
        : fbm(noise, u * 32, v * 32, 5);
      t = THREE.MathUtils.clamp((t - 0.25) * (bands ? 1.5 : 1.9), 0, 1);
      if (!bands) t = t * 0.8 + random() * 0.2; // 모래알
      const mix = (a, b) => a + (b - a) * t;
      let rgb = [mix(dark[0], light[0]), mix(dark[1], light[1]), mix(dark[2], light[2])];
      if (patch) {
        const p = THREE.MathUtils.smoothstep(fbm(noise, u * 4 + 5, v * 4 + 3, 3), 0.5, 0.75);
        rgb = rgb.map((c, i) => c + (patch[i] - c) * p * 0.45);
      }
      return rgb;
    },
  });
}

/** 가운데(뛰는 자리)는 평평하고, 멀어질수록 언덕과 구덩이(크레이터)가 생기는 높이 */
function createTerrain(terrain) {
  const noise = tileNoise(terrain.seed, 64);
  const random = seededRandom(terrain.seed * 131);
  const craters = Array.from({ length: terrain.craters }, () => {
    const angle = random() * Math.PI * 2;
    const distance = 7 + random() ** 0.7 * 70;
    return { x: Math.cos(angle) * distance, z: Math.sin(angle) * distance, r: 1.2 + random() ** 2 * 7, depth: 0.25 + random() * 0.25 };
  });
  return (x, z) => {
    const d = Math.hypot(x, z);
    const open = THREE.MathUtils.smoothstep(d, 3, 16);
    let h = open * terrain.hills * (fbm(noise, x * 0.03 + 9, z * 0.03 + 9, 5) - 0.42) * 2;
    h += THREE.MathUtils.smoothstep(d, 2.2, 5) * (fbm(noise, x * 0.6, z * 0.6, 3) - 0.5) * 0.08;
    for (const c of craters) {
      const q = Math.hypot(x - c.x, z - c.z) / c.r;
      if (q > 1.6) continue;
      const bowl = q < 1 ? -c.depth * c.r * (1 - q * q) : 0;
      h += bowl + c.depth * c.r * 0.35 * Math.exp(-(((q - 1) / 0.22) ** 2));
    }
    return h;
  };
}

/** 울퉁불퉁한 돌 하나. 꼭짓점 자리마다 같은 값으로 밀어서 면이 갈라지지 않는다 */
function rockGeometry() {
  const geometry = new THREE.IcosahedronGeometry(1, 2);
  const noise = tileNoise(21, 16);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i += 1) {
    const k = 0.75 + 0.5 * noise(p.getX(i) * 2.3 + 4, p.getY(i) * 2.3 + p.getZ(i) * 1.7 + 4);
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.7, p.getZ(i) * k);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/* ---------------- 우주인 ---------------- */

const LEG = 0.25; // 넓적다리·정강이 길이
const FOOT = 0.09;

/** 우주복을 입은 아이 (발이 원점). pose(웅크림 0~1, 팔 -1~1) 로 무릎과 팔을 움직인다 */
function createAstronaut() {
  const suit = new THREE.MeshStandardMaterial({ color: 0xf3f5f9, roughness: 0.6 });
  const soft = new THREE.MeshStandardMaterial({ color: 0xd9dee8, roughness: 0.85 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xaab3c4, metalness: 0.9, roughness: 0.28 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3a4050, roughness: 0.7 });
  const visor = new THREE.MeshStandardMaterial({ color: 0xe8b04a, metalness: 1, roughness: 0.06, envMapIntensity: 2.2 });
  const red = new THREE.MeshStandardMaterial({ color: 0xff5470, roughness: 0.45 });
  const lamp = new THREE.MeshStandardMaterial({ color: 0x9ff8ff, emissive: 0x5cf0ff, emissiveIntensity: 1.6 });

  const mesh = (geometry, material, parent, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const group = (parent, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };

  const root = new THREE.Group();
  const pelvis = group(root, 0, FOOT + LEG * 2);
  const upper = group(pelvis);

  // 몸통과 장비
  mesh(new THREE.CapsuleGeometry(0.22, 0.26, 8, 24), suit, upper, 0, 0.3).scale.set(1, 1, 0.82);
  mesh(new THREE.TorusGeometry(0.2, 0.035, 12, 32), metal, upper, 0, 0.1).rotation.x = Math.PI / 2;
  mesh(new RoundedBoxGeometry(0.22, 0.14, 0.06, 2, 0.02), soft, upper, 0, 0.36, 0.17);
  mesh(new THREE.SphereGeometry(0.018, 12, 8), red, upper, -0.06, 0.37, 0.205);
  mesh(new THREE.SphereGeometry(0.018, 12, 8), lamp, upper, 0, 0.37, 0.205);
  mesh(new RoundedBoxGeometry(0.05, 0.05, 0.02, 2, 0.008), new THREE.MeshStandardMaterial({ color: 0x3a8dff, roughness: 0.4 }), upper, 0.065, 0.37, 0.2);
  mesh(new RoundedBoxGeometry(0.38, 0.46, 0.18, 3, 0.05), soft, upper, 0, 0.36, -0.24);
  for (const x of [-0.11, 0.11]) mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.36, 16), metal, upper, x, 0.38, -0.34);
  mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.22, 6), metal, upper, 0.14, 0.68, -0.26);
  mesh(new THREE.SphereGeometry(0.025, 12, 8), red, upper, 0.14, 0.8, -0.26);
  mesh(new THREE.TorusGeometry(0.15, 0.04, 12, 32), metal, upper, 0, 0.6).rotation.x = Math.PI / 2;

  // 헬멧: 흰 껍데기 앞으로 금빛 가리개가 볼록 튀어나온다
  const head = group(upper, 0, 0.79);
  mesh(new THREE.SphereGeometry(0.235, 40, 28), suit, head);
  mesh(new THREE.SphereGeometry(0.2, 40, 28), visor, head, 0, 0.0, 0.11).scale.set(1, 0.8, 0.7);
  for (const x of [-0.235, 0.235]) {
    mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.05, 16), metal, head, x, 0.02).rotation.z = Math.PI / 2;
    mesh(new THREE.CircleGeometry(0.03, 16), lamp, head, x * 1.02, 0.07, 0.07).lookAt(x * 4, 0.2, 1);
  }

  // 팔: 어깨에서 돌고 팔꿈치에서 굽는다
  const arms = [-1, 1].map((side) => {
    const shoulder = group(upper, side * 0.27, 0.48);
    mesh(new THREE.SphereGeometry(0.095, 20, 14), suit, shoulder);
    mesh(new THREE.CapsuleGeometry(0.075, 0.14, 6, 16), suit, shoulder, 0, -0.12);
    const elbow = group(shoulder, 0, -0.25);
    mesh(new THREE.SphereGeometry(0.07, 16, 12), soft, elbow);
    mesh(new THREE.CapsuleGeometry(0.068, 0.12, 6, 16), suit, elbow, 0, -0.1);
    mesh(new THREE.TorusGeometry(0.065, 0.02, 10, 24), metal, elbow, 0, -0.19).rotation.x = Math.PI / 2;
    mesh(new THREE.SphereGeometry(0.072, 16, 12), soft, elbow, 0, -0.25).scale.set(1, 1.15, 0.85);
    return { side, shoulder, elbow };
  });

  // 다리: 엉덩이·무릎·발목이 함께 굽어 발바닥이 땅에 붙은 채 웅크린다
  const legs = [-1, 1].map((side) => {
    const hip = group(pelvis, side * 0.11, 0.02);
    mesh(new THREE.CapsuleGeometry(0.092, 0.15, 6, 16), suit, hip, 0, -0.125);
    const knee = group(hip, 0, -LEG);
    mesh(new THREE.SphereGeometry(0.085, 16, 12), soft, knee);
    mesh(new THREE.CapsuleGeometry(0.085, 0.14, 6, 16), suit, knee, 0, -0.125);
    const ankle = group(knee, 0, -LEG);
    mesh(new THREE.TorusGeometry(0.085, 0.022, 10, 24), metal, ankle, 0, 0.0).rotation.x = Math.PI / 2;
    mesh(new RoundedBoxGeometry(0.16, 0.1, 0.25, 3, 0.04), dark, ankle, 0, -0.045, 0.03);
    return { hip, knee, ankle };
  });

  root.scale.setScalar(0.86);
  root.traverse((o) => {
    if (o.isMesh && o.material !== lamp) o.castShadow = true;
  });

  root.userData.pose = (crouch, armLift) => {
    const bend = crouch * 1.05;
    for (const leg of legs) {
      leg.hip.rotation.x = -bend;
      leg.knee.rotation.x = bend * 2;
      leg.ankle.rotation.x = -bend;
    }
    pelvis.position.y = FOOT + LEG * 2 * Math.cos(bend);
    upper.rotation.x = bend * 0.4;
    for (const { side, shoulder, elbow } of arms) {
      shoulder.rotation.x = -armLift * 2.4;
      shoulder.rotation.z = side * (0.22 + Math.max(armLift, 0) * 0.45);
      elbow.rotation.x = -0.25 - Math.abs(armLift) * 0.35;
    }
  };
  root.userData.pose(0, 0);
  return root;
}

/* ---------------- 하늘에 뜬 것들 ---------------- */

function createSkyBodies() {
  const sky = new THREE.Group();
  const ball = (radius, material, x, y, z) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 32), material);
    m.position.set(x, y, z);
    m.material.fog = false;
    sky.add(m);
    return m;
  };
  const moonMap = loadTexture("moon.webp");
  const bodies = {
    earth: ball(11, new THREE.MeshStandardMaterial({ map: loadTexture("earth-day.webp"), roughness: 0.8 }), -34, 22, -190),
    moon: ball(5, new THREE.MeshStandardMaterial({ map: moonMap, transparent: true, opacity: 0.8 }), -40, 26, -200),
    charon: ball(15, new THREE.MeshStandardMaterial({ map: moonMap, color: 0xa09488 }), -110, 18, -180),
    phobos: ball(2.6, new THREE.MeshStandardMaterial({ map: moonMap, color: 0x7a6a5e }), -28, 26, -180),
    io: ball(5, new THREE.MeshStandardMaterial({ map: moonMap, color: 0xf2d66a }), -40, 22, -185),
  };
  bodies.earth.rotation.y = -1.4;
  bodies.phobos.scale.set(1.3, 0.9, 1);
  const europa = ball(3, new THREE.MeshStandardMaterial({ map: moonMap, color: 0xf0ece0 }), -12, 16, -190);
  bodies.io.add(europa); // 유로파는 이오와 함께 보이고 사라진다
  europa.position.sub(bodies.io.position);

  // 토성 구름 위에서는 고리가 하늘을 가로지르는 띠로 보인다
  const rings = new THREE.Group();
  const ringMaterial = (color, opacity) =>
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, fog: false, depthWrite: false });
  rings.add(new THREE.Mesh(new THREE.RingGeometry(150, 205, 160), ringMaterial(0xb08c5a, 0.6)));
  rings.add(new THREE.Mesh(new THREE.RingGeometry(212, 255, 160), ringMaterial(0xfff6e2, 0.8)));
  rings.rotation.set(-0.2, 0.1, 0.12);
  rings.position.set(-40, -190, -240);
  sky.add(rings);
  bodies.rings = rings;
  return { sky, bodies };
}

/* ---------------- 장면 ---------------- */

export function createScene({ canvas, overlay, complete }) {
  const scene = new THREE.Scene();
  useStudioLight(scene, 0.35);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 500);
  const controls = createOrbitControls(camera, canvas, { minDistance: 3, maxDistance: 40 });
  controls.maxPolarAngle = Math.PI / 2 - 0.03;
  const framing = { direction: new THREE.Vector3(0.25, 0.2, 1).normalize() };
  /** 뛴 높이에 맞춰 카메라 거리를 정한다: 지구에서는 가까이, 명왕성에서는 멀리 */
  const fitFraming = (h) => {
    const view = Math.max(h + 1.8, 2.8);
    return { wideDistance: view * 1.55, narrowDistance: view * 2.3, targetY: view * 0.44, narrowTargetY: view * 0.5, wideTargetX: -0.35, narrowTargetX: -0.3 };
  };

  const sky = createSkyDome({ top: 0, horizon: 0, sunDir: SUN_DIR.toArray() });
  scene.add(sky);
  const stars = createStars(53, 1400);
  stars.scale.setScalar(2.8);
  scene.add(stars);
  const { sky: skyBodies, bodies } = createSkyBodies();
  scene.add(skyBodies);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x404040, 1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.copy(SUN_DIR).multiplyScalar(30);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 70 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);

  // 땅: 세계를 바꿀 때마다 높낮이와 색을 다시 칠한다
  const groundGeometry = new THREE.PlaneGeometry(300, 300, 180, 180);
  groundGeometry.rotateX(-Math.PI / 2);
  groundGeometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(groundGeometry.attributes.position.count * 3), 3));
  const groundMaterial = new THREE.MeshStandardMaterial({ roughness: 0.96, vertexColors: true });
  const ground = new THREE.Mesh(groundGeometry, groundMaterial);
  ground.receiveShadow = true;
  scene.add(ground);

  const ROCKS = 160;
  const rocks = new THREE.InstancedMesh(rockGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.92, flatShading: true }), ROCKS);
  rocks.castShadow = rocks.receiveShadow = true;
  scene.add(rocks);

  const kid = createAstronaut();
  kid.userData.body = {
    id: "astronaut",
    title: "🧑‍🚀 우주 탐험가",
    text: "어디를 가도 탐험가의 몸을 이루는 양은 그대로예요. 행성이 끌어당기는 힘(중력)이 다르니 무게가 달라지고, 뛸 수 있는 높이도 달라져요.",
  };
  const kidTouch = new THREE.Mesh(new THREE.BoxGeometry(1, 1.5, 1), new THREE.MeshBasicMaterial());
  kidTouch.visible = false;
  kidTouch.position.y = 0.7;
  kidTouch.userData.body = kid.userData.body;
  kid.add(kidTouch);
  kid.rotation.y = 0.25;
  scene.add(kid);

  const dust = createPuffs(260, { size: 0.13 });
  scene.add(dust.points);
  const footprint = new THREE.Vector3();

  // 높이 재는 기둥: 1m 마다 색을 바꾸고, 마디마다 금속 고리
  const ruler = new THREE.Group();
  const bandMaterials = [0xff5470, 0xffffff].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.45 }));
  const ringMaterial = new THREE.MeshStandardMaterial({ color: 0xc0c8d6, metalness: 0.9, roughness: 0.25 });
  for (let m = 0; m < RULER_TOP; m += 1) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 20), bandMaterials[m % 2]);
    band.position.y = m + 0.5;
    const joint = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.04, 20), ringMaterial);
    joint.position.y = m + 1;
    ruler.add(band, joint);
  }
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 0.08, 32), ringMaterial);
  foot.position.y = 0.04;
  ruler.add(foot);
  ruler.traverse((o) => (o.castShadow = true));
  ruler.position.set(-1.4, 0, 0);
  scene.add(ruler);
  const marks = [1, 2, 4, 8].map((m) => ({ m, label: createLabel(overlay, `${m}m`, "low") }));

  // 가장 높이 올라간 곳: 빛나는 고리와 바닥에서 올라오는 점선
  const peak = new THREE.Group();
  const peakRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.03, 10, 48), new THREE.MeshBasicMaterial({ color: 0xffd34d }));
  const peakGlow = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.11, 10, 48),
    new THREE.MeshBasicMaterial({ color: 0xffb020, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  peak.add(peakRing, peakGlow);
  peak.rotation.x = Math.PI / 2;
  scene.add(peak);
  const guide = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0)]),
    new THREE.LineDashedMaterial({ color: 0xffd34d, dashSize: 0.12, gapSize: 0.1, transparent: true, opacity: 0.6 })
  );
  guide.position.set(0.55, 0, 0);
  scene.add(guide);

  const labels = { peak: createLabel(overlay, "", "day") };
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">🧑‍🚀 같은 힘으로 점프!</p>
    <svg class="gauge" viewBox="0 0 200 50" role="img" aria-label="지구와 견준 끌어당기는 힘">
      <rect width="200" height="50" fill="#0d1436"/>
      <text x="8" y="16" font-size="10" fill="#bfe8ff">끌어당기는 힘 (지구 = 1)</text>
      <rect x="8" y="24" width="184" height="12" rx="6" fill="#1e2a5c"/>
      <rect class="g-bar" x="8" y="24" height="12" rx="6" fill="#ffd34d"/>
      <line x1="${8 + 184 / 2.6}" y1="20" x2="${8 + 184 / 2.6}" y2="40" stroke="#7cc8ff" stroke-width="1.5"/>
    </svg>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const gBar = hud.querySelector(".g-bar");
  const hudValue = hud.querySelector(".hud__value");
  const hudSub = hud.querySelector(".hud__sub");

  const anchor = new THREE.Vector3();
  const size = { width: 0, height: 0 };
  // 세계를 바꾸면 카메라가 새 높이에 맞춰 미끄러지듯 옮겨 간다. 아이가 화면을 만지면 바로 멈춘다
  const glide = { t: 1, fromPos: new THREE.Vector3(), fromTarget: new THREE.Vector3(), toPos: new THREE.Vector3(), toTarget: new THREE.Vector3() };
  controls.addEventListener("start", () => (glide.t = 1));
  let world = null;
  let look = null;
  let jumpT = 0; // 이번 점프에서 지난 시간(음수면 쉬는 중)
  let wasFlying = false;

  function paintWorld() {
    const height = createTerrain(look.terrain);
    const noise = tileNoise(look.terrain.seed + 3, 64);
    const position = groundGeometry.attributes.position;
    const color = groundGeometry.attributes.color;
    for (let i = 0; i < position.count; i += 1) {
      const x = position.getX(i);
      const z = position.getZ(i);
      position.setY(i, height(x, z));
      const shade = 0.78 + 0.4 * fbm(noise, x * 0.02 + 30, z * 0.02 + 30, 4);
      color.setXYZ(i, shade, shade, shade);
    }
    position.needsUpdate = color.needsUpdate = true;
    groundGeometry.computeVertexNormals();
    groundGeometry.computeBoundingSphere();
    groundMaterial.map = groundTexture(world.id, look.ground);
    groundMaterial.roughness = look.ground.bands ? 0.8 : 0.96;
    groundMaterial.needsUpdate = true;

    const random = seededRandom(look.terrain.seed * 7 + 1);
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const place = new THREE.Vector3();
    const scale = new THREE.Vector3();
    const count = look.rocks?.count ?? 0;
    for (let i = 0; i < count; i += 1) {
      const angle = random() * Math.PI * 2;
      const distance = 1.6 + random() ** 1.6 * 45;
      const r = (0.04 + random() ** 3 * 0.7) * (0.25 + 0.75 * THREE.MathUtils.smoothstep(distance, 2, 12)); // 발 가까이는 자갈만
      place.set(Math.cos(angle) * distance, 0, Math.sin(angle) * distance);
      if (Math.hypot(place.x + 1.4, place.z) < 0.6) place.x += 1.2; // 기둥 자리는 비운다
      place.y = height(place.x, place.z) + r * 0.25;
      quaternion.setFromEuler(euler.set(random() * 0.6, random() * Math.PI * 2, random() * 0.6));
      scale.set(r * (0.8 + random() * 0.5), r, r * (0.8 + random() * 0.5));
      rocks.setMatrixAt(i, matrix.compose(place, quaternion, scale));
    }
    rocks.count = count;
    rocks.instanceMatrix.needsUpdate = true;
    rocks.computeBoundingSphere();
    if (count) rocks.material.color.setHex(look.rocks.color);
  }

  function setWorld(index) {
    world = WORLDS[index];
    look = LOOK[world.id];
    paintWorld();

    const u = sky.userData.uniforms;
    u.top.value.setHex(look.sky[0]);
    u.horizon.value.setHex(look.sky[1]);
    u.bottom.value.setHex(look.fog ? look.fog[0] : look.sky[1]);
    u.sunSize.value = look.sun.size;
    u.sunGlow.value = look.sun.glow;
    u.haze.value = look.sun.haze;
    u.sunColor.value.setHex(look.sun.color);
    scene.fog = look.fog ? new THREE.Fog(...look.fog) : null;
    hemi.color.setHex(look.hemi[0]);
    hemi.groundColor.setHex(look.hemi[1]);
    hemi.intensity = look.hemi[2];
    sun.intensity = look.sun.light;
    sun.color.setHex(look.sun.color);
    stars.visible = Boolean(look.stars);
    for (const [id, body] of Object.entries(bodies)) body.visible = id === look.extra;
    if (look.dust) dust.color.setHex(look.dust);

    const h = jumpHeight(world.g);
    peak.position.set(0, h + 0.05, 0);
    guide.scale.y = h;
    guide.computeLineDistances();
    guide.material.dashSize = 0.12 / h;
    guide.material.gapSize = 0.1 / h;
    labels.peak.el.textContent = h >= 1 ? `${h.toFixed(1)}m` : `${Math.round(h * 100)}cm`;
    gBar.setAttribute("width", ((184 * Math.min(world.g / EARTH_G, 2.6)) / 2.6).toFixed(1));
    hudValue.textContent = `${world.name} · ${labels.peak.el.textContent} 높이, ${airTime(world.g).toFixed(1)}초 동안 떠 있어요`;
    hudSub.textContent = `지구에서 ${KID_KG}kg인 친구가 여기 저울에 오르면 ${Math.round(scaleReading(KID_KG, world.g))}kg`;
    hud.dataset.time = world.g > EARTH_G ? "sunset" : "day";
    jumpT = -0.35;
    wasFlying = false;

    Object.assign(framing, fitFraming(h));
    if (size.width) {
      const first = glide.toPos.lengthSq() === 0;
      glide.fromPos.copy(camera.position);
      glide.fromTarget.copy(controls.target);
      applyResponsiveFraming(camera, controls, size.width, size.height, framing);
      glide.toPos.copy(camera.position);
      glide.toTarget.copy(controls.target);
      if (!first) {
        camera.position.copy(glide.fromPos);
        controls.target.copy(glide.fromTarget);
        glide.t = 0;
      }
    }

    if (world.id === "moon") complete("moon");
    if (world.id === "jupiter") complete("jupiter");
    if (world.id === "pluto") complete("pluto");
  }

  /** 웅크렸다가 뛰고, 공중에서 팔을 들고, 내려앉으며 무릎으로 받는 자세 */
  function poseAt(flight) {
    if (jumpT >= 0 && jumpT <= flight) {
      const p = jumpT / flight;
      const push = 0.55 * Math.max(0, 1 - jumpT / 0.09);
      return [Math.max(push, 0.14 * Math.sin(Math.PI * p)), 0.15 + 0.75 * Math.sin(Math.PI * Math.min(p * 1.4, 1))];
    }
    const r = jumpT < 0 ? REST + jumpT : jumpT - flight;
    if (r < 0.4) {
      const q = r / 0.4;
      return [0.5 * Math.sin(Math.PI * q), 0.35 * (1 - q)];
    }
    const q = THREE.MathUtils.smoothstep(r, REST - 0.4, REST);
    return [0.55 * q, -0.55 * q];
  }

  return {
    scene,
    camera,
    controls,
    pickTargets: [kidTouch],

    resize(width, height) {
      size.width = width;
      size.height = height;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      glide.t = 1;
      if (world) {
        applyResponsiveFraming(camera, controls, width, height, framing);
        glide.toPos.copy(camera.position);
      }
    },

    update(dt, state) {
      const index = Math.round(state.slider);
      if (world !== WORLDS[index]) setWorld(index);
      const flight = airTime(world.g);
      const step = state.paused ? 0 : dt * state.speed;
      jumpT += step;
      if (jumpT > flight + REST) jumpT = 0;

      // 실제 중력으로 오르내린다: 높이 = 처음 속도 × 시간 - ½ × 중력 × 시간²
      const t = THREE.MathUtils.clamp(jumpT, 0, flight);
      const flying = jumpT > 0 && jumpT < flight;
      kid.position.y = Math.max(JUMP_SPEED * t - 0.5 * world.g * t * t, 0);
      kid.userData.pose(...poseAt(flight));

      // 먼지도 같은 중력으로 떨어진다: 공기가 없는 달에서는 멀리 포물선을 그리며 날아간다
      if (look.dust && flying !== wasFlying) {
        const landing = !flying;
        const speed = landing ? 1.5 : 0.8;
        dust.burst(footprint.set(0, 0.03, 0), landing ? 70 : 24, () => {
          const a = Math.random() * Math.PI * 2;
          const s = speed * (0.35 + Math.random() * 0.75);
          return [Math.cos(a) * s, (0.3 + Math.random()) * speed, Math.sin(a) * s];
        }, look.fog ? 1.4 : 2.4, look.fog ? 1.6 : 1);
      }
      wasFlying = flying;
      dust.step(step, world.g, look.fog ? 3 : 0, 0.02);

      if (glide.t < 1) {
        glide.t = Math.min(1, glide.t + dt / 0.9);
        const e = 1 - (1 - glide.t) ** 3;
        camera.position.lerpVectors(glide.fromPos, glide.toPos, e);
        controls.target.lerpVectors(glide.fromTarget, glide.toTarget, e);
      }
      peakGlow.material.opacity = 0.16 + 0.08 * Math.sin(performance.now() / 300);
      controls.update();

      const show = !isZoomedOut(controls, 1.6);
      marks.forEach(({ m, label }) => label.place(anchor.set(-1.66, m, 0), camera, size.width, size.height, show));
      labels.peak.place(anchor.set(0.98, peak.position.y, 0), camera, size.width, size.height, show);
    },
  };
}
