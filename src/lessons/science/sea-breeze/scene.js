import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { loadTexture } from "../../../shared/three/space.js";
import { createSkyDome, fbm, paintTexture, seededRandom, tileNoise, useStudioLight } from "../../../shared/three/look.js";
import { breeze, coastTemps } from "../../../shared/matter.js";
import { describeHour } from "../../../shared/astro.js";

const HALF_W = 10; // 땅은 왼쪽(x<0), 바다는 오른쪽(x>0)
const DEPTH = 7;
const LOW = 0.7; // 아래쪽 바람 높이
const HIGH = 5; // 위쪽 되돌아가는 바람 높이
const RISE_X = -5; // 공기가 오르내리는 곳 (낮 기준: 땅 위에서 오르고 바다 위에서 내린다)
const SINK_X = 5;
const CORNER = 1.1; // 공기 길 모서리를 둥글게
const AIR_COUNT = 220;
const TRAIL = 4; // 알갱이마다 꼬리 점 수 (머리 포함)
const HOURS_PER_SECOND = 1; // '보통' 속도에서 1초에 1시간
const WARM = new THREE.Color(0xff6a1f);
const COOL = new THREE.Color(0x2a86ff);
const SKY = {
  dayTop: new THREE.Color(0x2f7fe0),
  dayHorizon: new THREE.Color(0xa8d4f4),
  dusk: new THREE.Color(0xffa070),
  nightTop: new THREE.Color(0x040a24),
  nightHorizon: new THREE.Color(0x1a2a5c),
};

/* ---------------- 공기가 도는 길 ---------------- */

/** 모서리를 둥글린 네모 길을 고르게 나눈 점들. 0 에서 바다 쪽 아래에서 출발해 땅 쪽으로 간다 */
function buildLoop(samples = 480) {
  const pts = [];
  const arc = (cx, cy, from, to) => {
    for (let i = 0; i <= 12; i += 1) {
      const a = from + ((to - from) * i) / 12;
      pts.push(new THREE.Vector2(cx + CORNER * Math.cos(a), cy + CORNER * Math.sin(a)));
    }
  };
  arc(SINK_X - CORNER, LOW + CORNER, 0, -Math.PI / 2); // 바다 위에서 내려와 아래로 꺾인다
  arc(RISE_X + CORNER, LOW + CORNER, -Math.PI / 2, -Math.PI); // 아래: 바다 → 땅, 땅 위에서 위로 꺾인다
  arc(RISE_X + CORNER, HIGH - CORNER, Math.PI, Math.PI / 2); // 땅 위에서 올라가 바다 쪽으로 꺾인다
  arc(SINK_X - CORNER, HIGH - CORNER, Math.PI / 2, 0); // 위: 땅 → 바다
  // 처음을 아래쪽 바다 끝(직선 시작점)으로 옮긴다
  const start = pts.findIndex((p) => Math.abs(p.y - LOW) < 1e-6);
  const loop = [...pts.slice(start), ...pts.slice(0, start)];
  const curve = new THREE.CatmullRomCurve3(loop.map((p) => new THREE.Vector3(p.x, p.y, 0)), true, "centripetal");
  const points = curve.getSpacedPoints(samples).slice(0, samples);
  const normals = points.map((p, i) => {
    const next = points[(i + 1) % samples];
    const t = next.clone().sub(p).normalize();
    return new THREE.Vector3(t.y, -t.x, 0);
  });
  return { curve, points, normals };
}

const AIR_VERTEX = /* glsl */ `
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

const AIR_FRAGMENT = /* glsl */ `
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.36, d) * vAlpha;
    if (a < 0.01) discard;
    // 가장자리는 살짝 짙고 가운데는 밝아 동글동글한 구슬처럼 보인다
    gl_FragColor = vec4(mix(vColor * 0.8, mix(vColor, vec3(1.0), 0.35), smoothstep(0.42, 0.0, d)), a);
    #include <colorspace_fragment>
  }
