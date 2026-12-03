import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { createSkyDome, fbm, paintTexture, seededRandom, tileNoise, useStudioLight } from "../../../shared/three/look.js";
import { depositHeight, erosionDepth, landHeight, MOUTH, RIVER_END, RIVER_START, slopeAt } from "../../../shared/earth.js";

const HALF_Z = 6; // 땅 앞뒤 절반 길이
const SEG_X = 110;
const SEG_Z = 66;
const CYCLE = 34; // 스스로 흐를 때 한 번 도는 시간(초): 30초 흐르고 4초 멈춰 보여 준다
const FLOW_COUNT = 140;
const BOTTOM = -1.7; // 잘라 낸 땅 단면의 바닥
const SEA_X = MOUTH - 1; // 바다가 시작하는 곳
const SEA_SEG = [40, 48];
const TREES = 150;
const ROCKS = 46;
const PEBBLES = 80;

/** 강 한가운데 줄: 하류로 갈수록 크게 굽이친다 */
const center = (x) => (0.15 + 0.09 * (x - RIVER_START)) * Math.sin(0.55 * x);
/** 강폭 절반: 상류는 좁고 하류는 넓다 */
const halfWidth = (x) => 0.35 + 0.075 * (x - RIVER_START);
/** 골짜기 비탈: 상류일수록 가파르다 */
const wall = (x) => 0.12 + 0.55 * Math.min(slopeAt(x) / slopeAt(RIVER_START), 1);
/** 물이 흐르는 빠르기: 경사가 급한 상류일수록 빠르다 */
const speedAt = (x) => 0.6 + 2.6 * Math.min(slopeAt(x) / slopeAt(RIVER_START), 1);

/** 강 바닥 높이 */
const bedHeight = (x, time) => landHeight(x) - 0.35 - erosionDepth(x, time) + depositHeight(x, time) * 0.6;

/** 땅 높이: 강에서 멀어질수록 언덕이 오르고, 강 근처는 깎이며, 하구에는 모래가 쌓인다 */
function terrain(x, z, time) {
  const d = Math.abs(z - center(x));
  const w = halfWidth(x);
  const base = landHeight(x) + wall(x) * Math.max(d - w, 0) * 1.2;
  const carve = (0.35 + erosionDepth(x, time)) * Math.exp(-((d / (w * 1.25)) ** 2));
  const fan = depositHeight(x, time) * Math.exp(-(((z - center(x)) / 2.6) ** 2));
  return base - carve + fan;
}

const GRASS = new THREE.Color(0x6aa84a);
const GRASS_HIGH = new THREE.Color(0x4c8a3e);
const MEADOW = new THREE.Color(0x9cbf55);
const ROCK = new THREE.Color(0x8f877c);
const ROCK_DARK = new THREE.Color(0x6b635a);
const SAND = new THREE.Color(0xead29a);
const WET_SAND = new THREE.Color(0xbfa070);
const BED = new THREE.Color(0x6b5a44);
const GRAVEL = new THREE.Color(0x9d927f);
const SHALLOW = new THREE.Color(0x2fb8c8);
const DEEP = new THREE.Color(0x0f4696);
const FOAM = new THREE.Color(0xffffff);

/* ---------------- 절차적 질감 ---------------- */

/** 땅 잔무늬(흰 바탕 얼룩): 꼭짓점 색에 곱해져 풀밭·바위에 결이 생긴다 */
function detailTexture() {
  const noise = tileNoise(17, 32);
  const random = seededRandom(3);
  return paintTexture("river-detail", {
    size: 256,
    repeat: 1,
    pixel(u, v) {
      const t = 0.8 + 0.14 * fbm(noise, u * 16, v * 16, 4) + (random() - 0.5) * 0.12;
      const c = Math.min(255, t * 255);
      return [c, c, c];
    },
  });
}

