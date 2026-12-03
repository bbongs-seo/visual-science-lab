import * as THREE from "three";
import { applyResponsiveFraming, createLabel, createOrbitControls, getRenderer, isZoomedOut } from "../../../shared/three/stage.js";
import { createPuffs, createSkyDome, fbm, paintTexture, seededRandom, tileNoise, useStudioLight } from "../../../shared/three/look.js";
import { ERUPT_FROM, QUAKE_FROM, volcanoStage } from "../../../shared/earth.js";

const HALF_W = 9; // 땅 덩어리 절반 너비
const DEPTH = 6; // 땅 덩어리 앞뒤 길이 (앞면 z=0 이 자른 면)
const CONE_R = 4.5;
const CONE_H = 3.3;
const CRATER_R = 0.7;
const CRATER_FLOOR = CONE_H - 0.32; // 분화구 바닥: 통로가 여기로 열린다
const CHAMBER = new THREE.Vector2(0, -4.3);
const PIPE_W = 0.5;
const PIPE_BOTTOM = -3.4;
const FOCUS = new THREE.Vector3(4.2, -2.6, 0.03); // 진원
const CYCLE = 30; // 스스로 차오를 때 한 번 도는 시간(초): 24초 차오르고 6초 분화
const SUN_DIR = new THREE.Vector3(-6, 10, 8).normalize();
const LAYERS = [-0.6, -2.2, -4]; // 지층 경계 높이 (흙 / 사암 / 셰일 / 단단한 바탕 암석)

/** 화산 겉모습: 꼭대기는 가파르고 아래로 갈수록 완만해지는 오목한 비탈 (높이 y에서의 반지름) */
const slopeR = (y) => CRATER_R + (CONE_R - CRATER_R) * Math.pow(1 - y / CONE_H, 1.35);

/* ---------------- 질감 ---------------- */

/** 자른 면의 지층. 가로 한 장이 6칸(옆면 한 장)이라 앞면은 세 번 이어 붙인다. 경계는 조금씩 물결친다 */
function strataTexture() {
  const noise = tileNoise(41, 32);
  const random = seededRandom(43);
  const seams = new Map(); // 경계 높이는 세로줄마다 같으니 한 번만 구한다
  const seamAt = (u, i) => {
    if (!seams.has(u)) seams.set(u, LAYERS.map((y, k) => y + (fbm(noise, u * 32, k * 9.3, 3) - 0.5) * 0.36));
    return seams.get(u)[i];
  };
  return paintTexture("volcano-strata", {
    size: 512,
    pixel(u, v) {
      const y = -6 * v; // 캔버스 위쪽이 땅 표면
      const grain = random();
      const n = fbm(noise, u * 64, v * 64, 4);
      let layer = LAYERS.length;
      for (let i = 0; i < LAYERS.length; i += 1) {
        if (y > seamAt(u, i)) {
          layer = i;
          break;
        }
      }
      let rgb;
      if (layer === 0) {
        // 겉흙: 짙은 갈색에 풀뿌리 쪽은 더 어둡다
        const top = THREE.MathUtils.smoothstep(y, -0.12, 0);
        rgb = [92 + n * 40 - top * 30, 70 + n * 30 - top * 10, 46 + n * 20 - top * 20];
      } else if (layer === 1) {
        // 사암: 얇은 결이 켜켜이
        const bed = 0.5 + 0.5 * Math.sin(y * 34 + fbm(noise, u * 16, v * 8, 2) * 5);
        rgb = [168 + n * 34 - bed * 22, 142 + n * 30 - bed * 20, 104 + n * 24 - bed * 16];
      } else if (layer === 2) {
        // 셰일과 자갈: 회갈색 바탕에 둥근 자갈
        const pebble = THREE.MathUtils.smoothstep(fbm(noise, u * 128 + 7, v * 96 + 3, 2), 0.62, 0.7);
        rgb = [118 + n * 30 + pebble * 40, 108 + n * 26 + pebble * 34, 98 + n * 22 + pebble * 28];
      } else {
        // 바탕 암석(화강암): 어두운 바탕에 반짝이는 알갱이
        const speck = grain > 0.93 ? 60 : grain < 0.06 ? -24 : 0;
        rgb = [74 + n * 26 + speck, 68 + n * 24 + speck, 66 + n * 24 + speck];
      }
      // 경계마다 가는 어두운 선
      for (let i = 0; i < LAYERS.length; i += 1) {
        const d = Math.abs(y - seamAt(u, i));
        if (d < 0.03) rgb = rgb.map((c) => c * (0.7 + d * 10));
      }
      const k = 0.92 + grain * 0.12;
      return rgb.map((c) => c * k);
    },
  });
}

