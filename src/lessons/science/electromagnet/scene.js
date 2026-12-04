import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { createSkyDome, fbm, paintTexture, seededRandom, tileNoise, useStudioLight } from "../../../shared/three/look.js";
import { clipCount, magnetField, MAX_CLIPS, northEnd } from "../../../shared/magnet.js";

/* ---- 작업대 위 배치 (x: 코일 축, 오른쪽이 못 끝 / z: 앞쪽이 +, 북쪽이 -z) ---- */
const AXIS_Y = 0.6; // 나무 받침에 올린 못의 축 높이
const NAIL_R = 0.1;
const HEAD_X = -2.05; // 못 머리
const TIP_X = 2.05; // 못 끝(뾰족한 곳)
const COIL_X = 1.3; // 코일은 -1.3 ~ 1.3 에 감겨 있다
const COIL_R = 0.19; // 바깥 겹 전선 가운데까지 반지름
const WIRE_R = 0.045;
const TURNS_DRAWN = 22; // 실제 100번 감은 코일을 줄여 그린 바퀴 수
const TURNS = 100;
const HALF = 1.75; // 두 극 모형에서 N극·S극이 있는 곳 (못 양 끝 가까이)
const SHEET = { w: 9, d: 5.6 };
const FIELD_K = 10; // 1A 에서 코일 자기장 세기 (지구 자기장 = 1 기준)
const EARTH = 1; // 지구 자기장(수평 성분): 북쪽(-z)을 향한다
const FILINGS = 3200;
const CLIP_LEN = 0.45;
const COMPASSES = [[3.5, 0], [2.6, 1.55], [2.6, -1.55], [0, 1.95], [0, -1.95], [-2.6, 1.55], [-2.6, -1.55], [-3.5, 0]];
const COMPASS_R = 0.36;
const HEAP = { x0: 2.2, x1: 2.95, z: 0.62 }; // 클립이 떨어져 쌓이는 곳 (못 끝 오른쪽)
const BATTERY = { x: -5.6, y: 0.33, z: 0.9, len: 1.3, r: 0.3 }; // 종이 왼쪽 작업대 위
const SWITCH = { x: 5.25, z: 0.9, hinge: 4.8, jaw: 5.7, y: 0.22 }; // 종이 오른쪽 작업대 위
const SWITCH_OPEN = 0.95; // 스위치 날이 들린 각도(라디안)

const BODIES = {
  coil: {
    id: "coil",
    title: "🌀 코일 (구리 전선)",
    text: "겉에 얇은 칠을 입힌 구리 전선을 못에 100번 감았어요. 전선 한 가닥이 만드는 자기장은 약하지만, 여러 번 감으면 고리마다 생긴 자기장이 한 방향으로 더해져 세져요. 오른손 네 손가락을 전류 방향으로 감아 쥐면 엄지가 N극을 가리켜요.",
  },
  core: {
    id: "core",
    title: "🔩 쇠못 (철심)",
    text: "철은 자기장 속에 들어가면 그 안의 아주 작은 자석들이 한 방향으로 줄을 서서 스스로 자석이 돼요. 그래서 못이 있으면 코일만 있을 때보다 수십 배 넘게 세져요. 전류를 끊으면 줄이 대부분 흐트러져 자석의 힘도 거의 사라져요. 고철 처리장 크레인도 이렇게 철을 들었다 놓아요.",
  },
  compass: {
    id: "compass",
    title: "🧭 나침반",
    text: "나침반 바늘은 작은 자석이에요. 지구도 커다란 자석이라 평소에는 바늘의 N극(빨간 쪽)이 북쪽을 가리켜요. 전자석을 켜면 가까이 있는 더 센 전자석의 자기장 방향으로 바늘이 돌아가요. 병원의 MRI 는 지구 자기장보다 수만 배 센 전자석을 써요!",
  },
  battery: {
    id: "battery",
    title: "🔋 전지",
    text: "전지는 전선에 전류를 흐르게 해요. 전류는 전지의 + 극에서 나와 코일과 스위치를 지나 − 극으로 들어가요. 전지를 뒤집으면 전류가 코일을 반대로 돌아 흘러서 N극과 S극이 바뀌어요.",
  },
};

/* ---------------- 질감 ---------------- */

function benchTexture() {
  const noise = tileNoise(41, 32);
  return paintTexture("magnet-bench", {
    size: 512,
    repeat: 3,
    pixel(u, v) {
      const plank = Math.floor(u * 4);
      const grain = fbm(noise, u * 256 + plank * 7, v * 24, 4);
      const seam = (u * 4) % 1 < 0.012 ? 0.45 : 1;
      const tone = (0.78 + 0.07 * ((plank * 29) % 4)) * (0.7 + 0.5 * grain) * seam;
      return [150 * tone, 98 * tone, 58 * tone];
    },
  });
}

function paperTexture() {
  const noise = tileNoise(7, 64);
  return paintTexture("magnet-paper", {
    size: 256,
    pixel(u, v) {
      const n = fbm(noise, u * 64, v * 64, 3);
      const t = 238 + n * 14;
      return [t, t - 3, t - 10];
    },
  });
}