/** 잘라 낸 땅 단면: 수평으로 겹친 흙과 바위 층 */
function soilTexture() {
  const noise = tileNoise(23, 32);
  const random = seededRandom(8);
  const bands = [[150, 112, 76], [178, 140, 98], [128, 98, 70], [196, 166, 120], [140, 120, 100], [170, 130, 90]];
  return paintTexture("river-soil", {
    size: 256,
    pixel(u, v) {
      const wobble = (fbm(noise, u * 4, v * 4, 3) - 0.5) * 0.12;
      const band = bands[Math.floor((((v + wobble) % 1) + 1) % 1 * bands.length)];
      const t = 0.85 + 0.15 * fbm(noise, u * 20, v * 20, 3) + (random() - 0.5) * 0.12;
      return band.map((c) => Math.min(255, c * t));
    },
  });
}

/** 잔물결 노멀맵: 물결 높이를 노이즈로 만들고 기울기를 색으로 담는다 */
function rippleTexture(key) {
  const noise = tileNoise(31, 16);
  const height = (u, v) => fbm(noise, u * 4, v * 4, 3);
  return paintTexture(key, {
    size: 128,
    color: false,
    pixel(u, v) {
      const e = 1 / 128;
      const dx = (height(u + e, v) - height(u - e, v)) * 5;
      const dy = (height(u, v + e) - height(u, v - e)) * 5;
      const len = Math.hypot(dx, dy, 1);
      return [(-dx / len) * 127 + 128, (-dy / len) * 127 + 128, (1 / len) * 127 + 128];
    },
  });
}