/** 땅 윗면: 풀밭에 흙이 드문드문 */
function meadowTexture() {
  const noise = tileNoise(47, 32);
  const random = seededRandom(53);
  return paintTexture("volcano-meadow", {
    size: 256,
    pixel(u, v) {
      const n = fbm(noise, u * 32, v * 32, 4);
      const dirt = THREE.MathUtils.smoothstep(fbm(noise, u * 8 + 11, v * 8 + 5, 3), 0.55, 0.68);
      const g = 0.8 + random() * 0.25;
      const grass = [80 + n * 50, 118 + n * 50, 58 + n * 26];
      const soil = [118 + n * 30, 96 + n * 24, 70 + n * 18];
      return grass.map((c, i) => (c + (soil[i] - c) * dirt) * g);
    },
  });
}

/** 화산 겉비탈: 빗물이 파 놓은 골이 비탈을 따라 길게 나 있다. 꼭대기 쪽은 검게 그을린 돌 */
function coneTexture() {
  const noise = tileNoise(59, 32);
  const random = seededRandom(61);
  return paintTexture("volcano-cone", {
    size: 256,
    pixel(u, v) {
      const gully = fbm(noise, u * 96, v * 6, 4);
      const n = fbm(noise, u * 192, v * 64, 3);
      const height = 1 - v; // 캔버스 아래(v=1)가 산기슭
      const burnt = THREE.MathUtils.smoothstep(height, 0.35, 0.85);
      const base = [122 + n * 40, 98 + n * 32, 78 + n * 26];
      const top = [62 + n * 30, 54 + n * 26, 52 + n * 24];
      const shade = 0.72 + gully * 0.5 + random() * 0.08;
      return base.map((c, i) => (c + (top[i] - c) * burnt) * shade);
    },
  });
}

/** 화산 자른 면: 용암과 화산재가 번갈아 쌓인 층이 비탈과 나란히 놓인다(성층 화산) */
function coneFaceTexture(width) {
  const noise = tileNoise(67, 32);
  const random = seededRandom(71);
  return paintTexture("volcano-cone-face", {
    size: 512,
    pixel(u, v) {
      const x = (u - 0.5) * width;
      const y = (1 - v) * CONE_H;
      const depth = slopeR(y) - Math.abs(x) + (fbm(noise, u * 24, v * 8, 3) - 0.5) * 0.18; // 비탈에서 안쪽으로 들어간 거리
      const band = (Math.max(depth, 0) / 0.8) % 1;
      const n = fbm(noise, u * 96, v * 48, 3);
      const lavaLayer = band < 0.5;
      // 굳은 용암층은 검회색, 화산재·자갈층은 붉은 갈색
      const rgb = lavaLayer ? [74 + n * 34, 68 + n * 30, 70 + n * 30] : [150 + n * 40, 98 + n * 30, 70 + n * 22];
      const edge = Math.min(band, 1 - band, Math.abs(band - 0.5)) < 0.02 ? 0.85 : 1;
      const k = (0.9 + random() * 0.16) * edge;
      return rgb.map((c) => c * k);
    },
  });
}