/** 공구 거는 구멍판: 작업실 뒷벽 */
function pegboardTexture() {
  return paintTexture("magnet-pegboard", {
    size: 256,
    repeat: 1,
    paint(ctx, size) {
      ctx.fillStyle = "#8a6440";
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = "#3a2616";
      for (let y = 8; y < size; y += 16) {
        for (let x = 8; x < size; x += 16) {
          ctx.beginPath();
          ctx.arc(x, y, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },
  });
}

function compassFaceTexture() {
  return paintTexture("magnet-compass-face", {
    size: 256,
    paint(ctx, size) {
      const c = size / 2;
      ctx.fillStyle = "#f6f1e4";
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = "#5a4a34";
      for (let i = 0; i < 36; i += 1) {
        const a = (i / 36) * Math.PI * 2;
        const long = i % 9 === 0;
        ctx.lineWidth = long ? 5 : 2;
        ctx.beginPath();
        ctx.moveTo(c + Math.cos(a) * size * 0.47, c + Math.sin(a) * size * 0.47);
        ctx.lineTo(c + Math.cos(a) * size * (long ? 0.36 : 0.41), c + Math.sin(a) * size * (long ? 0.36 : 0.41));
        ctx.stroke();
      }
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(c, c, size * 0.3, 0, Math.PI * 2);
      ctx.stroke();
    },
  });
}

/** 전지 겉면: 위(+y)쪽 끝이 + 극. 글자는 길이 방향으로 쓴다 */
function batteryTexture() {
  return paintTexture("magnet-battery", {
    size: 256,
    paint(ctx, size) {
      const body = ctx.createLinearGradient(0, 0, 0, size);
      body.addColorStop(0, "#e8b23a");
      body.addColorStop(0.3, "#d8961e");
      body.addColorStop(0.31, "#1d2433");
      body.addColorStop(1, "#141925");
      ctx.fillStyle = body;
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 40px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const u of [0.25, 0.75]) {
        ctx.save();
        ctx.translate(u * size, size * 0.62);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText("1.5V", 0, 0);
        ctx.restore();
        ctx.fillStyle = "#2a1c06";
        ctx.font = "bold 46px sans-serif";
        ctx.fillText("+", u * size, size * 0.15);
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 40px sans-serif";
        ctx.fillText("−", u * size, size * 0.92);
      }
    },
  });
}

function dotTexture() {
  return paintTexture("magnet-dot", {
    size: 64,
    paint(ctx, size) {
      ctx.clearRect(0, 0, size, size);
      const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.45, "rgba(255,255,255,0.9)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    },
  });
}

/* ---------------- 모양 ---------------- */

/** 못에 감긴 전선: t 가 커질수록 -x 끝에서 +x 끝으로 나아가며 y → z 쪽으로 돈다 (+x 를 엄지로 한 오른손 방향) */
class Helix extends THREE.Curve {
  constructor(radius) {
    super();
    this.radius = radius;
  }
  getPoint(t, target = new THREE.Vector3()) {
    const a = t * TURNS_DRAWN * Math.PI * 2;
    return target.set(-COIL_X + 2 * COIL_X * t, AXIS_Y + this.radius * Math.cos(a), this.radius * Math.sin(a));
  }
}

/** 종이 클립 한 개: 끝(원점)에서 +y 로 CLIP_LEN 만큼, 세 번 접힌 철사 */
function clipGeometry() {
  const s = CLIP_LEN / 0.4;
  const points = [
    [0.022, 0.12], [0.022, 0.3], [0.0, 0.34], [-0.022, 0.3], [-0.022, 0.05], [0.0, 0.012],
    [0.036, 0.05], [0.036, 0.355], [0.0, 0.395], [-0.04, 0.355], [-0.04, 0.13],
  ].map(([x, y]) => new THREE.Vector3(x * s, y * s, 0));
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, false, "centripetal"), 80, 0.012, 6, false);
}

/** 바늘이 든 나침반. needle 을 y 축으로 돌리면 바늘 N극(빨강, 로컬 +x)이 돈다 */
function createCompass(materials) {
  const group = new THREE.Group();
  const caseMesh = new THREE.Mesh(new THREE.CylinderGeometry(COMPASS_R, COMPASS_R + 0.02, 0.1, 40), materials.brass);
  caseMesh.position.y = 0.05;
  caseMesh.castShadow = true;
  const face = new THREE.Mesh(new THREE.CircleGeometry(COMPASS_R - 0.035, 40), materials.face);
  face.rotation.x = -Math.PI / 2;
  face.position.y = 0.102;
  const needle = new THREE.Group();
  needle.position.y = 0.125;
  const half = (color) => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.05);
    shape.lineTo(COMPASS_R - 0.07, 0);
    shape.lineTo(0, -0.05);
    shape.closePath();
    const geometry = new THREE.ShapeGeometry(shape);
    geometry.rotateX(-Math.PI / 2);
    return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide }));
  };
  const north = half(0xe0322a);
  const south = half(0xdfe4ec);
  south.rotation.y = Math.PI;
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 12), materials.brass);
  needle.add(north, south, pin);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(COMPASS_R - 0.02, 40), materials.glass);
  glass.rotation.x = -Math.PI / 2;
  glass.position.y = 0.15;
  group.add(caseMesh, face, needle, glass);
  caseMesh.userData.body = BODIES.compass;
  face.userData.body = BODIES.compass;
  return { group, needle, pick: [caseMesh, face] };
}

/** 철사 한 가닥(전선) */
const wireTube = (points, material) => {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, "centripetal");
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(24, points.length * 16), 0.035, 8, false), material);
  mesh.castShadow = true;
  return { mesh, curve };
};

/** 화살표(원통 + 원뿔): from → to */
function arrowMesh(length, radius, material) {
  const group = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length - radius * 5, 12), material);
  shaft.position.y = (length - radius * 5) / 2;
  const head = new THREE.Mesh(new THREE.ConeGeometry(radius * 2.6, radius * 5, 16), material);
  head.position.y = length - radius * 2.5;
  group.add(shaft, head);
  return group;
}

/** 선(점 목록)을 따라 흐르는 점들: 전류와 자기력선 방향을 보여 준다 */
function createPolyline(points) {
  const n = points.length;
  const xyz = new Float32Array(n * 3);
  const along = new Float32Array(n);
  points.forEach((p, i) => {
    xyz.set([p.x, p.y, p.z], i * 3);
    if (i) along[i] = along[i - 1] + p.distanceTo(points[i - 1]);
  });
  return { xyz, along, length: along[n - 1] };
}

/** 선 위 거리 s 인 곳을 out 에 (이진 탐색) */
function samplePolyline(line, s, out) {
  const { xyz, along } = line;
  let lo = 0;
  let hi = along.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (along[mid] <= s) lo = mid;
    else hi = mid;
  }
  const t = (s - along[lo]) / Math.max(along[hi] - along[lo], 1e-6);
  out.x = xyz[lo * 3] + (xyz[hi * 3] - xyz[lo * 3]) * t;
  out.y = xyz[lo * 3 + 1] + (xyz[hi * 3 + 1] - xyz[lo * 3 + 1]) * t;
  out.z = xyz[lo * 3 + 2] + (xyz[hi * 3 + 2] - xyz[lo * 3 + 2]) * t;
  return out;
}