`;

/* ---------------- 절차적 질감 ---------------- */

/** 상자 면마다 위치로 질감 좌표를 정한다: 크기가 다른 면에서도 무늬 크기가 같다 */
function planarUv(geometry, tile) {
  const p = geometry.attributes.position;
  const n = geometry.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 1) {
    const ny = Math.abs(n.getY(i));
    const nx = Math.abs(n.getX(i));
    const [u, v] = ny > 0.5 ? [p.getX(i), p.getZ(i)] : nx > 0.5 ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)];
    uv.set([u / tile, v / tile], i * 2);
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return geometry;
}

const grassTexture = () => {
  const noise = tileNoise(61, 32);
  const random = seededRandom(4);
  return paintTexture("breeze-grass", {
    size: 256,
    pixel(u, v) {
      const t = fbm(noise, u * 8, v * 8, 4);
      const blade = random() * 0.22;
      return [70 + t * 50 + blade * 60, 130 + t * 60 + blade * 80, 50 + t * 30];
    },
  });
};

/** 흙 단면: 위는 검은 겉흙, 아래로 갈수록 밝은 속흙과 자갈 */
const soilTexture = () => {
  const noise = tileNoise(62, 32);
  const random = seededRandom(5);
  return paintTexture("breeze-soil", {
    size: 256,
    pixel(u, v) {
      const wob = (fbm(noise, u * 4, v * 4, 3) - 0.5) * 0.15;
      const band = Math.floor(((((v + wob) * 3) % 1) + 1) % 1 * 4);
      const tone = [[122, 88, 58], [146, 108, 72], [108, 80, 56], [160, 124, 86]][band];
      const t = 0.82 + 0.18 * fbm(noise, u * 24, v * 24, 3) + (random() - 0.5) * 0.14;
      const pebble = random() < 0.006 ? 1.35 : 1;
      return tone.map((c) => Math.min(255, c * t * pebble));
    },
  });
};

const sandTexture = () => {
  const noise = tileNoise(63, 32);
  const random = seededRandom(6);
  return paintTexture("breeze-sand", {
    size: 256,
    pixel(u, v) {
      const t = 0.86 + 0.1 * fbm(noise, u * 10, v * 10, 3) + (random() - 0.5) * 0.12 + 0.03 * Math.sin((u + fbm(noise, u * 3, v * 3, 2) * 0.4) * Math.PI * 2 * 6);
      return [236 * t, 212 * t, 160 * t];
    },
  });
};

/** 꼬리가 있는 혜성 모양 무늬: 공기 길 위로 흘러가며 바람 방향을 보여 준다 */
const streakTexture = () =>
  paintTexture("breeze-streak", {
    size: 128,
    color: false,
    pixel(u) {
      const t = (u < 0.7 ? 0.15 + 0.85 * (u / 0.7) ** 1.5 : Math.max(0, 1 - (u - 0.7) / 0.06)) * 255; // 관 둘레(v)로는 고르게: 어느 쪽에서 봐도 보인다
      return [t, t, t];
    },
  });

/** 둥근 빛 번짐 (해·달 둘레, 데워진 공기 기둥) */
const glowTexture = () =>
  paintTexture("breeze-glow", {
    size: 128,
    paint(ctx, size) {
      const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.25, "rgba(255,255,255,0.45)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    },
  });

/* ---------------- 모양 ---------------- */

/** 아래가 납작한 뭉게구름 */
function cloudGeometry() {
  const random = seededRandom(14);
  const puffs = [];
  for (const [x, y, z, r] of [[0, 0.1, 0, 0.95], [0.95, -0.1, 0.25, 0.72], [-0.95, -0.15, -0.1, 0.7], [0.35, 0.55, -0.15, 0.68], [-0.45, 0.4, 0.2, 0.6], [1.6, -0.25, 0, 0.5], [-1.6, -0.3, 0.1, 0.48]]) {
    const puff = new THREE.IcosahedronGeometry(r * (0.95 + random() * 0.1), 3);
    puff.translate(x, y, z);
    puffs.push(puff);
  }
  const geometry = mergeGeometries(puffs);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i += 1) p.setY(i, Math.max(p.getY(i), -0.45)); // 구름 밑면은 평평하다
  geometry.computeVertexNormals();
  return geometry;
}

/** 작은 집: 창문은 밤에 불이 켜진다 */
function createHouse(windowMaterial) {
  const house = new THREE.Group();
  const walls = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 0.7), new THREE.MeshStandardMaterial({ color: 0xf4ead8, roughness: 0.8 }));
  walls.position.y = 0.3;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.72, 0.45, 4), new THREE.MeshStandardMaterial({ color: 0xd8563f, roughness: 0.6 }));
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.15, 1, 0.9);
  roof.position.y = 0.82;
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.3, 0.02), new THREE.MeshStandardMaterial({ color: 0x7a4e2e, roughness: 0.7 }));
  door.position.set(-0.18, 0.15, 0.355);
  const pane = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.02), windowMaterial);
  pane.position.set(0.18, 0.36, 0.355);
  house.add(walls, roof, door, pane);
  house.traverse((o) => (o.castShadow = o.receiveShadow = true));
  return house;
}

export function createScene({ canvas, overlay, complete }) {
  const scene = new THREE.Scene();
  useStudioLight(scene, 0.4);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 400);
  const controls = createOrbitControls(camera, canvas, { minDistance: 8, maxDistance: 50 });
  controls.maxPolarAngle = Math.PI / 2 - 0.02;
  const framing = {
    direction: new THREE.Vector3(0.12, 0.32, 1).normalize(),
    wideTargetX: 0.8,
    narrowTargetX: 0,
    wideDistance: 19.5,
    narrowDistance: 36,
    targetY: 2.2,
    narrowTargetY: 4.6,
  };

  const sky = createSkyDome({ top: SKY.dayTop, horizon: SKY.dayHorizon, exponent: 0.5, sunColor: 0xfff0d0, sunGlow: 0.7, haze: 0.3 });
  const skyU = sky.userData.uniforms;
  scene.add(sky);

  // 밤하늘 별: 해가 지면 서서히 나타난다
  const stars = (() => {
    const random = seededRandom(33);
    const pos = new Float32Array(500 * 3);
    for (let i = 0; i < 500; i += 1) {
      const a = random() * Math.PI * 2;
      const h = 0.08 + random() * 0.92;
      const r = Math.sqrt(1 - h * h);
      pos.set([Math.cos(a) * r * 150, h * 150, Math.sin(a) * r * 150 - 30], i * 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false }));
  })();
  scene.add(stars);

  const hemi = new THREE.HemisphereLight(0xdfeaff, 0x30402a, 1);
  scene.add(hemi);
  const sunLight = new THREE.DirectionalLight(0xfff1cf, 1.6);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  Object.assign(sunLight.shadow.camera, { left: -12, right: 12, top: 10, bottom: -6, near: 0.5, far: 45 });
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.03;
  sunLight.shadow.radius = 3;
  scene.add(sunLight, sunLight.target);

  /* ---- 땅과 바다 (앞면 z=0 이 자른 면) ---- */
  const soil = new THREE.Mesh(planarUv(new THREE.BoxGeometry(HALF_W, 2.5, DEPTH), 2.5), new THREE.MeshStandardMaterial({ map: soilTexture(), roughness: 0.95 }));
  soil.position.set(-HALF_W / 2, -1.25, -DEPTH / 2);
  const grass = new THREE.Mesh(planarUv(new THREE.BoxGeometry(HALF_W - 1.4, 0.25, DEPTH), 2), new THREE.MeshStandardMaterial({ map: grassTexture(), roughness: 0.9 }));
  grass.position.set(-HALF_W / 2 - 0.7, 0.12, -DEPTH / 2);
  const sand = sandTexture();
  const beach = new THREE.Mesh(planarUv(new THREE.BoxGeometry(1.4, 0.2, DEPTH), 2), new THREE.MeshStandardMaterial({ map: sand, roughness: 0.95 }));
  beach.position.set(-0.7, 0.1, -DEPTH / 2);
  soil.receiveShadow = grass.receiveShadow = beach.receiveShadow = true;

  // 바다 밑바닥: 물가에서 완만하게 깊어지는 모래 비탈
  const bedShape = new THREE.Shape();
  bedShape.moveTo(0, -2.5);
  bedShape.lineTo(0, 0.02);
  bedShape.quadraticCurveTo(1.4, -1.5, 4, -1.8);
  bedShape.lineTo(HALF_W, -1.95);
  bedShape.lineTo(HALF_W, -2.5);
  bedShape.closePath();
  const bedGeometry = new THREE.ExtrudeGeometry(bedShape, { depth: DEPTH, bevelEnabled: false, curveSegments: 16 });
  bedGeometry.translate(0, 0, -DEPTH);
  const seabed = new THREE.Mesh(planarUv(bedGeometry, 2), new THREE.MeshStandardMaterial({ map: sand, color: 0xd8c8a4, roughness: 0.95 }));
  seabed.receiveShadow = true;

  // 물: 위는 맑고 깊을수록 짙은 파랑
  const waterGeometry = new THREE.BoxGeometry(HALF_W, 1.88, DEPTH);
  {
    const p = waterGeometry.attributes.position;
    const colors = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i += 1) (p.getY(i) > 0 ? new THREE.Color(0x3aa6e6) : new THREE.Color(0x0e3a88)).toArray(colors, i * 3);
    waterGeometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  }
  const water = new THREE.Mesh(
    waterGeometry,
    new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.62, roughness: 0.15, envMapIntensity: 0.5, depthWrite: false })
  );
  water.position.set(HALF_W / 2, -0.96, -DEPTH / 2);
  water.renderOrder = 2;
  // 일렁이는 수면: 물가 쪽은 하얀 물거품
  const surfaceGeometry = new THREE.PlaneGeometry(HALF_W, DEPTH, 50, 30);
  surfaceGeometry.rotateX(-Math.PI / 2);
  surfaceGeometry.translate(HALF_W / 2, 0, -DEPTH / 2);
  const surfaceRest = surfaceGeometry.attributes.position.array.slice();
  {
    const p = surfaceGeometry.attributes.position;
    const colors = new Float32Array(p.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i += 1) {
      const x = p.getX(i);
      c.set(0x2f8fd8).lerp(new THREE.Color(0x7fe0e8), Math.exp(-x * 0.9) * 0.8).lerp(new THREE.Color(0xffffff), Math.exp(-x * 5) * 0.9);
      c.toArray(colors, i * 3);
    }
    surfaceGeometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  }
  const surface = new THREE.Mesh(
    surfaceGeometry,
    new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.88, roughness: 0.06, metalness: 0.05, envMapIntensity: 1.2, depthWrite: false })
  );
  surface.receiveShadow = true;
  surface.renderOrder = 3;
  scene.add(soil, grass, beach, seabed, water, surface);

  // 나무와 덤불: 땅이라는 걸 한눈에
  const random = seededRandom(27);
  const treeSpots = [];
  while (treeSpots.length < 26) {
    const x = -HALF_W + 0.5 + random() * (HALF_W - 2.4);
    const z = -DEPTH + 0.5 + random() * (DEPTH - 1);
    if (x > -8.4 && x < -6.6 && z < -4.6) continue; // 집 자리
    treeSpots.push({ x, z, s: 0.75 + random() * 0.55, round: random() < 0.6, turn: random() * 6, tint: random() });
  }
  const trunkGeometry = new THREE.CylinderGeometry(0.06, 0.09, 0.55, 7);
  trunkGeometry.translate(0, 0.27, 0);
  const coneGeometry = mergeGeometries([
    new THREE.ConeGeometry(0.46, 0.7, 8).translate(0, 0.75, 0),
    new THREE.ConeGeometry(0.34, 0.6, 8).translate(0, 1.1, 0),
    new THREE.ConeGeometry(0.22, 0.45, 8).translate(0, 1.42, 0),
  ]);
  const ballGeometry = new THREE.IcosahedronGeometry(0.48, 1).translate(0, 0.95, 0);
  const foliage = new THREE.MeshStandardMaterial({ roughness: 0.8, flatShading: true });
  const rounds = treeSpots.filter((t) => t.round);
  const cones = treeSpots.filter((t) => !t.round);
  const trunks = new THREE.InstancedMesh(trunkGeometry, new THREE.MeshStandardMaterial({ color: 0x6b4a2a, roughness: 0.9 }), treeSpots.length);
  const balls = new THREE.InstancedMesh(ballGeometry, foliage, rounds.length);
  const firs = new THREE.InstancedMesh(coneGeometry, foliage, cones.length);
  {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const v = new THREE.Vector3();
    const s = new THREE.Vector3();
    const c = new THREE.Color();
    const set = (mesh, i, t) => mesh.setMatrixAt(i, m.compose(v.set(t.x, 0.24, t.z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.turn), s.setScalar(t.s)));
    treeSpots.forEach((t, i) => set(trunks, i, t));
    rounds.forEach((t, i) => {
      set(balls, i, t);
      balls.setColorAt(i, c.setHSL(0.25 + t.tint * 0.07, 0.5, 0.34 + t.tint * 0.1));
    });
    cones.forEach((t, i) => {
      set(firs, i, t);
      firs.setColorAt(i, c.setHSL(0.36 + t.tint * 0.04, 0.45, 0.24 + t.tint * 0.06));
    });
  }
  for (const mesh of [trunks, balls, firs]) {
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }
  const windowMaterial = new THREE.MeshStandardMaterial({ color: 0x9cc8e8, emissive: 0xffc860, emissiveIntensity: 0, roughness: 0.2 });
  const house = createHouse(windowMaterial);
  house.position.set(-7.5, 0.24, -5.6);
  house.rotation.y = 0.35;
  scene.add(house);

  // 바닷가 깃발: 바람이 가는 쪽으로 나부낀다
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 2, 10), new THREE.MeshStandardMaterial({ color: 0xe8ecf2, metalness: 0.7, roughness: 0.3 }));
  pole.position.set(-0.8, 1.2, -1.4);
  pole.castShadow = true;
  scene.add(pole);
  const flagHolder = new THREE.Group();
  flagHolder.position.set(-0.8, 2.1, -1.4);
  const flagGeometry = new THREE.PlaneGeometry(0.8, 0.42, 12, 3);
  flagGeometry.translate(0.4, -0.21, 0);
  const flagRest = flagGeometry.attributes.position.array.slice();
  const flag = new THREE.Mesh(flagGeometry, new THREE.MeshStandardMaterial({ color: 0xff5a5a, roughness: 0.7, side: THREE.DoubleSide }));
  flag.castShadow = true;
  flagHolder.add(flag);
  scene.add(flagHolder);

  /* ---- 해와 달 ---- */
  const glow = glowTexture();
  const sun = new THREE.Mesh(new THREE.SphereGeometry(0.9, 32, 16), new THREE.MeshBasicMaterial({ color: 0xffe07a }));
  const sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffc860, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  sunHalo.scale.setScalar(6);
  sun.add(sunHalo);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(0.6, 32, 16), new THREE.MeshBasicMaterial({ map: loadTexture("moon.webp"), color: 0xf4f0e0 }));
  const moonHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0x9fb8ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
  moonHalo.scale.setScalar(3.4);
  moon.add(moonHalo);
  scene.add(sun, moon);

  /* ---- 도는 공기 ---- */
  const loop = buildLoop();
  const LUT = loop.points.length;
  const N = AIR_COUNT * TRAIL;
  const airPos = new Float32Array(N * 3);
  const airColor = new Float32Array(N * 3);
  const airAlpha = new Float32Array(N);
  const airSize = new Float32Array(N);
  const airGeometry = new THREE.BufferGeometry();
  airGeometry.setAttribute("position", new THREE.BufferAttribute(airPos, 3));
  airGeometry.setAttribute("color", new THREE.BufferAttribute(airColor, 3));
  airGeometry.setAttribute("aAlpha", new THREE.BufferAttribute(airAlpha, 1));
  airGeometry.setAttribute("aSize", new THREE.BufferAttribute(airSize, 1));
  const airUniforms = { pixelRatio: { value: 1 } };
  const air = new THREE.Points(airGeometry, new THREE.ShaderMaterial({ uniforms: airUniforms, vertexShader: AIR_VERTEX, fragmentShader: AIR_FRAGMENT, transparent: true, depthWrite: false }));
  air.onBeforeRender = (renderer) => (airUniforms.pixelRatio.value = renderer.getPixelRatio());
  air.frustumCulled = false;
  air.renderOrder = 5;
  scene.add(air);
  const seeds = Array.from({ length: AIR_COUNT }, () => ({
    u: Math.random(),
    z: -0.3 - Math.random() * (DEPTH - 0.6),
    wobble: Math.random() * Math.PI * 2,
    lift: (Math.random() - 0.5) * 0.9,
  }));

  // 공기 길을 따라 흐르는 빛 줄기: 혜성 무늬가 바람 방향으로 미끄러진다
  const streakMap = streakTexture(); // 이 레슨만 쓰는 질감이라 반복·밀기를 바로 바꾼다
  streakMap.repeat.set(10, 1);
  const tubeGeometry = new THREE.TubeGeometry(loop.curve, 220, 0.14, 8, true);
  const tubeColors = new Float32Array(tubeGeometry.attributes.position.count * 3);
  tubeGeometry.setAttribute("color", new THREE.BufferAttribute(tubeColors, 3));
  const tubeMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, alphaMap: streakMap, transparent: true, opacity: 0.9, depthWrite: false });
  const streams = [-1.2, -3.5, -5.8].map((z) => {
    const tube = new THREE.Mesh(tubeGeometry, tubeMaterial);
    tube.position.z = z;
    tube.renderOrder = 4;
    scene.add(tube);
    return tube;
  });
  let tubeWarmLand = null;
  const paintTube = (warmLand) => {
    const p = tubeGeometry.attributes.position;
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i += 1) {
      const warmth = THREE.MathUtils.clamp((p.getX(i) - SINK_X) / (RISE_X - SINK_X), 0, 1);
      c.copy(COOL).lerp(WARM, warmLand ? warmth : 1 - warmth).toArray(tubeColors, i * 3);
    }
    tubeGeometry.attributes.color.needsUpdate = true;
  };

  // 데워진 공기 기둥과 식은 공기 기둥: 은은한 빛으로 따뜻한 쪽, 차가운 쪽을 보여 준다
  const column = (hex) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.2, HIGH + 0.6), new THREE.MeshBasicMaterial({ map: glow, color: hex, transparent: true, opacity: 0, depthWrite: false }));
    mesh.position.set(0, (HIGH + 0.4) / 2, -3.6);
    mesh.scale.x = 0.9;
    mesh.renderOrder = 1;
    scene.add(mesh);
    return mesh;
  };
  const warmColumn = column(0xff9a52);
  const coolColumn = column(0x7cc8ff);

  // 아래쪽 바람 방향을 보여 주는 큰 화살표 (꼭짓점이 +y)
  const arrow = new THREE.Group();
  const arrowMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.3, metalness: 0.1 });
  const arrowHead = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.6, 24), arrowMaterial);
  arrowHead.position.y = 0.2;
  const arrowShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.7, 16), arrowMaterial);
  arrowShaft.position.y = -0.4;
  arrow.add(arrowHead, arrowShaft);
  arrow.traverse((o) => (o.castShadow = true));
  arrow.position.set(0, LOW, 0.2);
  scene.add(arrow);

  /* ---- 구름 (낮에 땅 위로 공기가 올라갈 때 생긴다) ---- */
  const cloud = new THREE.Group();
  const cloudMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xb8c4d4, emissiveIntensity: 0.6, transparent: true, opacity: 0, roughness: 1 }); // 해를 등져도 흰 뭉게구름으로
  const puff = new THREE.Mesh(cloudGeometry(), cloudMaterial);
  puff.castShadow = true;
  cloud.add(puff);
  cloud.position.set(RISE_X, HIGH + 1.3, -2.5);
  const cloudTouch = new THREE.Mesh(new THREE.SphereGeometry(1.8, 12, 8), new THREE.MeshBasicMaterial());
  cloudTouch.visible = false;
  cloudTouch.userData.body = {
    id: "cloud",
    title: "☁️ 구름",
    text: "땅에서 데워져 올라간 공기는 높은 곳에서 식어요. 그러면 공기 속 수증기가 작은 물방울로 엉겨(응결) 구름이 돼요.",
  };
  cloud.add(cloudTouch);
  scene.add(cloud);

  /* ---- 화면 위 글씨 ---- */
  const labels = {
    land: createLabel(overlay, "땅", "low"),
    sea: createLabel(overlay, "바다", "air"),
    warm: createLabel(overlay, "따뜻한 공기 ↑", "warm"),
    cool: createLabel(overlay, "차가운 공기 ↓", "air"),
    wind: createLabel(overlay, "바람", "season"),
  };
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">🌡️ 공기 온도</p>
    <svg class="gauge" viewBox="0 0 200 58" role="img" aria-label="땅 위와 바다 위 공기 온도">
      <rect width="200" height="58" fill="#0d1436"/>
      <text x="10" y="22" font-size="11" fill="#e8f0ff">땅</text>
      <rect x="36" y="12" width="120" height="12" rx="6" fill="#1e2a5c"/>
      <rect class="bar-land" x="36" y="12" height="12" rx="6" fill="#ff9a52"/>
      <text class="t-land" x="190" y="22" text-anchor="end" font-size="11" fill="#ffe2c4"></text>
      <text x="10" y="46" font-size="11" fill="#e8f0ff">바다</text>
      <rect x="36" y="36" width="120" height="12" rx="6" fill="#1e2a5c"/>
      <rect class="bar-sea" x="36" y="36" height="12" rx="6" fill="#7cc8ff"/>
      <text class="t-sea" x="190" y="46" text-anchor="end" font-size="11" fill="#d6ecff"></text>
    </svg>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const $ = (s) => hud.querySelector(s);
  const hudValue = $(".hud__value");
  const hudSub = $(".hud__sub");
  const bar = (t) => (Math.max(0, Math.min(t - 10, 25)) / 25) * 120;
  let shownKey = "";

  const anchor = new THREE.Vector3();
  const tint = new THREE.Color();
  let hour = 13;
  let flow = 0; // 공기가 도는 빠르기와 방향 (+ 해풍)
  let time = 0;

  return {
    scene,
    camera,
    controls,
    pickTargets: [cloudTouch],

    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      applyResponsiveFraming(camera, controls, width, height, framing);
    },

    update(dt, state) {
      if (state.paused) hour = state.slider;
      else {
        hour = (hour + dt * HOURS_PER_SECOND * state.speed) % 24;
        state.slider = Math.round(hour * 2) / 2;
      }
      const t = state.paused ? dt : dt * state.speed;
      time += t;
      const temps = coastTemps(hour);
      const wind = breeze(hour);
      if (state.paused && wind.key === "sea") complete("sea");
      if (state.paused && wind.key === "land") complete("land");

      // 해와 달: 6시에 왼쪽(동쪽) 땅 끝에서 떠서 18시에 오른쪽 바다로 진다
      const a = ((hour - 6) / 12) * Math.PI;
      sun.position.set(-Math.cos(a) * 13, Math.sin(a) * 9 + 1, -6);
      moon.position.set(Math.cos(a) * 13, -Math.sin(a) * 9 + 1, -6);
      sun.visible = sun.position.y > -0.5;
      moon.visible = moon.position.y > -0.5;
      const daylight = THREE.MathUtils.clamp(Math.sin(a) * 2 + 0.3, 0, 1);
      const dusk = Math.exp(-((Math.sin(a) / 0.28) ** 2)); // 해가 지평선 가까이 있을 때 노을

      // 하늘: 낮의 파랑과 밤의 남색 사이, 해 뜨고 질 때 지평선이 주황으로 물든다
      skyU.top.value.copy(SKY.nightTop).lerp(SKY.dayTop, daylight);
      skyU.horizon.value.copy(SKY.nightHorizon).lerp(SKY.dayHorizon, daylight).lerp(SKY.dusk, dusk * 0.75);
      skyU.bottom.value.copy(skyU.horizon.value).multiplyScalar(0.8);
      const glowSource = sun.visible ? sun : moon;
      skyU.sunDir.value.copy(glowSource.position).sub(camera.position).normalize();
      skyU.sunColor.value.set(sun.visible ? 0xffe2b0 : 0x6070a0);
      skyU.sunGlow.value = sun.visible ? 0.35 + dusk * 0.5 : 0.25;
      skyU.haze.value = sun.visible ? 0.08 + dusk * 0.3 : 0.05;
      stars.material.opacity = 1 - THREE.MathUtils.smoothstep(daylight, 0.05, 0.45);
      stars.visible = stars.material.opacity > 0.01;
      sunHalo.material.color.set(0xffc860).lerp(tint.set(0xff7a3a), dusk);

      sunLight.position.copy(glowSource.position);
      sunLight.intensity = sun.visible ? 0.35 + 2.0 * daylight : 0.45;
      sunLight.color.set(sun.visible ? 0xfff1cf : 0x9fb4ff).lerp(tint.set(0xffa060), sun.visible ? dusk * 0.7 : 0);
      hemi.intensity = 0.3 + 0.6 * daylight;
      hemi.color.set(0x2a3a70).lerp(tint.set(0xdfeaff), daylight);
      scene.environmentIntensity = 0.12 + 0.3 * daylight;
      windowMaterial.emissiveIntensity = 1.6 * (1 - daylight);

      // 공기: 땅과 바다 온도 차이만큼 빨리 돈다. 해풍이면 아래쪽이 바다 → 땅
      flow += (THREE.MathUtils.clamp(wind.diff / 8, -1, 1) - flow) * Math.min(1, t * 2);
      const warmLand = wind.diff >= 0;
      for (let i = 0; i < AIR_COUNT; i += 1) {
        const s = seeds[i];
        s.u += t * flow * 0.06;
        const offset = s.lift * 0.75 + Math.sin(time * 1.5 + s.wobble) * 0.18;
        for (let k = 0; k < TRAIL; k += 1) {
          const u = s.u - k * 0.006 * flow; // 꼬리는 지나온 길 위에 남는다
          const j = Math.floor((((u % 1) + 1) % 1) * LUT) % LUT;
          const p = loop.points[j];
          const n = loop.normals[j];
          const idx = i * TRAIL + k;
          airPos[idx * 3] = p.x + n.x * offset;
          airPos[idx * 3 + 1] = p.y + n.y * offset;
          airPos[idx * 3 + 2] = s.z;
          // 땅 위는 따뜻하고 바다 위는 차갑다 (밤에는 반대)
          const warmth = THREE.MathUtils.clamp((p.x - SINK_X) / (RISE_X - SINK_X), 0, 1);
          tint.copy(COOL).lerp(WARM, warmLand ? warmth : 1 - warmth).toArray(airColor, idx * 3);
          airAlpha[idx] = (1 - k / TRAIL) * 0.95;
          airSize[idx] = 0.6 * (1 - k * 0.2);
        }
      }
      airGeometry.attributes.position.needsUpdate = true;
      airGeometry.attributes.color.needsUpdate = true;
      airGeometry.attributes.aAlpha.needsUpdate = true;
      airGeometry.attributes.aSize.needsUpdate = true;

      if (tubeWarmLand !== warmLand) {
        tubeWarmLand = warmLand;
        paintTube(warmLand);
      }
      // 혜성 무늬를 거울처럼 뒤집어 머리가 늘 바람이 가는 쪽을 향한다
      streakMap.repeat.x = flow >= 0 ? 10 : -10;
      streakMap.offset.x -= t * flow * 0.06 * streakMap.repeat.x; // 알갱이와 같은 빠르기로 흐른다
      tubeMaterial.opacity = 0.2 + 0.8 * Math.min(Math.abs(flow) * 1.3, 1);

      const strength = Math.min(Math.abs(wind.diff) / 8, 1);
      warmColumn.position.x = warmLand ? RISE_X : SINK_X;
      coolColumn.position.x = -warmColumn.position.x;
      warmColumn.material.opacity = 0.45 * strength;
      coolColumn.material.opacity = 0.35 * strength;

      arrow.rotation.z = flow >= 0 ? Math.PI / 2 : -Math.PI / 2; // 화살 꼭짓점을 바람이 가는 쪽으로
      arrow.scale.setScalar(0.4 + Math.abs(flow) * 1.2);

      // 깃발: 바람이 셀수록 펴지고, 잔잔하면 늘어진다
      flagHolder.rotation.y = flow >= 0 ? Math.PI : 0;
      const spread = Math.min(Math.abs(flow) * 1.4, 1);
      flag.rotation.z = -(1 - spread) * 1.25;
      {
        const p = flagGeometry.attributes.position.array;
        for (let i = 0; i < p.length; i += 3) {
          const x = flagRest[i];
          p[i + 2] = Math.sin(x * 7 - time * (4 + spread * 6)) * 0.07 * x * (0.4 + spread);
        }
        flagGeometry.attributes.position.needsUpdate = true;
        flagGeometry.computeVertexNormals();
      }

      // 바다 물결
      {
        const p = surfaceGeometry.attributes.position.array;
        for (let i = 0; i < p.length; i += 3) {
          const x = surfaceRest[i];
          const z = surfaceRest[i + 2];
          p[i + 1] = 0.04 * Math.sin(x * 1.6 - time * 1.4) * Math.min(x * 1.5, 1) + 0.025 * Math.sin(z * 2.1 + x * 0.7 + time * 1.1);
        }
        surfaceGeometry.attributes.position.needsUpdate = true;
        surfaceGeometry.computeVertexNormals();
      }

      const cloudiness = THREE.MathUtils.clamp((wind.diff - 3) / 4, 0, 1);
      cloudMaterial.opacity += (cloudiness * 0.97 - cloudMaterial.opacity) * Math.min(1, t * 2);
      cloud.visible = cloudMaterial.opacity > 0.03;
      cloud.scale.setScalar(0.6 + cloudiness * 0.5);
      cloudMaterial.emissiveIntensity = 0.15 + 0.5 * daylight;
      controls.update();

      const key = `${state.slider}|${wind.key}`;
      if (key !== shownKey) {
        shownKey = key;
        $(".bar-land").setAttribute("width", bar(temps.land).toFixed(1));
        $(".bar-sea").setAttribute("width", bar(temps.sea).toFixed(1));
        $(".t-land").textContent = `${Math.round(temps.land)}°C`;
        $(".t-sea").textContent = `${Math.round(temps.sea)}°C`;
        const when = describeHour(hour);
        if (wind.key === "sea") {
          hudValue.textContent = `${when} · 해풍`;
          hudSub.textContent = "땅이 더 따뜻해서 바다에서 땅으로 불어요";
        } else if (wind.key === "land") {
          hudValue.textContent = `${when} · 육풍`;
          hudSub.textContent = "바다가 더 따뜻해서 땅에서 바다로 불어요";
        } else {
          hudValue.textContent = `${when} · 바람이 잔잔해요`;
          hudSub.textContent = "땅과 바다의 온도가 비슷해요";
        }
        hud.dataset.time = wind.key === "sea" ? "sunset" : "day";
      }

      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const show = !isZoomedOut(controls);
      const warmX = wind.diff >= 0 ? RISE_X : SINK_X;
      anchor.set(-HALF_W + 1.2, -0.6, 0.05);
      labels.land.place(anchor, camera, width, height, show);
      anchor.set(HALF_W - 1.2, -0.6, 0.05);
      labels.sea.place(anchor, camera, width, height, show);
      anchor.set(warmX, (LOW + HIGH) / 2, 0.3);
      labels.warm.place(anchor, camera, width, height, show && wind.key !== "calm");
      anchor.set(-warmX, (LOW + HIGH) / 2, 0.3);
      labels.cool.place(anchor, camera, width, height, show && wind.key !== "calm");
      anchor.set(0, LOW + 0.9, 0.3);
      labels.wind.place(anchor, camera, width, height, show && wind.key !== "calm");
    },
  };
}