/** 녹은 암석: 밝게 끓는 곳과 살짝 식어 붉은 곳이 뒤섞인다. 빛나는 정도를 그대로 emissiveMap 으로 쓴다 */
function moltenTexture(key, crust) {
  const noise = tileNoise(key.length * 13, 6);
  return paintTexture(key, {
    size: 256,
    pixel(u, v) {
      const warp = fbm(noise, u * 6 + 3, v * 6, 3) * 1.5;
      const n = fbm(noise, u * 6 + warp, v * 6 - warp, 5);
      const crack = 1 - Math.min(Math.abs(n - 0.5) * (crust ? 5 : 4), 1); // 식은 껍질 사이로 갈라진 틈이 빛난다
      const hot = crust ? 0.3 + 0.7 * crack : 0.5 + 0.5 * crack;
      return [60 + hot * 195, 12 + hot * hot * 190, 4 + hot ** 3 * 120];
    },
  });
}

function glowTexture() {
  return paintTexture("volcano-glow", {
    size: 128,
    paint(ctx, size) {
      const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, "rgba(255, 140, 50, 0.9)");
      g.addColorStop(0.45, "rgba(255, 80, 20, 0.35)");
      g.addColorStop(1, "rgba(255, 60, 10, 0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    },
  });
}

function contactTexture() {
  return paintTexture("volcano-contact", {
    size: 128,
    paint(ctx, size) {
      const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, "rgba(30, 36, 52, 0.55)");
      g.addColorStop(0.55, "rgba(30, 36, 52, 0.25)");
      g.addColorStop(1, "rgba(30, 36, 52, 0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    },
  });
}

/** 울퉁불퉁한 바위 하나: 같은 자리 꼭짓점을 같은 값으로 밀어 면이 갈라지지 않는다 */
function boulderGeometry() {
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const noise = tileNoise(73, 16);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i += 1) {
    const k = 0.75 + 0.5 * noise(p.getX(i) * 2.3 + 4, p.getY(i) * 2.3 + p.getZ(i) * 1.7 + 4);
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.65, p.getZ(i) * k);
  }
  geometry.computeVertexNormals();
  return geometry;
}

const rock = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.95, ...extra });
const flat = (shape, material, z = 0.01) => {
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape, 24), material);
  mesh.position.z = z;
  return mesh;
};