/** 동그랗게 번지는 점(물거품용) */
const dotTexture = () =>
  paintTexture("river-dot", {
    size: 64,
    paint(ctx, size) {
      const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.5, "rgba(255,255,255,0.7)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    },
  });

/* ---------------- 모양 ---------------- */

/** 울퉁불퉁한 돌. round 가 크면 물에 닳아 둥글다 */
function rockGeometry(seed, detail, round) {
  const geometry = new THREE.IcosahedronGeometry(1, detail);
  const noise = tileNoise(seed, 16);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i += 1) {
    const k = round + (1 - round) * (0.7 + 0.6 * noise(p.getX(i) * 2.1 + 4, p.getY(i) * 2.1 + p.getZ(i) * 1.7 + 4));
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.72, p.getZ(i) * k);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** 길이 방향으로 이어진 띠 여러 개(단면 벽, 바다 물벽)를 한 덩어리로. 매번 높이만 다시 채운다 */
function createStrips(edges) {
  const total = edges.reduce((n, e) => n + e.points.length, 0);
  const geometry = new THREE.BufferGeometry();
  const position = new Float32Array(total * 2 * 3);
  const normal = new Float32Array(total * 2 * 3);
  const uv = new Float32Array(total * 2 * 2);
  const index = [];
  let offset = 0;
  for (const edge of edges) {
    edge.offset = offset;
    edge.points.forEach(([x, z], i) => {
      const k = (offset + i) * 2;
      position.set([x, 0, z, x, 0, z], k * 3);
      normal.set([...edge.normal, ...edge.normal], k * 3);
      if (i > 0) {
        const a = k - 2;
        // 바깥(normal 쪽)에서 보이도록 감는 방향을 맞춘다
        if (edge.flip) index.push(a, k, a + 1, k, k + 1, a + 1);
        else index.push(a, a + 1, k, k, a + 1, k + 1);
      }
    });
    offset += edge.points.length;
  }
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geometry.setIndex(index);
  /** top(x, z), bottom(x, z) 로 띠 높이를 채운다 */
  geometry.userData.fill = (top, bottom) => {
    for (const edge of edges) {
      edge.points.forEach(([x, z], i) => {
        const k = (edge.offset + i) * 2;
        const y0 = top(x, z);
        const y1 = Math.min(bottom(x, z), y0);
        position[k * 3 + 1] = y0;
        position[(k + 1) * 3 + 1] = y1;
        const along = edge.normal[0] ? z : x;
        uv.set([along / 3, y0 / 3, along / 3, y1 / 3], k * 2);
      });
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.uv.needsUpdate = true;
    geometry.computeBoundingSphere();
  };
  return geometry;
}

/** 뭉게구름 하나: 공 여러 개를 합친다 */
function cloudGeometry(seed) {
  const random = seededRandom(seed);
  const puffs = [];
  for (let i = 0; i < 6; i += 1) {
    const r = 0.5 + random() * 0.5;
    const puff = new THREE.IcosahedronGeometry(r, 2);
    puff.translate((i - 2.5) * 0.55 + (random() - 0.5) * 0.3, r * 0.35 + random() * 0.3, (random() - 0.5) * 0.6);
    puffs.push(puff);
  }
  const geometry = mergeGeometries(puffs);
  geometry.scale(1, 0.75, 1);
  return geometry;
}

export function createScene({ canvas, overlay, complete }) {
  const scene = new THREE.Scene();
  useStudioLight(scene, 0.35);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 400);
  const controls = createOrbitControls(camera, canvas, { minDistance: 6, maxDistance: 45 });
  controls.maxPolarAngle = Math.PI / 2 - 0.08;
  const framing = {
    direction: new THREE.Vector3(0.05, 0.85, 1).normalize(),
    wideTargetX: 0,
    narrowTargetX: 1.2,
    wideDistance: 18,
    narrowDistance: 38,
    targetY: 0.6,
    narrowTargetY: 4,
  };

  const sunDir = new THREE.Vector3(-6, 12, 6).normalize();
  scene.add(createSkyDome({ top: 0x3a7ad6, horizon: 0xd4e8f6, bottom: 0x9fbcd2, exponent: 0.55, sunDir: sunDir.toArray(), sunSize: 0.0009, sunGlow: 0.6, haze: 0.25, sunColor: 0xfff3dc }));
  scene.add(new THREE.HemisphereLight(0xdcecff, 0x4a4030, 0.85));
  const key = new THREE.DirectionalLight(0xfff1d8, 2.2);
  key.position.copy(sunDir).multiplyScalar(26);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -14, right: 14, top: 12, bottom: -12, near: 1, far: 60 });
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 3;
  scene.add(key, key.target);

  /* ---- 땅 (높이를 시간에 따라 다시 계산한다) ---- */
  const geometry = new THREE.PlaneGeometry(RIVER_END - RIVER_START, HALF_Z * 2, SEG_X, SEG_Z);
  geometry.rotateX(-Math.PI / 2);
  const colors = new Float32Array(geometry.attributes.position.count * 3);
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const detail = detailTexture();
  detail.repeat.set(10, 6);
  const land = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, map: detail, bumpMap: detail, bumpScale: 1.5, roughness: 0.95 }));
  land.castShadow = land.receiveShadow = true;
  scene.add(land);
  // 꼭짓점마다 고정된 얼룩: 풀색이 한 가지로 밋밋하지 않게
  const blotch = new Float32Array(geometry.attributes.position.count);
  {
    const noise = tileNoise(5, 32);
    const pos = geometry.attributes.position;
    for (let i = 0; i < blotch.length; i += 1) blotch[i] = fbm(noise, pos.getX(i) * 0.35 + 20, pos.getZ(i) * 0.35 + 20, 4);
  }

  // 잘라 낸 단면 벽(앞·뒤·양옆): 모형처럼 흙과 바위 층이 보인다
  const line = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  const W = RIVER_END - RIVER_START;
  const sideEdges = [
    { points: line(SEG_X, (s) => [RIVER_START + s * W, HALF_Z]), normal: [0, 0, 1] },
    { points: line(SEG_X, (s) => [RIVER_START + s * W, -HALF_Z]), normal: [0, 0, -1], flip: true },
    { points: line(SEG_Z, (s) => [RIVER_START, -HALF_Z + s * HALF_Z * 2]), normal: [-1, 0, 0] },
    { points: line(SEG_Z, (s) => [RIVER_END, -HALF_Z + s * HALF_Z * 2]), normal: [1, 0, 0], flip: true },
  ];
  const skirtGeometry = createStrips(sideEdges);
  const skirt = new THREE.Mesh(skirtGeometry, new THREE.MeshStandardMaterial({ map: soilTexture(), roughness: 0.95 }));
  skirt.receiveShadow = true;
  scene.add(skirt);
  // 받침대: 박물관 모형처럼 단면 아래를 받친다
  const plinth = new THREE.Mesh(
    new RoundedBoxGeometry(W + 0.7, 0.5, HALF_Z * 2 + 0.7, 3, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x2c2f3a, roughness: 0.35, metalness: 0.2 })
  );
  plinth.position.set(0, BOTTOM - 0.25, 0);
  plinth.receiveShadow = true;
  const trim = new THREE.Mesh(new THREE.BoxGeometry(W + 0.74, 0.05, HALF_Z * 2 + 0.74), new THREE.MeshStandardMaterial({ color: 0xd8b878, roughness: 0.25, metalness: 0.85 }));
  trim.position.y = BOTTOM - 0.02;
  scene.add(plinth, trim);

  /* ---- 바다: 얕은 곳은 맑은 옥빛, 깊을수록 짙은 파랑, 물가에는 하얀 물거품 ---- */
  const seaGeometry = new THREE.PlaneGeometry(RIVER_END - SEA_X, HALF_Z * 2, ...SEA_SEG);
  seaGeometry.rotateX(-Math.PI / 2);
  seaGeometry.translate((RIVER_END + SEA_X) / 2, 0, 0);
  const seaRest = seaGeometry.attributes.position.array.slice();
  const seaColors = new Float32Array(seaGeometry.attributes.position.count * 4);
  seaGeometry.setAttribute("color", new THREE.BufferAttribute(seaColors, 4));
  const seaRipple = rippleTexture("river-ripple-sea"); // 강물과 따로 밀어야 해서 따로 그린다
  seaRipple.repeat.set(3, 4);
  const sea = new THREE.Mesh(
    seaGeometry,
    new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.12, normalMap: seaRipple, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 0.7 })
  );
  sea.receiveShadow = true;
  scene.add(sea);
  // 바다 쪽 잘린 면의 물 벽 (앞·뒤·오른쪽)
  const seaPart = (points) => points.filter(([x]) => x >= SEA_X - 0.01);
  const waterEdges = [
    { points: seaPart(sideEdges[0].points), normal: [0, 0, 1] },
    { points: seaPart(sideEdges[1].points), normal: [0, 0, -1], flip: true },
    { points: sideEdges[3].points, normal: [1, 0, 0], flip: true },
  ];
  const waterWallGeometry = createStrips(waterEdges);
  const waterWall = new THREE.Mesh(
    waterWallGeometry,
    new THREE.MeshStandardMaterial({ color: 0x2a74c8, transparent: true, opacity: 0.55, roughness: 0.15, depthWrite: false })
  );
  waterWall.scale.set(1.0005, 1, 1.0008); // 흙 단면 바로 바깥에 붙여 깜빡이지 않게
  scene.add(waterWall);

  // 강물: 가운데는 짙고 물가는 투명한 띠. 물결 무늬 좌표를 물 빠르기로 나눠, 상류 물결이 더 빨리 흘러간다
  const RIBBON = 90;
  const ribbonGeometry = new THREE.BufferGeometry();
  const ribbonColors = new Float32Array((RIBBON + 1) * 3 * 4);
  const ribbonUv = new Float32Array((RIBBON + 1) * 3 * 2);
  ribbonGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array((RIBBON + 1) * 3 * 3), 3));
  ribbonGeometry.setAttribute("color", new THREE.BufferAttribute(ribbonColors, 4));
  ribbonGeometry.setAttribute("uv", new THREE.BufferAttribute(ribbonUv, 2));
  const index = [];
  for (let i = 0; i < RIBBON; i += 1) {
    const a = i * 3;
    for (let j = 0; j < 2; j += 1) index.push(a + j, a + j + 1, a + j + 3, a + j + 1, a + j + 4, a + j + 3);
  }
  ribbonGeometry.setIndex(index);
  const riverX = (i) => RIVER_START + 0.2 + (i / RIBBON) * (MOUTH + 0.4 - RIVER_START - 0.2);
  {
    const fast = new THREE.Color(0x9ad8ee);
    const slow = new THREE.Color(0x3d86cc);
    const c = new THREE.Color();
    let travel = 0; // 물이 여기까지 오는 데 걸린 시간(초)
    for (let i = 0; i <= RIBBON; i += 1) {
      const x = riverX(i);
      if (i > 0) travel += (x - riverX(i - 1)) / speedAt(x);
      c.copy(slow).lerp(fast, (speedAt(x) - 0.6) / 2.6);
      for (let j = 0; j < 3; j += 1) {
        ribbonColors.set([c.r, c.g, c.b, j === 1 ? 0.92 : 0.35], (i * 3 + j) * 4);
        ribbonUv.set([travel * 0.9, j * 0.5], (i * 3 + j) * 2);
      }
    }
  }
  const ripple = rippleTexture("river-ripple");
  const river = new THREE.Mesh(
    ribbonGeometry,
    new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.1, metalness: 0.1, normalMap: ripple, normalScale: new THREE.Vector2(0.6, 0.6), envMapIntensity: 1.4, side: THREE.DoubleSide, depthWrite: false })
  );
  river.receiveShadow = true;
  scene.add(river);

  // 흐르는 물거품: 상류에서는 빠르고 하류로 갈수록 느리다
  const flowPos = new Float32Array(FLOW_COUNT * 3);
  const flowGeometry = new THREE.BufferGeometry();
  flowGeometry.setAttribute("position", new THREE.BufferAttribute(flowPos, 3));
  const flow = new THREE.Points(flowGeometry, new THREE.PointsMaterial({ color: 0xf2fbff, size: 0.13, map: dotTexture(), transparent: true, opacity: 0.9, depthWrite: false }));
  flow.frustumCulled = false;
  scene.add(flow);
  const flowSeeds = Array.from({ length: FLOW_COUNT }, () => ({ x: RIVER_START + Math.random() * (MOUTH - RIVER_START), side: Math.random() * 2 - 1 }));

  /* ---- 나무·돌 (땅 높이가 바뀌면 다시 앉힌다) ---- */
  const random = seededRandom(19);
  const treeSpots = [];
  while (treeSpots.length < TREES) {
    const x = RIVER_START + 0.4 + random() * (MOUTH - 1.6 - RIVER_START);
    const z = (random() * 2 - 1) * (HALF_Z - 0.4);
    const d = Math.abs(z - center(x));
    if (d < halfWidth(x) * 2.4 + 0.5) continue;
    if (Math.abs(terrain(x + 0.2, z, 0) - terrain(x - 0.2, z, 0)) + Math.abs(terrain(x, z + 0.2, 0) - terrain(x, z - 0.2, 0)) > 0.75) continue; // 너무 가파른 비탈은 비운다
    treeSpots.push({ x, z, s: 0.7 + random() * 0.6, conifer: x < -2.5 ? random() < 0.85 : random() < 0.15, turn: random() * Math.PI * 2, tint: random() });
  }
  const conifers = treeSpots.filter((t) => t.conifer);
  const broadleaves = treeSpots.filter((t) => !t.conifer);
  const trunkGeometry = new THREE.CylinderGeometry(0.035, 0.05, 0.3, 6);
  trunkGeometry.translate(0, 0.15, 0);
  const coneGeometry = mergeGeometries([
    new THREE.ConeGeometry(0.26, 0.42, 7).translate(0, 0.38, 0),
    new THREE.ConeGeometry(0.2, 0.36, 7).translate(0, 0.58, 0),
    new THREE.ConeGeometry(0.13, 0.28, 7).translate(0, 0.76, 0),
  ]);
  const crownGeometry = new THREE.IcosahedronGeometry(0.26, 1);
  crownGeometry.scale(1, 0.9, 1).translate(0, 0.46, 0);
  const foliage = new THREE.MeshStandardMaterial({ roughness: 0.8, flatShading: true });
  const trunks = new THREE.InstancedMesh(trunkGeometry, new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.9 }), TREES);
  const cones = new THREE.InstancedMesh(coneGeometry, foliage, conifers.length);
  const crowns = new THREE.InstancedMesh(crownGeometry, foliage, broadleaves.length);
  const tint = new THREE.Color();
  conifers.forEach((t, i) => cones.setColorAt(i, tint.setHSL(0.36 + t.tint * 0.04, 0.45, 0.24 + t.tint * 0.08)));
  broadleaves.forEach((t, i) => crowns.setColorAt(i, tint.setHSL(0.24 + t.tint * 0.08, 0.5, 0.36 + t.tint * 0.1)));
  for (const mesh of [trunks, cones, crowns]) {
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }

  // 상류 비탈의 모난 돌, 하류 물가의 작고 둥근 자갈
  const rocks = new THREE.InstancedMesh(rockGeometry(21, 0, 0), new THREE.MeshStandardMaterial({ color: 0x9a9288, roughness: 0.9, flatShading: true }), ROCKS);
  const pebbles = new THREE.InstancedMesh(rockGeometry(9, 2, 0.75), new THREE.MeshStandardMaterial({ color: 0xc8bba4, roughness: 0.55 }), PEBBLES);
  rocks.castShadow = rocks.receiveShadow = pebbles.receiveShadow = true;
  scene.add(rocks, pebbles);
  const rockSpots = Array.from({ length: ROCKS }, () => {
    const x = RIVER_START + 0.4 + random() * 7;
    return { x, side: (random() < 0.5 ? -1 : 1) * (1.05 + random() * 1.6), r: 0.07 + random() ** 2 * 0.14, turn: random() * 6 };
  });
  const pebbleSpots = Array.from({ length: PEBBLES }, () => {
    const x = -1 + random() * (MOUTH - 0.5);
    return { x, side: (random() < 0.5 ? -1 : 1) * (0.92 + random() * 0.5), r: 0.03 + random() * 0.035, turn: random() * 6 };
  });

  const clouds = new THREE.Group();
  const cloudMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xc8d4e4, emissiveIntensity: 0.35, roughness: 1 });
  for (const [x, y, z, s, seed] of [[-7, 7.5, -6, 1.1, 1], [1, 8.5, -8, 1.3, 2], [7, 6.5, -5, 0.9, 3], [-2, 9, 4, 0.8, 4]]) {
    const cloud = new THREE.Mesh(cloudGeometry(seed), cloudMaterial);
    cloud.position.set(x, y, z);
    cloud.scale.setScalar(s);
    clouds.add(cloud);
  }
  scene.add(clouds);

  /* ---- 상류의 큰 돌, 하구 모래톱 (누를 수 있다) ---- */
  const boulderBody = {
    id: "boulder",
    title: "🪨 상류의 큰 돌",
    text: "상류는 경사가 급해서 물이 빠르게 흘러요. 빠른 물은 땅을 많이 깎고(침식) 큰 돌도 굴려요. 그래서 상류에는 크고 모난 돌이 많아요.",
  };
  const boulderMaterial = new THREE.MeshStandardMaterial({ color: 0xa39a8e, roughness: 0.85, flatShading: true, map: detail });
  const boulders = [-8.6, -7.8, -7.1, -6.2].map((x, i) => {
    const r = 0.22 + (i % 2) * 0.1;
    const mesh = new THREE.Mesh(rockGeometry(40 + i, 1, 0.1), boulderMaterial);
    mesh.scale.setScalar(r);
    mesh.rotation.y = i * 1.3;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.body = boulderBody;
    mesh.userData.x = x;
    mesh.userData.offset = (i % 2 ? 1 : -1) * 0.25;
    scene.add(mesh);
    return mesh;
  });
  const boulderTouch = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 8), new THREE.MeshBasicMaterial());
  boulderTouch.visible = false;
  boulderTouch.userData.body = boulderBody;
  scene.add(boulderTouch);
  const deltaTouch = new THREE.Mesh(new THREE.SphereGeometry(1.4, 12, 8), new THREE.MeshBasicMaterial());
  deltaTouch.visible = false;
  deltaTouch.userData.body = {
    id: "delta",
    title: "🏖️ 하구에 쌓인 모래",
    text: "강이 바다에 가까워지면 경사가 완만해져 물이 느려져요. 느린 물은 실어 온 흙과 모래를 내려놓아요(퇴적). 그래서 하구에는 넓은 모래톱이 생겨요.",
  };
  deltaTouch.position.set(MOUTH, 0.2, center(MOUTH));
  scene.add(deltaTouch);

  /* ---- 화면 위 글씨 ---- */
  const labels = {
    up: createLabel(overlay, "상류 · 깎아요", "warm"),
    down: createLabel(overlay, "하류 · 쌓아요", "season"),
    sea: createLabel(overlay, "바다", "air"),
  };
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">🏞️ 흐르는 물이 하는 일</p>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const hudValue = hud.querySelector(".hud__value");
  const hudSub = hud.querySelector(".hud__sub");

  const anchor = new THREE.Vector3();
  const color = new THREE.Color();
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const place = new THREE.Vector3();
  const scale = new THREE.Vector3();
  let time = 0.3;
  let built = -1;
  let clock = 0.3 * 30;
  let wave = 0;

  function setInstance(mesh, i, x, y, z, turn, sx, sy = sx, sz = sx) {
    quaternion.setFromAxisAngle(up, turn);
    mesh.setMatrixAt(i, matrix.compose(place.set(x, y, z), quaternion, scale.set(sx, sy, sz)));
  }

  function build(t) {
    built = t;
    const pos = geometry.attributes.position;
    for (let i = 0; i < pos.count; i += 1) pos.setY(i, terrain(pos.getX(i), pos.getZ(i), t));
    pos.needsUpdate = true;
    geometry.computeVertexNormals();
    const normals = geometry.attributes.normal;
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = pos.getY(i);
      const d = Math.abs(z - center(x));
      const w = halfWidth(x);
      const n = blotch[i];
      const steep = 1 - THREE.MathUtils.smoothstep(normals.getY(i), 0.72, 0.94);
      if (d < w * 0.9) color.copy(BED).lerp(GRAVEL, n * 0.5);
      else if (depositHeight(x, t) * Math.exp(-(((z - center(x)) / 2.6) ** 2)) > 0.08 || (x > MOUTH - 1.5 && h < 0.5)) color.copy(SAND).lerp(WET_SAND, 1 - THREE.MathUtils.smoothstep(h, -0.05, 0.25));
      else {
        color.copy(GRASS).lerp(GRASS_HIGH, THREE.MathUtils.clamp(h / 5, 0, 1)).lerp(MEADOW, THREE.MathUtils.smoothstep(n, 0.55, 0.75) * 0.6);
        color.lerp(ROCK, x < -2 ? steep * Math.min((d - w) / 1.5, 1) : steep * 0.4).lerp(ROCK_DARK, steep * n * 0.5);
        if (d < w * 1.25) color.lerp(GRAVEL, 0.6); // 물가의 자갈밭
      }
      color.toArray(colors, i * 3);
    }
    geometry.attributes.color.needsUpdate = true;

    skirtGeometry.userData.fill((x, z) => terrain(x, z, t), () => BOTTOM);
    waterWallGeometry.userData.fill((x, z) => Math.max(terrain(x, z, t), 0) - 0.01, (x, z) => terrain(x, z, t));

    // 바다 빛깔: 물 깊이에 따라
    const sp = seaGeometry.attributes.position;
    for (let i = 0; i < sp.count; i += 1) {
      const depth = -terrain(sp.getX(i), sp.getZ(i), t);
      const k = THREE.MathUtils.smoothstep(depth, 0, 1.2);
      const foam = 1 - THREE.MathUtils.smoothstep(depth, 0.0, 0.06);
      color.copy(SHALLOW).lerp(DEEP, k).lerp(FOAM, foam * 0.6);
      const edge = THREE.MathUtils.smoothstep(sp.getX(i), SEA_X, SEA_X + 1); // 강물과 이어지는 왼쪽 끝은 흐리게 녹여 경계선이 보이지 않게
      seaColors.set([color.r, color.g, color.b, depth < -0.02 ? 0 : (0.62 + 0.33 * k + foam * 0.2) * edge], i * 4);
    }
    seaGeometry.attributes.color.needsUpdate = true;

    const rp = ribbonGeometry.attributes.position;
    for (let i = 0; i <= RIBBON; i += 1) {
      const x = riverX(i);
      const y = Math.max(bedHeight(x, t) + 0.12, 0.02);
      const w = halfWidth(x) * 0.8;
      for (let j = 0; j < 3; j += 1) rp.setXYZ(i * 3 + j, x, y, center(x) + (j - 1) * w);
    }
    rp.needsUpdate = true;
    ribbonGeometry.computeVertexNormals();
    ribbonGeometry.computeBoundingSphere();

    boulders.forEach((b) => {
      const x = b.userData.x;
      b.position.set(x, bedHeight(x, t) + 0.15, center(x) + b.userData.offset);
    });
    boulderTouch.position.set(-7.4, bedHeight(-7.4, t) + 0.3, center(-7.4));

    let trunk = 0;
    const plant = (list, mesh) =>
      list.forEach((spot, i) => {
        const y = terrain(spot.x, spot.z, t) - 0.03;
        setInstance(mesh, i, spot.x, y, spot.z, spot.turn, spot.s);
        setInstance(trunks, trunk, spot.x, y, spot.z, spot.turn, spot.s);
        trunk += 1;
      });
    plant(conifers, cones);
    plant(broadleaves, crowns);
    rockSpots.forEach((r, i) => {
      const z = center(r.x) + r.side * halfWidth(r.x);
      setInstance(rocks, i, r.x, terrain(r.x, z, t) + r.r * 0.2, z, r.turn, r.r * 1.2, r.r, r.r);
    });
    pebbleSpots.forEach((p, i) => {
      const z = center(p.x) + p.side * halfWidth(p.x);
      setInstance(pebbles, i, p.x, terrain(p.x, z, t) + p.r * 0.2, z, p.turn, p.r * 1.3, p.r * 0.8, p.r);
    });
    for (const mesh of [trunks, cones, crowns, rocks, pebbles]) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }

    const years = t >= 1 ? "1만" : (Math.round(t * 100) * 100).toLocaleString("ko-KR");
    hudValue.textContent = t < 0.01 ? "강물이 흐르기 시작해요" : "상류는 깎이고, 하구에는 쌓여요";
    hudSub.textContent =
      t < 0.01
        ? "막대로 시간을 흘려 보세요"
        : `${years}년 동안 상류 골짜기는 깊어지고, 하구 모래톱은 넓어졌어요`;
  }

  return {
    scene,
    camera,
    controls,
    pickTargets: [boulderTouch, ...boulders, deltaTouch],

    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      applyResponsiveFraming(camera, controls, width, height, framing);
    },

    update(dt, state) {
      if (state.paused) time = state.slider / 100;
      else {
        clock = (clock + dt * state.speed) % CYCLE;
        time = Math.min(clock / 30, 1);
        state.slider = Math.round(time * 100);
      }
      if (state.paused && time >= 0.6) complete("erode");
      if (Math.abs(time - built) > 0.004) build(time);

      {
        const t = state.paused ? dt : dt * state.speed; // 시간을 멈춰도 강물은 계속 흐른다
        flowSeeds.forEach((s, i) => {
          s.x += t * speedAt(s.x);
          if (s.x > MOUTH + 0.3) s.x = RIVER_START + 0.3 + Math.random() * 0.5;
          flowPos[i * 3] = s.x;
          flowPos[i * 3 + 1] = Math.max(bedHeight(s.x, built) + 0.16, 0.05);
          flowPos[i * 3 + 2] = center(s.x) + s.side * halfWidth(s.x) * 0.6;
        });
        flowGeometry.attributes.position.needsUpdate = true;
        ripple.offset.x -= t; // 물결 무늬 좌표가 '도착 시간'이라 1초에 1만큼 밀면 곳곳의 실제 빠르기로 흐른다
        seaRipple.offset.set(wave * 0.02, wave * 0.015);
      }

      // 바다 물결: 잔잔하게 오르내린다
      wave += dt;
      const sp = seaGeometry.attributes.position.array;
      for (let i = 0; i < sp.length; i += 3) {
        const x = seaRest[i];
        const z = seaRest[i + 2];
        sp[i + 1] = 0.025 * Math.sin(x * 2.2 - wave * 1.6) + 0.015 * Math.sin(z * 1.7 + wave * 1.1);
      }
      seaGeometry.attributes.position.needsUpdate = true;
      seaGeometry.computeVertexNormals();
      clouds.children.forEach((cloud, i) => (cloud.position.x = ((cloud.position.x + dt * (0.12 + i * 0.03) + 14) % 28) - 14));
      controls.update();

      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const show = !isZoomedOut(controls);
      anchor.set(-7, landHeight(-7) + 1.4, -3.5);
      labels.up.place(anchor, camera, width, height, show);
      anchor.set(3.2, landHeight(3.2) + 1, -3.5);
      labels.down.place(anchor, camera, width, height, show);
      anchor.set(8.6, 0.6, 3);
      labels.sea.place(anchor, camera, width, height, show);
    },
  };
}