function createDots(count, color, size) {
  const positions = new Float32Array(count * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({ color, size, map: dotTexture(), transparent: true, depthWrite: false, opacity: 0 });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return { points, positions, material };
}

const wrapAngle = (a) => a - Math.PI * 2 * Math.floor((a + Math.PI) / (Math.PI * 2));
const wrapHalf = (a) => a - Math.PI * Math.floor((a + Math.PI / 2) / Math.PI); // 철가루는 앞뒤 구별이 없다
const smoothstep = (a, b, x) => {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export function createScene({ canvas, overlay, complete, signal }) {
  const scene = new THREE.Scene();
  useStudioLight(scene, 0.45);
  scene.add(createSkyDome({ top: 0x1a120d, horizon: 0x4a3222, bottom: 0x140e0a, exponent: 0.8 }));
  scene.fog = new THREE.Fog(0x2a1d14, 22, 48);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  const controls = createOrbitControls(camera, canvas, { minDistance: 4, maxDistance: 28 });
  controls.maxPolarAngle = Math.PI / 2 - 0.08; // 작업대 아래로는 내려가지 않게
  const FOCUS_Z = 0.35; // 앞쪽 전지·스위치까지 함께 보이게 중심을 조금 앞으로
  const framing = {
    direction: new THREE.Vector3(0.4, 1.15, 1).normalize(), // 비스듬히 봐야 코일에 감긴 화살표 고리가 보인다
    wideTargetX: 0.3,
    narrowTargetX: 1.5, // 세로 화면에서는 x 축이 위아래가 된다: 장면을 정보판 아래로 내린다
    wideDistance: 10.5,
    narrowDistance: 19,
    targetY: 0,
  };
  const WIDE_VIEW = framing.direction.clone();
  // 세로 화면은 코일 머리 쪽(-x)에서 내려다본다: 긴 실험대가 화면 위아래로 놓여 가로로 잘리지 않는다
  const NARROW_VIEW = new THREE.Vector3(-1, 1.7, 0.35).normalize();

  /* ---- 작업실 빛: 왼쪽 위 따뜻한 전등 ---- */
  scene.add(new THREE.HemisphereLight(0xffe6c8, 0x3a2618, 0.7));
  const lamp = new THREE.SpotLight(0xffd9a8, 3.2, 0, 0.62, 0.65, 0);
  lamp.position.set(-5, 11, 6);
  lamp.target.position.set(0, 0, 0.6);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(2048, 2048);
  lamp.shadow.bias = -0.0004;
  lamp.shadow.radius = 3;
  scene.add(lamp, lamp.target);

  const bench = new THREE.Mesh(
    new RoundedBoxGeometry(18, 0.6, 11, 2, 0.08),
    new THREE.MeshStandardMaterial({ map: benchTexture(), roughness: 0.7, metalness: 0 })
  );
  bench.position.set(0, -0.31, 0.4);
  bench.receiveShadow = true;
  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 14),
    new THREE.MeshStandardMaterial({ map: pegboardTexture(), roughness: 0.9 })
  );
  wall.material.map.repeat.set(10, 3.5);
  wall.position.set(0, 6, -5.2);
  wall.receiveShadow = true;
  const sheet = new THREE.Mesh(
    new THREE.PlaneGeometry(SHEET.w, SHEET.d),
    new THREE.MeshStandardMaterial({ map: paperTexture(), color: 0xe6dfd2, roughness: 0.95, metalness: 0, envMapIntensity: 0.3 })
  );
  sheet.rotation.x = -Math.PI / 2;
  sheet.position.y = 0.002;
  sheet.receiveShadow = true;
  scene.add(bench, wall, sheet);

  /* ---- 못과 코일 ---- */
  const steel = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 0.9, roughness: 0.32 });
  const copper = new THREE.MeshStandardMaterial({ color: 0xd98a4e, metalness: 1, roughness: 0.3 });
  const copperDeep = new THREE.MeshStandardMaterial({ color: 0x8a4a22, metalness: 0.9, roughness: 0.45 });
  const wood = new THREE.MeshStandardMaterial({ color: 0xb98a58, roughness: 0.75 });
  const nail = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(NAIL_R, NAIL_R, TIP_X - 0.25 - HEAD_X, 24), steel);
  shaft.rotation.z = Math.PI / 2;
  shaft.position.set((HEAD_X + TIP_X - 0.25) / 2, AXIS_Y, 0);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(NAIL_R, 0.25, 24), steel);
  tip.rotation.z = -Math.PI / 2;
  tip.position.set(TIP_X - 0.125, AXIS_Y, 0);
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 32), steel);
  head.rotation.z = Math.PI / 2;
  head.position.set(HEAD_X, AXIS_Y, 0);
  nail.add(shaft, tip, head);
  nail.traverse((m) => {
    m.castShadow = true;
    m.userData.body = BODIES.core;
  });
  // 못 머리와 끝은 작아서 누르기 어렵다: 둘레에 보이지 않는 공을 둔다
  [HEAD_X, TIP_X - 0.1].forEach((x) => {
    const touch = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 8), new THREE.MeshBasicMaterial());
    touch.visible = false;
    touch.position.set(x, AXIS_Y, 0);
    touch.userData.body = BODIES.core;
    nail.add(touch);
  });

  const helix = new Helix(COIL_R);
  const coil = new THREE.Mesh(new THREE.TubeGeometry(helix, TURNS_DRAWN * 28, WIRE_R, 8, false), copper);
  coil.castShadow = true;
  coil.userData.body = BODIES.coil;
  // 안쪽 겹: 100번 감은 전선이 여러 겹으로 쌓여 있다
  const under = new THREE.Mesh(new THREE.CylinderGeometry(COIL_R - 0.02, COIL_R - 0.02, COIL_X * 2, 32), copperDeep);
  under.rotation.z = Math.PI / 2;
  under.position.y = AXIS_Y;
  under.userData.body = BODIES.coil;
  scene.add(nail, coil, under);
  for (const x of [-1.68, 1.55]) {
    const block = new THREE.Mesh(new RoundedBoxGeometry(0.3, AXIS_Y - NAIL_R, 0.62, 2, 0.03), wood);
    block.position.set(x, (AXIS_Y - NAIL_R) / 2, 0);
    block.castShadow = block.receiveShadow = true;
    scene.add(block);
  }

  /* ---- 전지, 스위치, 전선 ---- */
  const batteryPivot = new THREE.Group(); // 전지를 뒤집을 때 도는 축
  batteryPivot.position.set(BATTERY.x, BATTERY.y, BATTERY.z);
  const battery = new THREE.Mesh(
    new THREE.CylinderGeometry(BATTERY.r, BATTERY.r, BATTERY.len, 40),
    new THREE.MeshStandardMaterial({ map: batteryTexture(), roughness: 0.35, metalness: 0.4 })
  );
  battery.rotation.z = -Math.PI / 2; // 원통의 +y(+ 극)가 +x 쪽
  const nub = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 20), steel);
  nub.position.y = BATTERY.len / 2 + 0.04;
  battery.add(nub);
  battery.castShadow = true;
  battery.userData.body = BODIES.battery;
  batteryPivot.add(battery);
  const holder = new THREE.Mesh(new RoundedBoxGeometry(BATTERY.len + 0.5, 0.1, 0.7, 2, 0.03), new THREE.MeshStandardMaterial({ color: 0x2a2d36, roughness: 0.6 }));
  holder.position.set(BATTERY.x, 0.05, BATTERY.z);
  holder.receiveShadow = true;
  holder.userData.body = BODIES.battery;
  const clipsMetal = new THREE.MeshStandardMaterial({ color: 0xc8ccd4, metalness: 1, roughness: 0.25 });
  for (const side of [-1, 1]) {
    const spring = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.55, 0.42, 2, 0.02), clipsMetal);
    spring.position.set(BATTERY.x + side * (BATTERY.len / 2 + 0.14), 0.32, BATTERY.z);
    spring.castShadow = true;
    scene.add(spring);
  }
  scene.add(batteryPivot, holder);

  const switchGroup = new THREE.Group();
  switchGroup.position.set(0, 0, SWITCH.z);
  const switchBase = new THREE.Mesh(new RoundedBoxGeometry(1.25, 0.1, 0.5, 2, 0.03), wood);
  switchBase.position.set(SWITCH.x, 0.05, 0);
  switchBase.castShadow = switchBase.receiveShadow = true;
  switchGroup.add(switchBase);
  for (const x of [SWITCH.hinge, SWITCH.jaw]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.16), copper);
    post.position.set(x, 0.18, 0);
    post.castShadow = true;
    switchGroup.add(post);
  }
  const blade = new THREE.Group();
  blade.position.set(SWITCH.hinge, SWITCH.y, 0);
  const bladeBar = new THREE.Mesh(new THREE.BoxGeometry(SWITCH.jaw - SWITCH.hinge + 0.06, 0.03, 0.09), copper);
  bladeBar.position.x = (SWITCH.jaw - SWITCH.hinge) / 2;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 16), new THREE.MeshStandardMaterial({ color: 0xd8342a, roughness: 0.45 }));
  handle.rotation.z = Math.PI / 2;
  handle.position.x = SWITCH.jaw - SWITCH.hinge + 0.2;
  blade.add(bladeBar, handle);
  blade.traverse((m) => (m.castShadow = true));
  switchGroup.add(blade);
  const switchTouch = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.9, 0.9), new THREE.MeshBasicMaterial());
  switchTouch.visible = false;
  switchTouch.position.set(SWITCH.x + 0.15, 0.35, 0);
  switchGroup.add(switchTouch);
  scene.add(switchGroup);

  const red = new THREE.MeshStandardMaterial({ color: 0xc8312a, roughness: 0.5 });
  const black = new THREE.MeshStandardMaterial({ color: 0x23252c, roughness: 0.55 });
  const top = COIL_R + AXIS_Y;
  // 전지 오른쪽 끝(처음엔 + 극) → 코일 왼쪽 끝
  const plusEnd = BATTERY.x + BATTERY.len / 2 + 0.17;
  const minusEnd = BATTERY.x - BATTERY.len / 2 - 0.17;
  const leftLead = wireTube([[plusEnd, 0.4, BATTERY.z], [plusEnd + 0.3, 0.06, BATTERY.z - 0.1], [-4.3, 0.04, 0.85], [-3.0, 0.04, 0.8], [-1.75, 0.04, 0.75], [-1.42, 0.1, 0.5], [-1.38, AXIS_Y + 0.32, 0.18], [-COIL_X, top, 0]], red);
  // 코일 오른쪽 끝 → 스위치 왼쪽 기둥(날이 도는 곳)
  const rightLead = wireTube([[COIL_X, top, 0], [1.38, AXIS_Y + 0.32, 0.18], [1.42, 0.1, 0.5], [1.75, 0.04, 0.78], [3.0, 0.04, 0.82], [4.3, 0.04, 0.88], [SWITCH.hinge - 0.2, 0.06, SWITCH.z], [SWITCH.hinge, 0.2, SWITCH.z]], black);
  // 스위치 오른쪽 기둥(날이 닿는 곳) → 종이 앞을 돌아 전지 왼쪽 끝(처음엔 − 극)
  const returnLead = wireTube([[SWITCH.jaw, 0.2, SWITCH.z], [SWITCH.jaw + 0.15, 0.05, SWITCH.z + 0.5], [5.2, 0.04, 2.6], [3.5, 0.04, 3.2], [0, 0.04, 3.25], [-3.5, 0.04, 3.2], [-5.6, 0.04, 2.8], [minusEnd - 0.3, 0.04, 1.8], [minusEnd - 0.1, 0.1, BATTERY.z + 0.2], [minusEnd, 0.4, BATTERY.z]], black);
  scene.add(leftLead.mesh, rightLead.mesh, returnLead.mesh);

  /* ---- 전류 점: + 극 → 코일 → 스위치 → − 극 ---- */
  const circuitPoints = [];
  const lift = new THREE.Vector3(0, 0.05, 0);
  const pushCurve = (curve, n, reverse = false, offset = lift) => {
    for (let i = 0; i <= n; i += 1) circuitPoints.push(curve.getPointAt(reverse ? 1 - i / n : i / n).add(offset));
  };
  pushCurve(leftLead.curve, 80, false);
  const outer = new Helix(COIL_R + WIRE_R + 0.01); // 코일 겉면을 따라 돌게: 뒤쪽 점은 못에 가려진다
  for (let i = 0; i <= TURNS_DRAWN * 24; i += 1) circuitPoints.push(outer.getPoint(i / (TURNS_DRAWN * 24)));
  pushCurve(rightLead.curve, 80, false);
  circuitPoints.push(new THREE.Vector3(SWITCH.hinge, SWITCH.y + 0.05, SWITCH.z), new THREE.Vector3(SWITCH.jaw, SWITCH.y + 0.05, SWITCH.z));
  pushCurve(returnLead.curve, 120, false);
  circuitPoints.push(new THREE.Vector3(plusEnd, 0.4, BATTERY.z)); // 전지 속을 지나 처음으로 (전지에 가려진다)
  const circuit = createPolyline(circuitPoints);
  const CURRENT_GAP = 0.42;
  const currentDots = createDots(Math.floor(circuit.length / CURRENT_GAP), 0xfff07a, 0.2);
  scene.add(currentDots.points);

  /* ---- 나침반 ---- */
  const compassMaterials = {
    brass: new THREE.MeshStandardMaterial({ color: 0xc9a050, metalness: 1, roughness: 0.3 }),
    face: new THREE.MeshStandardMaterial({ map: compassFaceTexture(), roughness: 0.8 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0.1, depthWrite: false }),
  };
  const field = { x: 0, y: 0, z: 0 };
  const compasses = COMPASSES.map(([x, z]) => {
    const model = createCompass(compassMaterials);
    model.group.position.set(x, 0, z);
    scene.add(model.group);
    magnetField(x, 0.125 - AXIS_Y, z, HALF, 1, field);
    return { ...model, bx: field.x, bz: field.z, angle: Math.PI / 2, spin: 0 };
  });

  /* ---- 철가루: 종이 위에 흩뿌린 짧은 쇳조각 ---- */
  const random = seededRandom(1820);
  const filingData = { x: new Float32Array(FILINGS), z: new Float32Array(FILINGS), bx: new Float32Array(FILINGS), bz: new Float32Array(FILINGS), base: new Float32Array(FILINGS), shown: new Float32Array(FILINGS), line: new Float32Array(FILINGS), reached: new Float32Array(FILINGS), scale: new Float32Array(FILINGS) };
  const blocked = (x, z) =>
    (Math.abs(x) < 2.2 && Math.abs(z) < 0.42) ||
    (x > HEAP.x0 - 0.1 && x < HEAP.x1 + 0.1 && Math.abs(z) < HEAP.z + 0.1) ||
    COMPASSES.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < COMPASS_R + 0.06);
  for (let i = 0; i < FILINGS; i += 1) {
    let x;
    let z;
    // 철가루는 자석 가까이로 끌려 모여 있다: 자기장이 센 곳일수록 더 빽빽하게 뿌린다
    do {
      x = (random() - 0.5) * (SHEET.w - 0.3);
      z = (random() - 0.5) * (SHEET.d - 0.3);
      magnetField(x, 0.012 - AXIS_Y, z, HALF, 1, field);
    } while (blocked(x, z) || random() > 0.12 + 3 * Math.hypot(field.x, field.z));
    filingData.x[i] = x;
    filingData.z[i] = z;
    filingData.bx[i] = field.x;
    filingData.bz[i] = field.z;
    filingData.base[i] = filingData.shown[i] = filingData.line[i] = random() * Math.PI;
    filingData.scale[i] = 0.6 + random() * 0.8;
  }
  const filings = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.08, 0.01, 0.014),
    new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.7, roughness: 0.5 }),
    FILINGS
  );
  filings.receiveShadow = true;
  const filingMatrix = new THREE.Matrix4();
  const filingScale = new THREE.Vector3();
  const tint = new THREE.Color();
  for (let i = 0; i < FILINGS; i += 1) filings.setColorAt(i, tint.setScalar(0.16 + random() * 0.14));
  function placeFiling(i) {
    filingScale.set(filingData.scale[i], 1, 1);
    filingMatrix.makeRotationY(filingData.shown[i]).scale(filingScale).setPosition(filingData.x[i], 0.012, filingData.z[i]);
    filings.setMatrixAt(i, filingMatrix);
  }
  for (let i = 0; i < FILINGS; i += 1) placeFiling(i);
  scene.add(filings);

  /* ---- 자기력선을 따라 흐르는 점: N극에서 나와 S극으로 (북쪽 끝이 +x 일 때 계산하고, 뒤집히면 좌우를 바꾼다) ---- */
  const fieldLines = [];
  const step = new THREE.Vector3();
  for (let k = 0; k < 14; k += 1) {
    const a = (k / 14) * Math.PI * 2 + Math.PI / 14;
    if (Math.abs(wrapAngle(a - Math.PI)) < 0.6) continue; // 코일 밑으로 숨는 선은 뺀다
    const p = new THREE.Vector3(HALF + Math.cos(a) * 0.35, 0.03, Math.sin(a) * 0.35);
    const points = [p.clone()];
    for (let n = 0; n < 500; n += 1) {
      magnetField(p.x, p.y - AXIS_Y, p.z, HALF, 1, field);
      step.set(field.x, 0, field.z).normalize().multiplyScalar(0.05);
      p.add(step);
      if (Math.abs(p.x) > SHEET.w / 2 - 0.1 || Math.abs(p.z) > SHEET.d / 2 - 0.1 || Math.hypot(p.x + HALF, p.z) < 0.4) break;
      if (n % 2) points.push(p.clone());
    }
    if (points.length > 8) fieldLines.push(createPolyline(points));
  }
  const FLOW_GAP = 0.6;
  const flow = [];
  fieldLines.forEach((line, i) => {
    for (let s = 0; s < line.length; s += FLOW_GAP) flow.push({ line: i, s });
  });
  const flowDots = createDots(flow.length, 0x2f6dff, 0.28);
  scene.add(flowDots.points);

  /* ---- 클립: 못 끝에 매달리는 자리(12곳)와 떨어져 쌓이는 자리 ---- */
  const clipGeo = clipGeometry();
  const UP = new THREE.Vector3(0, 1, 0);
  const tipAt = new THREE.Vector3(TIP_X - 0.06, AXIS_Y, 0);
  const firstRing = [[1, -0.35, 0], [0.75, -0.45, 0.55], [0.75, -0.45, -0.55], [0.35, -0.5, 0.85], [0.35, -0.5, -0.85], [0.8, 0.45, 0]].map(([x, y, z]) => new THREE.Vector3(x, y, z).normalize());
  const twist = new THREE.Quaternion();
  const slotOf = (dir, from, turn) => {
    const quaternion = new THREE.Quaternion().setFromUnitVectors(UP, dir).multiply(twist.setFromAxisAngle(UP, turn));
    return { position: from.clone(), quaternion };
  };
  const slots = [];
  firstRing.forEach((dir, k) => slots.push(slotOf(dir, tipAt.clone().addScaledVector(dir, 0.03), k * 0.6)));
  // 두 번째 줄: 첫 클립 끝에 걸려 조금 더 아래로 처진다. 고리가 엇갈리게 90° 돌려 건다
  firstRing.forEach((dir, k) => {
    const end = tipAt.clone().addScaledVector(dir, 0.03 + CLIP_LEN * 0.9);
    const down = dir.clone().add(new THREE.Vector3(0.15, -0.3, 0)).normalize();
    slots.push(slotOf(down, end, k * 0.6 + Math.PI / 2));
  });
  const rests = Array.from({ length: MAX_CLIPS }, (_, i) => {
    const yaw = random() * Math.PI * 2;
    const quaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, yaw, "YXZ"));
    const position = new THREE.Vector3(HEAP.x0 + random() * (HEAP.x1 - HEAP.x0), 0.012 + i * 0.006, (random() - 0.5) * 2 * HEAP.z);
    return { position, quaternion };
  });
  // 겉에 색 비닐을 입힌 쇠 클립: 흰 종이 위에서도 잘 보인다
  const clipMaterials = [0xe8402f, 0x2f7bff, 0xffc21f, 0x2fbf5a].map((color) => new THREE.MeshStandardMaterial({ color, metalness: 0.25, roughness: 0.4 }));
  const clips = rests.map((rest, i) => {
    const mesh = new THREE.Mesh(clipGeo, clipMaterials[i % clipMaterials.length]);
    mesh.position.copy(rest.position);
    mesh.quaternion.copy(rest.quaternion);
    mesh.castShadow = true;
    scene.add(mesh);
    return { mesh, held: false, t: 1, delay: 0, fromPos: new THREE.Vector3(), fromQuat: new THREE.Quaternion() };
  });

  /* ---- 오른손 법칙: 네 손가락(휜 화살표) = 전류가 도는 방향, 엄지(곧은 화살표) = N극 ---- */
  const ruleMaterial = new THREE.MeshStandardMaterial({ color: 0xff7a1a, emissive: 0xff5a00, emissiveIntensity: 0.55, transparent: true, opacity: 0, depthWrite: false });
  const rule = new THREE.Group();
  rule.position.set(0, AXIS_Y, 0);
  const ARC = Math.PI * 1.55;
  const ARC_R = 0.46;
  const curl = new THREE.Mesh(new THREE.TorusGeometry(ARC_R, 0.03, 8, 48, ARC), ruleMaterial);
  curl.rotation.y = Math.PI / 2; // 고리를 코일 축(x)에 감는다. 각도가 커지면 y → z 로 돈다
  const curlStart = -Math.PI * 0.3; // 화살 머리가 앞(카메라) 아래쪽에 오게 돌려 둔다
  const curlHolder = new THREE.Group();
  curlHolder.rotation.x = curlStart;
  curlHolder.add(curl);
  const curlHead = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.2, 16), ruleMaterial);
  // 고리 끝(각도 ARC)에서 도는 방향(+각도)을 가리키게 놓는다: (y, z) = (sin, -cos) 의 접선은 (cos, sin)
  curlHead.position.set(0, ARC_R * Math.sin(ARC), -ARC_R * Math.cos(ARC));
  curlHead.quaternion.setFromUnitVectors(UP, new THREE.Vector3(0, Math.cos(ARC), Math.sin(ARC)));
  curlHolder.add(curlHead);
  const thumb = arrowMesh(1.9, 0.045, ruleMaterial);
  thumb.rotation.z = -Math.PI / 2; // +y 로 선 화살표를 +x(N극 쪽)로 눕힌다
  thumb.position.set(-0.95, 0.95, 0);
  const curlPivot = new THREE.Group();
  const thumbPivot = new THREE.Group();
  curlPivot.add(curlHolder);
  thumbPivot.add(thumb);
  rule.add(curlPivot, thumbPivot);
  scene.add(rule);

  /* ---- 글씨 ---- */
  const poleLabel = (text, color) => {
    const label = createLabel(overlay, text);
    Object.assign(label.el.style, { background: color, color: "#fff", fontSize: "15px", padding: "3px 11px", fontWeight: "800" });
    return label;
  };
  const labels = {
    n: poleLabel("N극", "#e0322a"),
    s: poleLabel("S극", "#2f6dff"),
    thumb: createLabel(overlay, "👍 엄지 = N극 쪽", "warm"),
    curl: createLabel(overlay, "✊ 네 손가락 = 전류", "warm"),
    north: createLabel(overlay, "🧭 북쪽", "season"), // 세로 화면에서는 북쪽이 화면 왼쪽이라 화살표를 붙이지 않는다
  };

  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">🧲 전자석 실험대</p>
    <div class="hud__actions">
      <button type="button" class="hud__btn" data-act="switch" aria-pressed="false" style="font-size:13px;padding:4px 6px"></button>
      <button type="button" class="hud__btn" data-act="flip" style="font-size:13px;padding:4px 6px"></button>
    </div>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const switchButton = hud.querySelector('[data-act="switch"]');
  const flipButton = hud.querySelector('[data-act="flip"]');
  const hudValue = hud.querySelector(".hud__value");
  const hudSub = hud.querySelector(".hud__sub");

  /* ---- 상태 ---- */
  let on = false;
  let touched = false; // 아이가 스위치를 직접 만졌는지: 그 전에는 잠시 뒤 저절로 켜서 바늘이 도는 걸 보여 준다
  let clock = 0;
  let reversed = false;
  let flip = 1; // 전지 뒤집기 애니메이션 (1 = 끝)
  let current = 1.5;
  let watchDrop = false;
  let level = 0; // 자기장 세기 (0 ~ 1): 켜고 끌 때 순간이지만 화면에서는 아주 짧게 이어 준다
  let flowPhase = 0;
  let compact = false; // 좁은 화면: 정보판 버튼 글자를 줄여 한 줄에 둔다
  let currentPhase = 0;

  function refreshHud() {
    switchButton.textContent = compact ? (on ? "⚡ 끄기" : "⚡ 켜기") : on ? "스위치 끄기" : "스위치 켜기";
    flipButton.textContent = compact ? "🔋 뒤집기" : "전지 뒤집기";
    switchButton.setAttribute("aria-pressed", String(on));
    hud.style.borderColor = on ? "rgba(255, 176, 46, 0.8)" : "";
    hudSub.textContent = on ? (reversed ? "못 머리 쪽이 N극이에요" : "못 끝 쪽이 N극이에요") : "전류가 끊겨 자석이 아니에요";
  }
  function setOn(value) {
    touched = true;
    if (on === value) return;
    on = value;
    watchDrop = !on && clips.some((clip) => clip.held);
    refreshHud();
  }
  function flipBattery() {
    reversed = !reversed;
    flip = 0;
    if (on) complete("reverse");
    refreshHud();
  }
  switchButton.addEventListener("click", () => setOn(!on), { signal });
  flipButton.addEventListener("click", flipBattery, { signal });
  refreshHud();

  // 장면 속 스위치를 짧게 눌러도 켜고 끈다 (돌리기와 구별하려고 움직인 거리를 본다)
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let press = null;
  canvas.addEventListener("pointerdown", (event) => (press = { x: event.clientX, y: event.clientY }), { signal });
  canvas.addEventListener(
    "pointerup",
    (event) => {
      if (!press) return;
      const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y);
      press = null;
      if (moved > 8) return;
      const rect = canvas.getBoundingClientRect();
      pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      if (raycaster.intersectObject(switchTouch, false).length) setOn(!on);
    },
    { signal }
  );

  /* ---- 매 프레임 계산 ---- */
  const north = () => northEnd(reversed);
  const coilField = () => FIELD_K * current * level * north(); // 지구 자기장(1)에 견준 코일 자기장 크기

  function updateCompasses(dt) {
    const k = coilField();
    for (const c of compasses) {
      const bx = k * c.bx;
      const bz = k * c.bz - EARTH;
      const goal = Math.atan2(-bz, bx); // 바늘 N극(로컬 +x)이 자기장 쪽을 보게 도는 각
      const d = wrapAngle(goal - c.angle);
      // 진짜 바늘처럼 살짝 지나쳤다 돌아오며 멈춘다. 정반대(180°)에서도 출발하도록 작은 몫을 더한다
      c.spin += (55 * (Math.sin(d) + (0.25 * d) / Math.PI) - 4.5 * c.spin) * dt;
      c.angle += c.spin * dt;
      c.needle.rotation.y = c.angle;
    }
  }

  let filingsMoving = true;
  function updateFilings(dt) {
    const k = coilField();
    const ease = Math.min(1, 7 * dt);
    let moving = false;
    for (let i = 0; i < FILINGS; i += 1) {
      if (level > 0.5) {
        // 셀수록 멀리 있는 철가루까지 줄을 선다. 한 번 선 철가루는 전류를 끊어도 그대로 남는다
        const bx = k * filingData.bx[i];
        const bz = k * filingData.bz[i]; // 지구 자기장은 빼야 전지를 뒤집어도 철가루 무늬가 그대로다(나침반만 지구 자기장을 느낀다)
        const pull = smoothstep(0.7, 2.4, Math.hypot(k * filingData.bx[i], k * filingData.bz[i]));
        if (pull > filingData.reached[i] + 0.01 || (pull > 0.05 && Math.abs(wrapHalf(Math.atan2(-bz, bx) - filingData.line[i])) > 0.02)) {
          filingData.reached[i] = Math.max(filingData.reached[i], pull);
          filingData.line[i] = Math.atan2(-bz, bx);
        }
      }
      const goal = filingData.base[i] + filingData.reached[i] * wrapHalf(filingData.line[i] - filingData.base[i]);
      const d = wrapHalf(goal - filingData.shown[i]);
      if (Math.abs(d) > 0.002) {
        filingData.shown[i] += d * ease;
        placeFiling(i);
        moving = true;
      }
    }
    if (moving || filingsMoving) filings.instanceMatrix.needsUpdate = true;
    filingsMoving = moving;
  }

  const sample = { x: 0, y: 0, z: 0 };
  function updateFlows(dt, paused) {
    const strength = level * Math.min(1, 0.35 + current / 2.5);
    flowDots.material.opacity = 0.9 * strength;
    currentDots.material.opacity = level;
    flowDots.points.visible = currentDots.points.visible = level > 0.01;
    if (!paused) {
      flowPhase += dt * (0.25 + current * 0.18);
      currentPhase += dt * (0.25 + current * 0.35) * north();
    }
    flow.forEach((dot, i) => {
      const line = fieldLines[dot.line];
      samplePolyline(line, (((dot.s + flowPhase) % line.length) + line.length) % line.length, sample);
      flowDots.positions[i * 3] = sample.x * north();
      flowDots.positions[i * 3 + 1] = sample.y;
      flowDots.positions[i * 3 + 2] = sample.z;
    });
    flowDots.points.geometry.attributes.position.needsUpdate = true;
    const n = currentDots.positions.length / 3;
    for (let i = 0; i < n; i += 1) {
      const s = (((i * CURRENT_GAP + currentPhase) % circuit.length) + circuit.length) % circuit.length;
      samplePolyline(circuit, s, sample);
      currentDots.positions[i * 3] = sample.x;
      currentDots.positions[i * 3 + 1] = sample.y;
      currentDots.positions[i * 3 + 2] = sample.z;
    }
    currentDots.points.geometry.attributes.position.needsUpdate = true;
  }

  const arc = new THREE.Vector3();
  function updateClips(dt) {
    const want = on ? clipCount(TURNS, current) : 0;
    let stagger = 0;
    clips.forEach((clip, i) => {
      const held = i < want;
      if (held !== clip.held) {
        clip.held = held;
        clip.fromPos.copy(clip.mesh.position);
        clip.fromQuat.copy(clip.mesh.quaternion);
        clip.t = 0;
        clip.delay = held ? stagger : 0; // 여러 개가 한꺼번에 붙을 땐 차례로 튀어 오른다
        if (held) stagger += 0.07;
      }
      if (clip.t >= 1) return;
      if (clip.delay > 0) {
        clip.delay -= dt;
        return;
      }
      clip.t = Math.min(1, clip.t + dt / (held ? 0.3 : 0.45));
      const target = held ? slots[i] : rests[i];
      // 붙을 땐 확 끌려가고(처음이 빠름), 떨어질 땐 점점 빨라진다(중력)
      const e = held ? 1 - (1 - clip.t) ** 3 : clip.t * clip.t;
      clip.mesh.position.lerpVectors(clip.fromPos, target.position, e);
      if (held) clip.mesh.position.add(arc.set(0, Math.sin(clip.t * Math.PI) * 0.25, 0));
      clip.mesh.quaternion.slerpQuaternions(clip.fromQuat, target.quaternion, Math.min(1, e * 1.2));
    });
    if (watchDrop && clips.every((clip) => clip.t >= 1)) {
      watchDrop = false;
      complete("drop");
    }
    let held = 0;
    for (const clip of clips) if (clip.held && clip.t >= 1) held += 1;
    if (held >= 10) complete("lift10");
    return held;
  }

  let shownHeld = -1;
  const anchor = new THREE.Vector3();
  const size = { width: 0, height: 0 };

  return {
    scene,
    camera,
    controls,
    pickTargets: [coil, under, ...nail.children, battery, holder, ...compasses.flatMap((c) => c.pick)],

    resize(width, height) {
      size.width = width;
      size.height = height;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      const narrow = width / height < 0.85;
      compact = width < 640;
      refreshHud();
      framing.direction.copy(narrow ? NARROW_VIEW : WIDE_VIEW);
      applyResponsiveFraming(camera, controls, width, height, framing);
      if (!narrow) {
        controls.target.z += FOCUS_Z;
        camera.position.z += FOCUS_Z;
        controls.update();
      }
    },

    update(dt, state) {
      current = state.slider;
      clock += dt;
      if (!touched && clock > 1.3) setOn(true);

      // 스위치를 켜고 끄는 순간은 아주 짧지만, 바늘과 점이 갑자기 튀지 않게 0.1초쯤 이어 준다
      level = THREE.MathUtils.clamp(level + (on ? 1 : -1) * dt * 10, 0, 1);
      blade.rotation.z = THREE.MathUtils.lerp(blade.rotation.z, on ? 0 : SWITCH_OPEN, Math.min(1, dt * 14));

      // 전지 뒤집기: 살짝 들어 올려 반 바퀴 돌린 뒤 내려놓는다
      if (flip < 1) flip = Math.min(1, flip + dt / 0.6);
      const turn = flip * flip * (3 - 2 * flip);
      batteryPivot.rotation.y = (reversed ? turn : 1 - turn) * Math.PI;
      batteryPivot.position.y = BATTERY.y + Math.sin(flip * Math.PI) * 0.35;

      updateCompasses(dt);
      updateFilings(dt);
      updateFlows(dt, state.paused);
      const held = updateClips(dt);
      if (held !== shownHeld) {
        shownHeld = held;
        hudValue.textContent = `📎 클립 ${held}개`;
      }

      ruleMaterial.opacity = 0.85 * level;
      rule.visible = level > 0.01;
      // 전류가 반대로 돌면: 휜 화살표는 축(x)에 대해 거울처럼 뒤집고(z 축으로 반 바퀴, 머리는 여전히 앞쪽), 엄지는 반대로 돌린다
      curlPivot.rotation.z = reversed ? Math.PI : 0;
      thumbPivot.rotation.y = reversed ? Math.PI : 0;

      controls.update();
      const { width, height } = size;
      const near = !isZoomedOut(controls, 1.4);
      const n = north();
      labels.n.place(anchor.set(n * 1.95, AXIS_Y + 0.5, 0), camera, width, height, on);
      labels.s.place(anchor.set(-n * 1.95, AXIS_Y + 0.5, 0), camera, width, height, on);
      labels.thumb.place(anchor.set(n * 0.2, AXIS_Y + 1.35, 0), camera, width, height, on && near);
      labels.curl.place(anchor.set(0, 0.05, 0.95), camera, width, height, on && near);
      labels.north.place(anchor.set(0, 0.05, -SHEET.d / 2 - 0.35), camera, width, height, near);
    },
  };
}