export function createScene({ canvas, overlay, complete, signal }) {
  const renderer = getRenderer();
  renderer.localClippingEnabled = true; // 용암이 위에서부터 흘러내리는 모습을 자르는 면으로 그린다
  signal.addEventListener("abort", () => (renderer.localClippingEnabled = false));

  const scene = new THREE.Scene();
  useStudioLight(scene, 0.3);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 400);
  const controls = createOrbitControls(camera, canvas, { minDistance: 8, maxDistance: 50 });
  const framing = {
    direction: new THREE.Vector3(0.3, 0.42, 1).normalize(),
    wideTargetX: 0.4,
    narrowTargetX: 0.6,
    wideDistance: 24,
    narrowDistance: 36,
    targetY: 0.6,
    narrowTargetY: 2.6,
  };

  // 하늘: 맑은 낮. 분화하면 화산재 때문에 잿빛 노을로 어두워진다
  const CALM = [new THREE.Color(0x3d79c8), new THREE.Color(0xd6e6f4), new THREE.Color(0xbccddc)];
  const ASHY = [new THREE.Color(0x4a4452), new THREE.Color(0xe2b08c), new THREE.Color(0x9a8478)];
  const sky = createSkyDome({ top: CALM[0], horizon: CALM[1], bottom: CALM[2], sunDir: SUN_DIR.toArray(), sunGlow: 0.4, haze: 0.2, sunColor: 0xfff2dc });
  scene.add(sky);
  const skyU = sky.userData.uniforms;

  const hemi = new THREE.HemisphereLight(0xdce8ff, 0x3a2a1c, 0.8);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff4e6, 2.1);
  key.position.copy(SUN_DIR).multiplyScalar(26);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 4, far: 60 });
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 4;
  scene.add(key, key.target);

  /* 흔들릴 때 통째로 떨도록 땅과 화산을 한 묶음에 */
  const world = new THREE.Group();
  scene.add(world);

  // 땅 덩어리: 앞·옆 자른 면은 지층, 윗면은 풀밭. 6칸마다 한 장씩 붙도록 넓은 면의 무늬 좌표를 늘린다
  const crustGeometry = new THREE.BoxGeometry(HALF_W * 2, 6, DEPTH);
  const uv = crustGeometry.attributes.uv;
  for (const face of [2, 3, 4, 5]) for (let k = 0; k < 4; k += 1) uv.setX(face * 4 + k, uv.getX(face * 4 + k) * ((HALF_W * 2) / DEPTH));
  const strata = rock(0xffffff, { map: strataTexture(), roughness: 0.92 });
  const meadow = rock(0xffffff, { map: meadowTexture(), roughness: 1 });
  const underside = rock(0x2e2824);
  const crust = new THREE.Mesh(crustGeometry, [strata, strata, meadow, underside, strata, underside]);
  crust.position.set(0, -3, -DEPTH / 2);
  crust.receiveShadow = true;
  world.add(crust);
  // 땅 덩어리 아래 옅은 그림자: 허공에 뜬 모형이 아니라 받침 위에 놓인 듯 보인다
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF_W * 3.2, DEPTH * 3.4),
    new THREE.MeshBasicMaterial({ map: contactTexture(), transparent: true, depthWrite: false })
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.set(0, -6.4, -DEPTH / 2);
  scene.add(contact);

  // 화산: 뒤쪽 절반만 (앞은 잘라서 속이 보이게). 꼭대기에는 움푹한 분화구
  const profile = [];
  for (let i = 0; i <= 24; i += 1) {
    const y = (i / 24) * CONE_H;
    profile.push(new THREE.Vector2(slopeR(y) + (i === 0 ? 0.25 : 0), i === 0 ? -0.02 : y));
  }
  profile.push(new THREE.Vector2(CRATER_R * 0.8, CONE_H - 0.08), new THREE.Vector2(CRATER_R * 0.5, CRATER_FLOOR), new THREE.Vector2(0, CRATER_FLOOR));
  const cone = new THREE.Mesh(new THREE.LatheGeometry(profile, 72, Math.PI / 2, Math.PI), rock(0xffffff, { map: coneTexture(), side: THREE.DoubleSide }));
  cone.castShadow = cone.receiveShadow = true;
  cone.userData.body = {
    id: "cone",
    title: "🌋 화산",
    text: "마그마가 여러 번 뿜어져 나와 굳으면서 쌓인 산이에요. 꼭대기에는 움푹한 분화구가 있어요.",
  };
  world.add(cone);
  // 자른 면: 겉비탈과 똑같은 선을 따라 그린다
  const faceOutline = [];
  for (let i = 0; i <= 24; i += 1) {
    const y = (i / 24) * CONE_H;
    faceOutline.push(new THREE.Vector2(slopeR(y) + (i === 0 ? 0.25 : 0), y));
  }
  faceOutline.push(new THREE.Vector2(CRATER_R * 0.8, CONE_H - 0.08), new THREE.Vector2(CRATER_R * 0.5, CRATER_FLOOR));
  const half = faceOutline.slice();
  const coneShape = new THREE.Shape([...half, ...half.reverse().map((p) => new THREE.Vector2(-p.x, p.y))]);
  const faceWidth = (CONE_R + 0.25) * 2;
  const coneFace = flat(coneShape, rock(0xffffff, { map: coneFaceTexture(faceWidth) }), 0.005);
  const faceUv = coneFace.geometry.attributes.uv;
  for (let i = 0; i < faceUv.count; i += 1) faceUv.setXY(i, faceUv.getX(i) / faceWidth + 0.5, faceUv.getY(i) / CONE_H);
  coneFace.receiveShadow = true;
  world.add(coneFace);

  // 산기슭 둘레 바위: 크기를 가늠하게 하고 밋밋한 풀밭을 채운다
  const boulderRandom = seededRandom(79);
  const BOULDERS = 26;
  const boulders = new THREE.InstancedMesh(boulderGeometry(), rock(0x6a625a, { flatShading: true }), BOULDERS);
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const place = new THREE.Vector3();
  const scale = new THREE.Vector3();
  for (let i = 0; i < BOULDERS; i += 1) {
    const a = Math.PI * (1.05 + boulderRandom() * 0.9);
    const d = CONE_R + 0.4 + boulderRandom() * 3.6;
    place.set(THREE.MathUtils.clamp(Math.cos(a) * d, -HALF_W + 0.4, HALF_W - 0.4), 0, THREE.MathUtils.clamp(Math.sin(a) * d, -DEPTH + 0.4, -0.5));
    const r = 0.1 + boulderRandom() ** 2 * 0.32;
    quaternion.setFromEuler(euler.set(boulderRandom(), boulderRandom() * 6, boulderRandom()));
    boulders.setMatrixAt(i, matrix.compose(place, quaternion, scale.set(r * 1.2, r, r)));
  }
  boulders.castShadow = boulders.receiveShadow = true;
  world.add(boulders);

  // 자른 면 위의 마그마 방과 통로
  const magmaMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, map: moltenTexture("volcano-magma", false), emissive: 0xffffff, emissiveMap: moltenTexture("volcano-magma", false), emissiveIntensity: 0.3, roughness: 0.55 });
  magmaMaterial.map.repeat.set(0.35, 0.35);
  // 둥근 마그마 방 둘레를 조금씩 울퉁불퉁하게
  const blobNoise = tileNoise(83, 16);
  const chamberShape = new THREE.Shape(
    Array.from({ length: 64 }, (_, i) => {
      const a = (i / 64) * Math.PI * 2;
      const k = 1 + (blobNoise(i / 4, 3) - 0.5) * 0.16;
      return new THREE.Vector2(CHAMBER.x + Math.cos(a) * 2.6 * k, CHAMBER.y + Math.sin(a) * 1.1 * k);
    })
  );
  const chamber = flat(chamberShape, magmaMaterial, 0.02);
  chamber.userData.body = {
    id: "magma",
    title: "🔥 마그마",
    text: "땅속 깊은 곳에서 암석이 1000°C 넘게 뜨거워져 녹은 것이에요. 주변 암석보다 가벼워서 조금씩 위로 올라와요.",
  };
  // 마그마 둘레의 뜨거운 기운: 주변 암석이 붉게 달아오른다
  const heat = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 3.8),
    new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  heat.position.set(CHAMBER.x, CHAMBER.y, 0.012);
  const pipe = flat(new THREE.Shape([
    new THREE.Vector2(-PIPE_W / 2, PIPE_BOTTOM),
    new THREE.Vector2(PIPE_W / 2, PIPE_BOTTOM),
    new THREE.Vector2(PIPE_W / 2, CRATER_FLOOR),
    new THREE.Vector2(-PIPE_W / 2, CRATER_FLOOR),
  ]), rock(0x2a1f1a), 0.015);
  const rise = flat(new THREE.Shape([
    new THREE.Vector2(-PIPE_W / 2, 0),
    new THREE.Vector2(PIPE_W / 2, 0),
    new THREE.Vector2(PIPE_W / 2, 1),
    new THREE.Vector2(-PIPE_W / 2, 1),
  ]), magmaMaterial, 0.025);
  rise.position.y = PIPE_BOTTOM - 0.3;
  world.add(heat, chamber, pipe, rise);
  // 마그마 빛이 자른 면을 비춘다
  const chamberLight = new THREE.PointLight(0xff6a24, 0, 7, 1.6);
  chamberLight.position.set(CHAMBER.x, CHAMBER.y + 0.4, 1.1);
  const craterLight = new THREE.PointLight(0xff7a2a, 0, 9, 1.6);
  craterLight.position.set(0, CONE_H + 0.4, -0.2);
  world.add(chamberLight, craterLight);

  // 용암: 자른 면 위 화산 양쪽 비탈을 따라 흘러내린다. 위에서부터 보이게 자르는 면을 내린다
  const lavaClip = new THREE.Plane(new THREE.Vector3(0, 1, 0), -CONE_H);
  const lavaMap = moltenTexture("volcano-lava", true);
  const lavaMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, map: lavaMap, emissive: 0xffffff, emissiveMap: lavaMap, emissiveIntensity: 1.4, roughness: 0.7, clippingPlanes: [lavaClip] });
  const lava = new THREE.Group();
  const lavaNoise = tileNoise(89, 16);
  for (const side of [1, -1]) {
    const v = (x, y) => new THREE.Vector2(side * x, y);
    const outer = [];
    const inner = [];
    for (let i = 20; i >= 0; i -= 1) {
      const y = (i / 20) * CONE_H;
      const lump = 0.22 + lavaNoise(i * 0.7, side + 4) * 0.18; // 흐르는 두께가 들쭉날쭉
      outer.push(v(slopeR(y) + lump, y + 0.06));
      inner.unshift(v(Math.max(slopeR(y) - 0.16, CRATER_R - 0.12), y - 0.02));
    }
    const strip = [v(CRATER_R - 0.12, CONE_H + 0.06), ...outer, v(CONE_R + 2.2, 0.12), v(CONE_R + 2.35, 0.05), v(CONE_R + 2.2, -0.02), ...inner];
    if (side < 0) strip.reverse(); // 거울로 뒤집으면 꼭짓점 도는 방향도 뒤집힌다
    lava.add(flat(new THREE.Shape(strip), lavaMaterial, 0.03));
  }
  lava.visible = false;
  world.add(lava);

  /* ---- 화산재 기둥, 날아가는 불똥, 분화 전 새어 나오는 가스 ---- */
  const ash = createPuffs(300, { color: 0x5e5650, size: 6 });
  const embers = createPuffs(160, { color: 0xff8a30, size: 0.32, blending: THREE.AdditiveBlending });
  const gas = createPuffs(60, { color: 0xeef0f2, size: 1.8 });
  scene.add(gas.points, ash.points, embers.points);
  const vent = new THREE.Vector3();

  /* ---- 지진파: 진원에서 퍼지는 고리 (땅속에서만 보이게) ---- */
  const groundClip = [
    new THREE.Plane(new THREE.Vector3(0, -1, 0), 0), // 땅 위
    new THREE.Plane(new THREE.Vector3(0, 1, 0), 6), // 땅 덩어리 아래
    new THREE.Plane(new THREE.Vector3(-1, 0, 0), HALF_W), // 오른쪽 끝
    new THREE.Plane(new THREE.Vector3(1, 0, 0), HALF_W), // 왼쪽 끝
  ];
  const waves = Array.from({ length: 6 }, () => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.94, 1, 64),
      new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0, depthWrite: false, clippingPlanes: groundClip })
    );
    ring.position.copy(FOCUS);
    ring.visible = false;
    ring.userData.r = 0;
    world.add(ring);
    return ring;
  });
  const focusDot = new THREE.Mesh(new THREE.CircleGeometry(0.22, 24), new THREE.MeshBasicMaterial({ color: 0xffd34d }));
  focusDot.position.copy(FOCUS).setZ(0.04);
  focusDot.visible = false;
  world.add(focusDot);
  let nextWave = 0;
  let waveTimer = 0;

  /* ---- 화면 위 글씨 ---- */
  const labels = {
    magma: createLabel(overlay, "마그마", "warm"),
    focus: createLabel(overlay, "진원", "shadow"),
    epicenter: createLabel(overlay, "진앙", "shadow"),
    lava: createLabel(overlay, "용암", "warm"),
    ash: createLabel(overlay, "화산재", "season"),
  };
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">🌋 땅속 마그마</p>
    <svg class="gauge" viewBox="0 0 200 46" role="img" aria-label="마그마가 차오른 정도">
      <rect width="200" height="46" fill="#0d1436"/>
      <rect x="12" y="20" width="176" height="12" rx="6" fill="#1e2a5c"/>
      <rect class="fill" x="12" y="20" height="12" rx="6" fill="#ff6a2a"/>
      <line x1="${12 + 176 * QUAKE_FROM}" y1="14" x2="${12 + 176 * QUAKE_FROM}" y2="38" stroke="#ffe08a" stroke-width="1.5"/>
      <line x1="${12 + 176 * ERUPT_FROM}" y1="14" x2="${12 + 176 * ERUPT_FROM}" y2="38" stroke="#ff6b8b" stroke-width="1.5"/>
      <text x="${12 + 176 * QUAKE_FROM}" y="11" text-anchor="middle" font-size="9" fill="#ffe08a">흔들림</text>
      <text x="${12 + 176 * ERUPT_FROM}" y="11" text-anchor="middle" font-size="9" fill="#ff9ab0">분화</text>
    </svg>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const gaugeFill = hud.querySelector(".fill");
  const hudValue = hud.querySelector(".hud__value");
  const hudSub = hud.querySelector(".hud__sub");
  const TEXTS = {
    quiet: ["땅속이 조용해요", "마그마가 땅속 깊은 곳에 모여 있어요"],
    rising: ["마그마가 올라오고 있어요", "녹은 암석은 가벼워서 위로 올라와요"],
    quake: ["땅이 흔들려요! 지진이에요", "올라오는 마그마가 땅을 밀어서 흔들려요"],
    erupt: ["화산이 분화했어요!", "용암이 흐르고 화산재가 하늘로 솟아요"],
  };
  let shownStage = "";

  const anchor = new THREE.Vector3();
  let fill = 0.2;
  let clock = 0.2 * 24;
  let time = 0;
  let gloom = 0; // 하늘을 덮은 화산재 정도(0~1): 분화가 멎어도 천천히 걷힌다

  return {
    scene,
    camera,
    controls,
    pickTargets: [chamber, cone],

    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      applyResponsiveFraming(camera, controls, width, height, framing);
    },

    update(dt, state) {
      if (state.paused) {
        fill = state.slider / 100;
      } else {
        clock = (clock + dt * state.speed) % CYCLE;
        fill = Math.min(clock / 24, 1);
        state.slider = Math.round(fill * 100);
      }
      const stage = volcanoStage(fill);
      if (state.paused && stage === "quake") complete("quake");
      if (state.paused && stage === "erupt") complete("erupt");
      const t = state.paused ? dt : dt * state.speed;
      time += t;

      // 마그마: 차오를수록 통로를 따라 올라가고 밝아진다. 끓는 듯 살짝 일렁인다
      const reach = Math.min(fill / ERUPT_FROM, 1);
      rise.scale.y = Math.max(reach * (CRATER_FLOOR + 0.1 - PIPE_BOTTOM + 0.3), 0.001);
      const pulse = 1 + Math.sin(time * 2.4) * 0.08 + Math.sin(time * 5.1) * 0.04;
      magmaMaterial.emissiveIntensity = (0.3 + 0.9 * fill) * pulse;
      magmaMaterial.map.offset.set(time * 0.03, time * 0.05);
      heat.material.opacity = (0.25 + 0.6 * fill) * pulse;
      chamberLight.intensity = (1.5 + 5 * fill) * pulse;

      // 분화: 용암이 꼭대기부터 흘러내리고 화산재가 솟는다
      const erupt = stage === "erupt" ? (fill - ERUPT_FROM) / (1 - ERUPT_FROM) : 0;
      lava.visible = erupt > 0;
      lavaClip.constant = -(CONE_H + 0.1) * (1 - erupt) + 0.03;
      lavaMap.offset.y = time * 0.18; // 껍질 무늬가 비탈을 따라 흘러내린다
      craterLight.intensity = erupt > 0 ? (6 + 10 * erupt) * (0.85 + Math.random() * 0.3) : reach >= 1 ? 3 : 0;
      if (erupt > 0 && t > 0) {
        vent.set(0, CONE_H + 0.1, -0.5);
        // 화산재는 위로 솟다가 바람에 오른쪽으로 날려 퍼지고, 무거운 암석 조각(불똥)은 금방 떨어진다
        ash.burst(vent, Math.floor(t * 45 * (0.5 + erupt) + Math.random()), () => [0.3 + (Math.random() - 0.35) * 2.4, 2.4 + Math.random() * 1.8, -0.2 - Math.random() * 1.2], 4.5, 0.8 + erupt * 0.6);
        embers.burst(vent, Math.floor(t * 50 * (0.5 + erupt) + Math.random()), () => [(Math.random() - 0.5) * 2.4, 3.2 + Math.random() * 2.6, -Math.random() * 0.8], 2.2);
      } else if (stage === "quake" && t > 0 && Math.random() < t * 6) {
        // 분화 직전에는 분화구에서 하얀 가스가 조금씩 새어 나온다
        gas.burst(vent.set(0, CRATER_FLOOR, -0.4), 1, () => [0.2 + Math.random() * 0.3, 0.8 + Math.random() * 0.6, -Math.random() * 0.3], 3);
      }
      ash.step(t, -0.1, 0.7);
      embers.step(t, 3.5, 0, 0);
      gas.step(t, -0.1, 0.3);

      // 하늘: 화산재가 퍼지면 어둑해진다
      gloom = THREE.MathUtils.clamp(gloom + (erupt > 0 ? t * 0.4 : -t * 0.15), 0, 0.55);
      skyU.top.value.copy(CALM[0]).lerp(ASHY[0], gloom);
      skyU.horizon.value.copy(CALM[1]).lerp(ASHY[1], gloom);
      skyU.bottom.value.copy(CALM[2]).lerp(ASHY[2], gloom);
      key.intensity = 2.1 - gloom * 0.9;

      // 지진: 땅이 떨고, 진원에서 고리가 퍼진다
      const quaking = stage === "quake" || stage === "erupt";
      const shake = quaking ? (stage === "quake" ? 0.07 : 0.035) : 0;
      world.position.set(Math.sin(time * 53) * shake, Math.sin(time * 41) * shake * 0.5, 0);
      focusDot.visible = quaking;
      waveTimer -= t;
      if (quaking && waveTimer <= 0) {
        waveTimer = 0.55;
        const ring = waves[nextWave];
        nextWave = (nextWave + 1) % waves.length;
        ring.userData.r = 0.2;
        ring.visible = true;
      }
      for (const ring of waves) {
        if (!ring.visible) continue;
        const r = (ring.userData.r += t * 3.2);
        ring.scale.setScalar(r);
        ring.material.opacity = Math.max(0, 0.8 * (1 - r / 9));
        if (r > 9) ring.visible = false;
      }
      controls.update();

      if (stage !== shownStage) {
        shownStage = stage;
        [hudValue.textContent, hudSub.textContent] = TEXTS[stage];
        hud.dataset.time = quaking ? "sunset" : "day";
      }
      gaugeFill.setAttribute("width", (176 * fill).toFixed(1));

      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const show = !isZoomedOut(controls);
      anchor.set(CHAMBER.x - 3.4, CHAMBER.y, 0.05);
      labels.magma.place(anchor, camera, width, height, show);
      anchor.copy(FOCUS).add(world.position).setX(FOCUS.x + 1.1);
      labels.focus.place(anchor, camera, width, height, show && quaking);
      anchor.set(FOCUS.x, 0.55, 0);
      labels.epicenter.place(anchor, camera, width, height, show && quaking);
      anchor.set(-(CONE_R * 0.75 + 1.2), CONE_H * 0.35, 0.05); // 왼쪽 비탈: 오른쪽은 진앙 이름표 자리
      labels.lava.place(anchor, camera, width, height, show && erupt > 0.3);
      anchor.set(1.6, CONE_H + 3.6, -0.6);
      labels.ash.place(anchor, camera, width, height, show && erupt > 0.15);
    },
  };
}
