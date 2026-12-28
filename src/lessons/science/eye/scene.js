import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { createSkyDome, fbm, paintTexture, seededRandom, tileNoise, useStudioLight } from "../../../shared/three/look.js";
import { distanceAt, formatDistance, lensImage, PUPIL_MM, pupilStep } from "../../../shared/vision.js";

/* 오른쪽 눈을 옆에서 보고, 카메라 쪽(z > 0) 절반을 잘라 낸 모형이다. z = 0 이 잘린 면.
   화면 왼쪽(-x)이 눈 앞(각막), 오른쪽(+x)이 눈 뒤(망막). 1칸 = 6 mm 라서 눈알 지름 4칸 = 약 2.4 cm.
   눈 부분의 좌표는 [r, a] 로 적는다: a 는 눈 가운데에서 뒤쪽(+x)으로 잰 거리, r 은 축에서 떨어진 거리 */
const EX = 2.6; // 눈알 가운데 x
const DEG = Math.PI / 180;
const R_SCLERA = 2.0;
const R_CHOROID = 1.9;
const R_RETINA = 1.84;
const R_INNER = 1.76; // 망막 안쪽 면: 빛이 닿는 곳
const FRONT_END = 150 * DEG; // 공막이 각막과 만나는 곳 (뒤쪽 끝에서 잰 각)
const RETINA_END = 125 * DEG; // 망막·맥락막이 끝나고 섬모체가 시작되는 곳
const CORNEA_A = -0.901; // 각막 둥근 면의 가운데: 공막보다 더 볼록하다 (반지름 7.8 mm)
const CORNEA_R = 1.3;
const IRIS_A = -1.6;
const LENS_A = -1.12;
const LENS_X = EX + LENS_A;
const PUPIL_X = EX + IRIS_A;
const V_EYE = R_INNER - LENS_A; // 수정체에서 망막까지
const IRIS_MIN = 0.1; // 동공 반지름(칸) 모양 바꾸기 범위: 지름 1.2 mm ~ 9 mm
const IRIS_MAX = 0.75;
const TREE_H = 1.5;
const U_NEAR = 2.4; // 막대 왼쪽 끝(15 cm)일 때 수정체와 나무 사이 (화면에서는 거리를 줄여 그렸다)
const U_FAR = { wide: 6.0, narrow: 4.2 }; // 오른쪽 끝(6 m). 좁은 화면은 나무를 더 당겨 눈을 크게 보여 준다
const P_NEAR = 1 / U_NEAR + 1 / V_EYE;
const focusPower = (u) => 1 / u + 1 / V_EYE;
const RAY_Z = 0.035; // 빛줄기는 잘린 면 바로 앞에 그려 단면과 겹쳐 깜빡이지 않게
const STEPS = 24;

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const arc = (R, from, to, n) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = from + ((to - from) * i) / n;
    return [R * Math.sin(t), R * Math.cos(t)];
  });

/* ---------------- 이름표와 눌렀을 때 설명 ---------------- */

const BODIES = {
  cornea: { id: "cornea", title: "👁️ 각막", text: "눈 맨 앞의 투명하고 둥근 막이에요. 빛이 처음 지나가는 창문이자, 눈에 들어오는 빛을 가장 많이 꺾어 주는 곳이에요. 핏줄이 없어서 유리처럼 맑아요." },
  iris: { id: "iris", title: "🟤 홍채", text: "동공 둘레의 색깔 있는 근육이에요. 밝으면 넓어져 동공을 작게, 어두우면 좁아져 동공을 크게 만들어 들어오는 빛의 양을 조절해요. 무늬가 사람마다 달라서 지문처럼 쓰이기도 해요." },
  pupil: { id: "pupil", title: "⚫ 동공", text: "홍채 가운데 뚫린 구멍이에요. 빛은 이 구멍으로 눈 안에 들어가요. 안쪽이 어두워서 까맣게 보여요. 밝은 곳에서는 약 2~4 mm, 어두운 곳에서는 약 6~8 mm 로 크기가 바뀌어요." },
  lens: { id: "lens", title: "🔍 수정체", text: "볼록 렌즈처럼 빛을 꺾어 망막에 상이 맺히게 해요. 말랑말랑해서 가까운 것을 볼 때는 두꺼워지고, 먼 것을 볼 때는 얇아져요." },
  ciliary: { id: "ciliary", title: "💪 섬모체", text: "수정체 둘레를 고리처럼 둘러싼 근육이에요. 가는 실(진대)로 수정체를 붙잡고 있어요. 가까운 것을 볼 때 수축하면 진대가 느슨해져 수정체가 두꺼워지고, 먼 것을 볼 때 이완하면 진대가 당겨져 수정체가 얇아져요." },
  retina: { id: "retina", title: "🟠 망막", text: "눈 안쪽 벽을 덮은 얇은 막이에요. 빛을 느끼는 시각 세포가 1억 개 넘게 빽빽이 모여 있어서, 맺힌 상을 신호로 바꿔 시각 신경으로 보내요." },
  blind: { id: "blind", title: "🕳️ 맹점", text: "시각 신경이 눈 밖으로 빠져나가는 자리예요. 여기에는 시각 세포가 없어서 빛이 맺혀도 보이지 않아요. 정보판의 「👁️ 맹점 찾기」로 내 눈의 맹점을 직접 찾아보세요!" },
  nerve: { id: "nerve", title: "⚡ 시각 신경", text: "망막의 시각 세포가 만든 신호를 뇌로 전하는 신경 다발이에요. 신호가 뇌 뒤쪽에 닿으면 뇌가 '나무구나!' 하고 알아봐요." },
  image: { id: "image", title: "🙃 거꾸로 맺힌 상", text: "수정체를 지난 빛은 위아래와 좌우가 뒤집혀 망막에 맺혀요. 나무 꼭대기에서 온 빛(초록)은 망막 아래쪽에, 밑동에서 온 빛(주황)은 위쪽에 닿아요. 뇌가 신호를 해석해 똑바로 선 나무로 느껴요." },
  sclera: { id: "sclera", title: "⚪ 공막", text: "눈의 흰자위를 이루는 질기고 하얀 막이에요. 눈알의 둥근 모양을 지키고 안쪽을 보호해요." },
  choroid: { id: "choroid", title: "🟣 맥락막", text: "공막과 망막 사이의 검붉은 막이에요. 핏줄이 많아 망막에 영양분을 주고, 색소가 많아 눈 안을 어둡게 만들어 빛이 이리저리 흩어지지 않게 해요." },
  tree: { id: "tree", title: "🌳 나무", text: "햇빛이 나무에 부딪혀 사방으로 튕겨 나가요. 그 가운데 눈으로 들어온 빛 덕분에 나무가 보여요. 막대로 나무까지 거리를 바꿔 보세요." },
};

// 이름표: part 는 가리키는 곳, at 은 이름표 자리 (눈 좌표 [a, y]). narrow 가 false 면 좁은 화면에서 숨긴다
const PARTS = [
  { id: "cornea", text: "각막", part: [-2.05, 0.62], at: [-2.65, 1.75], narrow: false },
  { id: "iris", text: "홍채", part: [-1.6, 0.82], at: [-1.75, 2.35], narrow: true },
  { id: "ciliary", text: "섬모체", part: [-1.28, 1.22], at: [-0.75, 2.55], narrow: false },
  { id: "pupil", text: "동공", part: [-1.62, -0.2], at: [-2.6, -1.85], narrow: true },
  { id: "lens", text: "수정체", part: [-1.1, -0.42], at: [-1.15, -2.5], narrow: true },
  { id: "retina", text: "망막", part: [0.88, 1.5], at: [1.55, 2.5], narrow: false },
  { id: "blind", text: "맹점", part: null, at: [2.6, -0.75], narrow: true },
  { id: "nerve", text: "시각 신경", part: null, at: [2.9, -2.6], narrow: false },
];

// 나무(가장 멀 때)부터 오른쪽 이름표까지 들어가는 상자: 가운데 x, 너비, 높이
const CONTENT = { wide: { x: 0.55, width: 12.2, height: 5.8 }, narrow: { x: 1.4, width: 9.8, height: 5.6 } };
const HINT_SPACE = 50; // 좁은 화면 아래쪽 안내 문구 자리(px)
const VIEW_DIR = new THREE.Vector3(-0.2, 0.16, 1).normalize();

/* ---------------- 절차적 질감 ---------------- */

const glowTexture = () =>
  paintTexture("eye-glow", {
    size: 128,
    paint(ctx, size) {
      const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.35, "rgba(255,255,255,0.4)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    },
  });

/** 홍채: 앞면(v 0~0.25)은 동공 쪽 호박색 → 바깥 갈색 결, 뒷면은 짙은 색소 */
const irisTexture = () => {
  const noise = tileNoise(23, 32);
  return paintTexture("eye-iris", {
    size: 256,
    pixel(u, v) {
      if (v > 0.3) return [52, 28, 22];
      const k = clamp01(v / 0.25);
      const streak = 0.82 + 0.18 * Math.sin(u * Math.PI * 2 * 36 + fbm(noise, u * 24, v * 4, 3) * 9);
      const ring = k < 0.3 ? 1.25 : 1;
      return [(200 - 120 * k) * streak * ring, (132 - 86 * k) * streak * ring, (58 - 34 * k) * streak];
    },
  });
};

/** 망막 안쪽: 따뜻한 주황빛에 얼룩덜룩한 결 */
const retinaTexture = () => {
  const noise = tileNoise(61, 32);
  return paintTexture("eye-retina", {
    size: 256,
    pixel(u, v) {
      const n = fbm(noise, u * 14, v * 14, 4);
      const k = 0.86 + 0.2 * n;
      return [250 * k, 134 * k, 96 * k];
    },
  });
};

/** 잎: 초록에 밝고 어두운 잎 무리 */
const leafTexture = () => {
  const noise = tileNoise(9, 16);
  return paintTexture("eye-leaf", {
    size: 128,
    pixel(u, v) {
      const n = fbm(noise, u * 8, v * 8, 3);
      const k = 0.78 + 0.34 * n;
      return [86 * k, 186 * k, 92 * k];
    },
  });
};

/* ---------------- 반으로 자른 회전체 ---------------- */

/** 윤곽 [r, a] 를 축 둘레로 반 바퀴(z ≤ 0 쪽)만 돌린 면 */
function halfLathe(profile, segments = 64) {
  const geometry = new THREE.LatheGeometry(
    profile.map(([r, a]) => new THREE.Vector2(r, a)),
    segments,
    Math.PI / 2,
    Math.PI
  );
  geometry.rotateZ(-Math.PI / 2); // 축(y)을 x 로: [r, a] → (a, ∓r, z ≤ 0)
  geometry.computeVertexNormals();
  return geometry;
}

/** 잘린 면(z = 0) 뚜껑: 윤곽 모양 그대로 위(+r)와 아래(-r) 두 장. 모양을 바꿔도 같은 삼각형(tris)으로 나눈다 */
function capGeometry(profile, tris) {
  const n = profile.length;
  const pos = new Float32Array(n * 6);
  profile.forEach(([r, a], i) => {
    pos.set([a, r, 0], i * 3);
    pos.set([a, -r, 0], (n + i) * 3);
  });
  const index = [];
  const area = (i, j, k) =>
    (pos[j * 3] - pos[i * 3]) * (pos[k * 3 + 1] - pos[i * 3 + 1]) - (pos[k * 3] - pos[i * 3]) * (pos[j * 3 + 1] - pos[i * 3 + 1]);
  for (const [i, j, k] of tris) {
    for (const o of [0, n]) {
      // 카메라(+z) 쪽에서 볼 때 반시계 방향이 앞면이 되게
      if (area(i + o, j + o, k + o) >= 0) index.push(i + o, j + o, k + o);
      else index.push(i + o, k + o, j + o);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 6).map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 4), 2));
  geometry.setIndex(index);
  return geometry;
}

/** 단면이 있는 반쪽 덩어리(수정체·홍채·섬모체·각막). variant 윤곽을 주면 set(k) 로 그 모양까지 부드럽게 바뀐다 */
function halfSolid(profile, material, variant = null) {
  const loop = (p) => [...p, p[0]];
  const tris = THREE.ShapeUtils.triangulateShape(profile.map(([r, a]) => new THREE.Vector2(a, r)), []);
  const side = halfLathe(loop(profile));
  const cap = capGeometry(profile, tris);
  if (variant) {
    const s = halfLathe(loop(variant));
    side.morphAttributes.position = [s.attributes.position];
    side.morphAttributes.normal = [s.attributes.normal];
    cap.morphAttributes.position = [capGeometry(variant, tris).attributes.position];
  }
  const meshes = [new THREE.Mesh(side, material), new THREE.Mesh(cap, material)];
  return {
    meshes,
    set(k) {
      for (const mesh of meshes) mesh.morphTargetInfluences[0] = k;
    },
  };
}

/** 단면의 띠(공막·맥락막·망막): 바깥 반지름과 안쪽 반지름 사이, 뒤쪽 끝을 지나 위에서 아래까지 이어진 C 모양 */
function bandGeometry(rOut, rIn, end) {
  const points = [...arc(rOut, end, -end, 60), ...arc(rIn, -end, end, 60)].map(([s, c]) => new THREE.Vector2(c, s));
  return new THREE.ShapeGeometry(new THREE.Shape(points));
}

/** 수정체 윤곽: 뒤쪽 끝에서 가장자리(적도)를 지나 앞쪽 끝까지. 뒷면이 앞면보다 더 볼록하다 */
const lensProfile = ({ equator, front, back }, n = 24) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = (Math.PI * i) / n;
    return [equator * Math.sin(t), LENS_A + (t < Math.PI / 2 ? back : front) * Math.cos(t)];
  });

/** 동글동글한 나무 (키 1.5, 밑동이 y = -0.75). 망막에 맺힌 상도 같은 모양을 뒤집어 쓴다 */
function buildTree(trunkMaterial, crownMaterial) {
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.13, 0.8, 14), trunkMaterial);
  trunk.position.y = -0.35;
  tree.add(trunk);
  const ball = new THREE.IcosahedronGeometry(1, 3);
  for (const [x, y, z, r] of [[0, 0.2, 0, 0.42], [-0.27, 0.07, 0.06, 0.3], [0.28, 0.1, -0.04, 0.32], [0.02, 0.45, 0.02, 0.3]]) {
    const crown = new THREE.Mesh(ball, crownMaterial);
    crown.position.set(x, y, z);
    crown.scale.setScalar(r);
    tree.add(crown);
  }
  return tree;
}

export function createScene({ canvas, overlay, complete, signal, pick, resume }) {
  const scene = new THREE.Scene();
  useStudioLight(scene, 0.6);
  const sky = createSkyDome({ top: 0xa9d8ff, horizon: 0xfdf3e3, bottom: 0xe6ecf8, exponent: 0.7, sunDir: [-0.55, 0.5, -0.65], sunColor: 0xfff1c4, sunSize: 0.02, sunGlow: 0.5, haze: 0.15 });
  scene.add(sky);
  const skyU = sky.userData.uniforms;
  const SKY = {
    bright: { top: new THREE.Color(0xa9d8ff), horizon: new THREE.Color(0xfdf3e3), bottom: new THREE.Color(0xe6ecf8), sun: new THREE.Color(0xfff1c4) },
    dark: { top: new THREE.Color(0x060a1e), horizon: new THREE.Color(0x1a2348), bottom: new THREE.Color(0x0b1027), sun: new THREE.Color(0xbfcaff) },
  };

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 400);
  const controls = createOrbitControls(camera, canvas, { minDistance: 4, maxDistance: 32 });
  controls.minAzimuthAngle = -1.1; // 뒤쪽은 잘라 낸 모형의 바깥 껍질이라 앞쪽만 돌려 본다
  controls.maxAzimuthAngle = 1.1;

  const hemi = new THREE.HemisphereLight(0xfff8ee, 0x8a90b8, 0.95);
  const key = new THREE.DirectionalLight(0xfff2e0, 2.2);
  key.position.set(-6, 7, 9);
  const rim = new THREE.DirectionalLight(0xbfd4ff, 1.1); // 뒤에서 비추는 빛이 눈알 테두리를 살린다
  rim.position.set(6, 3, -8);
  scene.add(hemi, key, rim);

  // 눈 뒤에 은은한 빛 번짐: 밝은 배경에서도 눈알이 떠 보이게
  const backGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffd6c4, transparent: true, opacity: 0.35, depthWrite: false }));
  backGlow.position.set(EX, 0, -3);
  backGlow.scale.setScalar(8.5);
  scene.add(backGlow);

  const pickTargets = [];
  const pickable = (object, body) => {
    object.userData.body = body;
    pickTargets.push(object);
    return object;
  };
  const touch = (geometry, body, parent, position) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
    mesh.visible = false;
    mesh.position.copy(position);
    parent.add(mesh);
    return pickable(mesh, body);
  };

  /* ---- 눈알: 벽(공막·맥락막·망막)과 잘린 면 ---- */
  const eye = new THREE.Group();
  eye.position.x = EX;
  scene.add(eye);

  const scleraMaterial = new THREE.MeshPhysicalMaterial({ color: 0xfbf7f1, roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.25, sheen: 0.5, sheenColor: 0xffe6e0, side: THREE.DoubleSide });
  eye.add(pickable(new THREE.Mesh(halfLathe(arc(R_SCLERA, 0, FRONT_END, 48)), scleraMaterial), BODIES.sclera));
  const retinaMaterial = new THREE.MeshStandardMaterial({ map: retinaTexture(), roughness: 0.55, side: THREE.DoubleSide });
  eye.add(pickable(new THREE.Mesh(halfLathe(arc(R_INNER, 0, RETINA_END, 40)), retinaMaterial), BODIES.retina));

  const band = (rOut, rIn, end, color, body) =>
    eye.add(pickable(new THREE.Mesh(bandGeometry(rOut, rIn, end), new THREE.MeshStandardMaterial({ color, roughness: 0.6 })), body));
  band(R_SCLERA, R_CHOROID, FRONT_END, 0xf4efe6, BODIES.sclera);
  band(R_CHOROID, R_RETINA, RETINA_END, 0x6e2c48, BODIES.choroid);
  band(R_RETINA, R_INNER, RETINA_END, 0xff8f6a, BODIES.retina);

  /* ---- 각막·홍채·수정체·섬모체 ---- */
  const corneaArc = (R, rMax) =>
    Array.from({ length: 21 }, (_, i) => {
      const r = (rMax * i) / 20;
      return [r, CORNEA_A - Math.sqrt(R * R - r * r)];
    });
  const cornea = halfSolid(
    [...corneaArc(CORNEA_R, 1.0), ...corneaArc(CORNEA_R - 0.06, 0.95).reverse()],
    new THREE.MeshPhysicalMaterial({ color: 0xd8f1ff, transparent: true, opacity: 0.34, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.05, depthWrite: false, side: THREE.DoubleSide })
  );
  cornea.meshes.forEach((m) => {
    m.renderOrder = 5;
    eye.add(pickable(m, BODIES.cornea));
  });

  const irisQuad = (pr) => [[pr, IRIS_A - 0.025], [0.95, IRIS_A - 0.04], [0.95, IRIS_A + 0.04], [pr, IRIS_A + 0.025]];
  const iris = halfSolid(irisQuad(IRIS_MIN), new THREE.MeshStandardMaterial({ map: irisTexture(), roughness: 0.6, side: THREE.DoubleSide }), irisQuad(IRIS_MAX));
  iris.meshes.forEach((m) => eye.add(pickable(m, BODIES.iris)));
  touch(new THREE.SphereGeometry(0.32, 12, 8), BODIES.pupil, eye, new THREE.Vector3(IRIS_A - 0.08, 0, 0.1));

  const LENS_FAR = { equator: 0.75, front: 0.24, back: 0.32 };
  const LENS_NEAR = { equator: 0.7, front: 0.36, back: 0.4 }; // 실제(0.5 mm 안팎 두꺼워짐)보다 크게 바꿔 그렸다
  const lensMaterial = new THREE.MeshPhysicalMaterial({ color: 0xcfeeff, transparent: true, opacity: 0.62, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05, sheen: 0.6, sheenColor: 0xffffff, depthWrite: false, side: THREE.DoubleSide });
  const lens = halfSolid(lensProfile(LENS_FAR), lensMaterial, lensProfile(LENS_NEAR));
  lens.meshes.forEach((m) => {
    m.renderOrder = 4;
    eye.add(pickable(m, BODIES.lens));
  });

  const CILIARY_FAR = [[1.556, -1.09], [1.296, -1.39], [0.95, -1.645], [0.965, -1.53], [1.02, -1.26], [1.33, -1.13]];
  const CILIARY_NEAR = [[1.556, -1.09], [1.296, -1.39], [0.95, -1.645], [0.92, -1.52], [0.9, -1.27], [1.25, -1.15]];
  const ciliaryMaterial = new THREE.MeshStandardMaterial({ color: 0xc8566e, roughness: 0.5, emissive: 0xff3a5a, emissiveIntensity: 0, side: THREE.DoubleSide });
  const ciliary = halfSolid(CILIARY_FAR, ciliaryMaterial, CILIARY_NEAR);
  ciliary.meshes.forEach((m) => eye.add(pickable(m, BODIES.ciliary)));

  // 진대: 섬모체 끝에서 수정체 가장자리로 이어진 가는 실. 멀리 볼 때 팽팽, 가까이 볼 때 느슨하게 처진다
  const around = (r, a, phi) => new THREE.Vector3(a, -r * Math.sin(phi), r * Math.cos(phi));
  const zonules = ([tipR, tipA], equator, sag) =>
    mergeGeometries(
      Array.from({ length: 9 }, (_, i) => {
        const phi = Math.PI / 2 + (Math.PI * i) / 8;
        const from = around(tipR, tipA, phi);
        const to = around(equator, LENS_A, phi);
        const mid = around((tipR + equator) / 2 - sag * 0.5, (tipA + LENS_A) / 2 + sag, phi);
        return new THREE.TubeGeometry(new THREE.CatmullRomCurve3([from, mid, to]), 10, 0.014, 5);
      })
    );
  const zonuleGeometry = zonules([1.02, -1.26], LENS_FAR.equator, 0);
  zonuleGeometry.morphAttributes.position = [zonules([0.9, -1.27], LENS_NEAR.equator, 0.07).attributes.position];
  const zonuleMesh = new THREE.Mesh(zonuleGeometry, new THREE.MeshStandardMaterial({ color: 0xfff1d6, roughness: 0.4, emissive: 0x5a4020, emissiveIntensity: 0.3 }));
  eye.add(pickable(zonuleMesh, BODIES.ciliary));

  /* ---- 맹점(시각 신경 원판)·핏줄·시각 신경 ---- */
  // 실제 맹점은 가운데(황반)에서 코 쪽에 있다. 잘린 모형에서 보이면서 나무의 상을 가리지 않게 뒤쪽 아래에 두었다
  const discDir = new THREE.Vector3(1, -1, -0.5).normalize();
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.22, 28), new THREE.MeshStandardMaterial({ color: 0xfff0b8, emissive: 0x8a6a18, emissiveIntensity: 0.35, roughness: 0.5 }));
  disc.position.copy(discDir).multiplyScalar(R_INNER - 0.012);
  disc.lookAt(0, 0, 0);
  eye.add(pickable(disc, BODIES.blind));
  touch(new THREE.SphereGeometry(0.38, 12, 8), BODIES.blind, eye, discDir.clone().multiplyScalar(R_INNER - 0.2));

  const vesselRandom = seededRandom(5);
  const vessels = [[70, 15], [88, 55], [60, 100], [78, 165], [45, 140], [98, 105], [40, 40]].map(([theta, psi]) => {
    const target = new THREE.Vector3(Math.cos(theta * DEG), Math.sin(theta * DEG) * Math.cos(psi * DEG), -Math.sin(theta * DEG) * Math.sin(psi * DEG));
    const wobble = (vesselRandom() - 0.5) * 0.25;
    const points = Array.from({ length: 10 }, (_, i) => {
      const s = i / 9;
      const p = discDir.clone().lerp(target, s);
      p.y += Math.sin(s * Math.PI) * wobble;
      return p.normalize().multiplyScalar(R_INNER - 0.006);
    });
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 30, 0.017, 5);
  });
  eye.add(pickable(new THREE.Mesh(mergeGeometries(vessels), new THREE.MeshStandardMaterial({ color: 0xb3203a, roughness: 0.45 })), BODIES.retina));

  const nerveEnd = new THREE.Vector3(3.3, -1.95, -0.8);
  const nerveCurve = new THREE.CatmullRomCurve3([
    discDir.clone().multiplyScalar(1.86),
    discDir.clone().multiplyScalar(2.2),
    discDir.clone().multiplyScalar(2.2).add(new THREE.Vector3(0.65, -0.3, -0.05)),
    nerveEnd,
  ]);
  const nerveMaterial = new THREE.MeshPhysicalMaterial({ color: 0xf3dc98, roughness: 0.5, sheen: 0.8, sheenColor: 0xfff6d8 });
  eye.add(pickable(new THREE.Mesh(new THREE.TubeGeometry(nerveCurve, 40, 0.24, 18), nerveMaterial), BODIES.nerve));
  const nerveTip = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 12), nerveMaterial);
  nerveTip.position.copy(nerveEnd);
  eye.add(pickable(nerveTip, BODIES.nerve));

  /* ---- 나무 (보는 물체) ---- */
  const treeGroup = new THREE.Group();
  scene.add(treeGroup);
  treeGroup.add(buildTree(new THREE.MeshStandardMaterial({ color: 0x8a5a36, roughness: 0.85 }), new THREE.MeshStandardMaterial({ map: leafTexture(), roughness: 0.75 })));
  const apple = new THREE.SphereGeometry(0.065, 14, 10);
  const appleMaterial = new THREE.MeshPhysicalMaterial({ color: 0xff3b4a, roughness: 0.3, clearcoat: 1 });
  for (const [x, y, z] of [[-0.3, 0.12, 0.3], [0.12, 0.3, 0.38], [0.36, 0.0, 0.28], [-0.08, -0.05, 0.42], [0.1, 0.55, 0.25]]) {
    const a = new THREE.Mesh(apple, appleMaterial);
    a.position.set(x, y, z);
    treeGroup.add(a);
  }
  const island = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.48, 0.16, 36), [
    new THREE.MeshStandardMaterial({ color: 0x9a6a42, roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ color: 0x7ccf6a, roughness: 0.85 }),
    new THREE.MeshStandardMaterial({ color: 0x7a5232, roughness: 0.9 }),
  ]);
  island.position.y = -TREE_H / 2 - 0.08;
  treeGroup.add(island);
  treeGroup.traverse((o) => o.isMesh && pickable(o, BODIES.tree));

  /* ---- 빛줄기: 나무 꼭대기(초록)와 밑동(주황)에서 나와 동공을 지나 수정체에서 꺾인다 ---- */
  const bundles = [0x4fd667, 0xff9d3a].map((color) => {
    const fanGeometry = new THREE.BufferGeometry();
    fanGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array((1 + 2 * (STEPS + 1)) * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const index = [0, 1, 2];
    for (let i = 0; i < STEPS; i += 1) {
      const t0 = 1 + 2 * i;
      index.push(t0, t0 + 1, t0 + 2, t0 + 1, t0 + 3, t0 + 2);
    }
    fanGeometry.setIndex(index);
    const fan = new THREE.Mesh(fanGeometry, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }));
    fan.frustumCulled = false;
    fan.renderOrder = 6;
    const lineGeometry = new THREE.BufferGeometry();
    lineGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(12 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const lines = new THREE.LineSegments(lineGeometry, new THREE.LineBasicMaterial({ color: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.35), transparent: true, opacity: 0.9, depthWrite: false }));
    lines.frustumCulled = false;
    lines.renderOrder = 7;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, opacity: 0.7, depthWrite: false }));
    glow.renderOrder = 8;
    scene.add(fan, lines, glow);
    // 매 프레임 새로 만들지 않도록 계산 자리를 미리 둔다: 수정체에 닿는 높이(L)와 망막에 닿는 점(R), 위·가운데·아래 세 줄
    return { fan, lines, glow, L: [0, 0, 0], R: [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2()] };
  });

  // 망막에 거꾸로 맺힌 나무: 빛으로 된 상이라 스스로 빛나는 반투명 재질
  const imageTrunk = new THREE.MeshBasicMaterial({ color: 0xffb36a, transparent: true, opacity: 0.9, depthWrite: false });
  const imageCrown = new THREE.MeshBasicMaterial({ color: 0x8cff9a, transparent: true, opacity: 0.9, depthWrite: false });
  const imageTree = buildTree(imageTrunk, imageCrown);
  imageTree.rotation.x = Math.PI; // 위아래가 뒤집힌다
  imageTree.traverse((o) => {
    if (!o.isMesh) return;
    o.renderOrder = 9;
    pickable(o, BODIES.image);
  });
  scene.add(imageTree);

  /* ---- 화면 위 글씨: 이름표와 가리키는 선 ---- */
  const leaderMaterial = new THREE.LineBasicMaterial({ color: 0x3a4570, transparent: true, opacity: 0.55, depthTest: false });
  const LEADER = { dark: new THREE.Color(0xc8d2ff), bright: new THREE.Color(0x3a4570) };
  const discWorld = disc.position.clone().add(eye.position);
  const labels = PARTS.map((p) => {
    const label = createLabel(overlay, p.text, "season");
    // 작은 부분은 손가락으로 누르기 어려워 이름표를 눌러도 설명이 나온다
    label.el.style.cursor = "pointer";
    label.el.addEventListener("click", () => pick(BODIES[p.id]), { signal });
    const at = new THREE.Vector3(EX + p.at[0], p.at[1], 0.05);
    const from = p.id === "blind" ? discWorld : p.part && new THREE.Vector3(EX + p.part[0], p.part[1], 0.05);
    let line = null;
    if (from) {
      line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([from, at]), leaderMaterial);
      line.renderOrder = 10;
      scene.add(line);
    }
    return { ...p, label, at, line };
  });
  const imageLabel = createLabel(overlay, "거꾸로 맺힌 상", "pin");
  const imageAnchor = new THREE.Vector3();
  const imageLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([imageAnchor, imageAnchor]), leaderMaterial);
  imageLine.renderOrder = 10;
  imageLine.frustumCulled = false;
  scene.add(imageLine);

  /* ---- 정보판: 앞에서 본 동공, 밝기 버튼, 수정체 상태, 맹점 찾기 ---- */
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  const btnStyle = "min-height:40px;padding:4px 2px;font-size:14px;white-space:nowrap";
  hud.innerHTML = `
    <p class="hud__place">👁️ 앞에서 본 내 눈</p>
    <svg class="eye-hud-front" viewBox="0 0 120 54" style="display:block;width:100%;max-width:140px;height:auto;margin:4px auto 0" aria-hidden="true">
      <defs>
        <radialGradient id="eye-hud-iris"><stop offset="0.3" stop-color="#c98a3e"/><stop offset="0.75" stop-color="#7a4220"/><stop offset="1" stop-color="#3a1c10"/></radialGradient>
        <clipPath id="eye-hud-lid"><path d="M6 27 Q60 -10 114 27 Q60 64 6 27 Z"/></clipPath>
      </defs>
      <path d="M6 27 Q60 -10 114 27 Q60 64 6 27 Z" fill="#fffaf3"/>
      <g clip-path="url(#eye-hud-lid)">
        <circle cx="60" cy="27" r="21" fill="url(#eye-hud-iris)"/>
        <circle class="eye-hud-pupil" cx="60" cy="27" r="6" fill="#090a12"/>
        <circle cx="53" cy="20" r="3.4" fill="#fff" opacity="0.9"/>
      </g>
      <path d="M6 27 Q60 -10 114 27 Q60 64 6 27 Z" fill="none" stroke="#c98f7a" stroke-width="2"/>
    </svg>
    <p class="hud__value" style="text-align:center"><span class="eye-hud-mm"></span></p>
    <div class="hud__actions">
      <button type="button" class="hud__btn" data-light="bright" style="${btnStyle}">☀️ 밝은 곳</button>
      <button type="button" class="hud__btn" data-light="dark" style="${btnStyle}">🌙 어두운 곳</button>
    </div>
    <p class="hud__sub eye-hud-lens"></p>
    <p class="hud__sub eye-hud-focus"></p>
    <div class="hud__actions">
      <button type="button" class="hud__btn" data-act="blind" style="${btnStyle}">👁️ 맹점 찾기</button>
    </div>`;
  overlay.append(hud);
  const $ = (s) => hud.querySelector(s);
  const pupilDot = $(".eye-hud-pupil");
  const lightButtons = [...hud.querySelectorAll("[data-light]")];
  let bright = true;
  const showLight = () => {
    for (const button of lightButtons) {
      const on = (button.dataset.light === "bright") === bright;
      button.setAttribute("aria-pressed", String(on));
      button.style.opacity = on ? "1" : "0.6";
      button.style.borderColor = on ? "" : "rgba(150, 160, 190, 0.45)";
      button.style.background = on ? "" : "rgba(16, 20, 38, 0.85)";
    }
  };
  showLight();
  lightButtons.forEach((button) =>
    button.addEventListener(
      "click",
      () => {
        bright = button.dataset.light === "bright";
        showLight();
        resume(); // 멈춘 채로는 동공이 그대로라서 다시 움직인다
      },
      { signal }
    )
  );

  /* ---- 맹점 찾기 카드: 왼쪽 눈을 가리고 오른쪽 눈으로 십자를 보며 앞뒤로 움직인다 ---- */
  const card = document.createElement("div");
  card.hidden = true;
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-label", "맹점 찾기");
  card.style.cssText =
    "position:absolute;inset:0;z-index:2;display:flex;flex-direction:column;justify-content:center;gap:10px;padding:18px;border-radius:inherit;background:#fffdf7;color:#1d2340;pointer-events:auto;text-align:center;overflow:auto";
  const barStyle = "position:absolute;top:50%;height:7px;margin-top:-3.5px;background:#2f6fe0;border-radius:4px";
  card.innerHTML = `
    <h2 style="margin:0;font-family:var(--font-display);font-size:20px;color:#1d2340">👁️ 맹점 찾기</h2>
    <p class="eye-card-text" style="margin:0 auto;max-width:34em;font-size:15px;line-height:1.55;color:#2b3150"></p>
    <div class="eye-card-test" style="position:relative;height:72px;margin:6px 0">
      <span class="eye-card-cross" style="position:absolute;top:50%;width:30px;height:30px;transform:translate(-50%,-50%)">
        <span style="position:absolute;left:0;right:0;top:50%;height:5px;margin-top:-2.5px;background:#1d2340;border-radius:2px"></span>
        <span style="position:absolute;top:0;bottom:0;left:50%;width:5px;margin-left:-2.5px;background:#1d2340;border-radius:2px"></span>
      </span>
      <span class="eye-card-dot" style="position:absolute;top:50%;width:28px;height:28px;border-radius:50%;background:#e8304f;transform:translate(-50%,-50%)"></span>
      <span class="eye-card-line" style="${barStyle}"></span>
      <span class="eye-card-line" style="${barStyle}"></span>
    </div>
    <p class="eye-card-tip" style="margin:0 auto;max-width:34em;font-size:13.5px;color:#5a6080"></p>
    <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
      <button type="button" class="hud__btn" data-card="gone" style="flex:0 1 auto;padding:6px 20px">사라졌어요!</button>
      <button type="button" class="hud__btn" data-card="again" style="flex:0 1 auto;padding:6px 20px">다시 점으로</button>
      <button type="button" class="hud__btn" data-card="close" style="flex:0 1 auto;padding:6px 20px">닫기</button>
    </div>`;
  overlay.append(card);
  const cardText = card.querySelector(".eye-card-text");
  const cardTip = card.querySelector(".eye-card-tip");
  const testArea = card.querySelector(".eye-card-test");
  const cross = card.querySelector(".eye-card-cross");
  const dot = card.querySelector(".eye-card-dot");
  const bars = [...card.querySelectorAll(".eye-card-line")];
  const goneButton = card.querySelector('[data-card="gone"]');
  const againButton = card.querySelector('[data-card="again"]');

  // 십자와 점 사이를 카드 너비에 맞춘다 (열 때와 화면 크기가 바뀔 때만 잰다)
  function layoutCard() {
    if (card.hidden) return;
    const width = testArea.clientWidth;
    // 점은 되도록 멀리: 가까우면 눈을 화면에 너무 바짝 대야 사라진다. 파란 줄은 점 오른쪽에도 자리가 있어야 한다
    const gap = Math.min(330, dot.hidden ? Math.max(150, width * 0.62) : width - 34);
    const crossX = (width - gap) / 2;
    const dotX = crossX + gap;
    cross.style.left = `${crossX}px`;
    dot.style.left = `${dotX}px`;
    const half = gap * 0.38;
    const hole = gap * 0.05; // 끊긴 틈: 맹점(사이 거리의 약 0.3배)보다 훨씬 작게
    bars[0].style.left = `${dotX - half}px`;
    bars[0].style.width = `${half - hole}px`;
    bars[1].style.left = `${dotX + hole}px`;
    bars[1].style.width = `${half - hole}px`;
  }
  function showStep(step) {
    dot.hidden = step !== 1;
    bars.forEach((bar) => (bar.hidden = step !== 2));
    goneButton.hidden = step !== 1;
    againButton.hidden = step !== 2;
    cardText.innerHTML =
      step === 1
        ? "① 손으로 <b>왼쪽 눈</b>을 가려요. ② <b>오른쪽 눈</b>으로 왼쪽의 <b>✚ 만</b> 바라봐요. ③ 얼굴을 화면 가까이 댔다가 천천히 뒤로 물러나요. 어느 순간 <b style=\"color:#e8304f\">빨간 점</b>이 감쪽같이 사라져요!"
        : "와! 점에서 온 빛이 <b>맹점</b>에 떨어져서 사라진 거예요. 이번에는 <b>끊긴 파란 줄</b>이에요. 같은 방법으로 ✚ 를 보며 앞뒤로 움직이면… 끊긴 곳이 <b>이어져</b> 보여요! 뇌가 맹점의 빈칸을 주변 모습으로 채워 넣기 때문이에요.";
    cardTip.textContent =
      step === 1
        ? "✚ 가 조금 흐려 보여도 괜찮아요. ✚ 에서 눈을 떼지 말고 아주 천천히 움직여요. (휴대폰은 약 15~20 cm, 컴퓨터는 약 20~35 cm 에서 사라져요)"
        : "평소에는 두 눈이 서로의 맹점을 가려 주고, 뇌가 빈칸을 채워서 맹점을 알아채지 못해요.";
    layoutCard();
  }
  const blindButton = $('[data-act="blind"]');
  const showCard = (open) => {
    card.hidden = !open;
    hud.inert = open; // 카드 뒤에 가린 버튼으로 초점이 넘어가지 않게
    if (open) showStep(1);
    (open ? goneButton : blindButton).focus({ preventScroll: true });
  };
  blindButton.addEventListener("click", () => showCard(true), { signal });
  card.querySelector('[data-card="close"]').addEventListener("click", () => showCard(false), { signal });
  goneButton.addEventListener(
    "click",
    () => {
      complete("blind");
      showStep(2);
    },
    { signal }
  );
  againButton.addEventListener("click", () => showStep(1), { signal });

  /* ---- 빛줄기 계산 ---- */
  /** 물체의 한 점(x0, y0)에서 나와 동공(반지름 aperture)을 지나는 빛 세 줄을 수정체에서 꺾어 망막까지 그린다.
     돌려주는 값: 망막에 닿은 빛 무리의 크기 (0 이면 한 점에 모여 또렷하다) */
  function trace(bundle, x0, y0, aperture, power) {
    const u = LENS_X - x0;
    const img = lensImage(u, y0, power);
    const ix = LENS_X + img.v;
    for (let k = 0; k < 3; k += 1) {
      const p = aperture * (1 - k); // 동공 위 끝, 가운데, 아래 끝
      const yL = y0 + ((p - y0) * u) / (PUPIL_X - x0);
      bundle.L[k] = yL;
      // 상이 맺히는 점 쪽으로 꺾여 나아가다 망막(눈 가운데에서 R_INNER 떨어진 공)에 닿는다
      let dx = ix - LENS_X;
      let dy = img.y - yL;
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
      const ox = LENS_X - EX;
      const b = ox * dx + yL * dy;
      const s = -b + Math.sqrt(b * b - (ox * ox + yL * yL - R_INNER * R_INNER));
      bundle.R[k].set(LENS_X + dx * s, yL + dy * s);
    }
    // 부채꼴: 물체 점 → 수정체 위·아래 끝 → (상이 망막 앞에 맺히면 그 점에서 엇갈려) 망막
    const pos = bundle.fan.geometry.attributes.position.array;
    pos[0] = x0;
    pos[1] = y0;
    pos[2] = RAY_Z;
    const crossing = ix < Math.min(bundle.R[0].x, bundle.R[2].x);
    for (let i = 0; i <= STEPS; i += 1) {
      const s = i / STEPS;
      for (let e = 0; e < 2; e += 1) {
        const k = e * 2;
        const ly = bundle.L[k];
        const r = bundle.R[k];
        let x;
        let y;
        if (crossing && s < 0.5) {
          x = LENS_X + (ix - LENS_X) * s * 2;
          y = ly + (img.y - ly) * s * 2;
        } else if (crossing) {
          x = ix + (r.x - ix) * (s - 0.5) * 2;
          y = img.y + (r.y - img.y) * (s - 0.5) * 2;
        } else {
          x = LENS_X + (r.x - LENS_X) * s;
          y = ly + (r.y - ly) * s;
        }
        const o = (1 + e + 2 * i) * 3;
        pos[o] = x;
        pos[o + 1] = y;
        pos[o + 2] = RAY_Z;
      }
    }
    bundle.fan.geometry.attributes.position.needsUpdate = true;
    const lp = bundle.lines.geometry.attributes.position.array;
    for (let k = 0; k < 3; k += 1) {
      const o = k * 12;
      lp[o] = x0;
      lp[o + 1] = y0;
      lp[o + 3] = lp[o + 6] = LENS_X;
      lp[o + 4] = lp[o + 7] = bundle.L[k];
      lp[o + 9] = bundle.R[k].x;
      lp[o + 10] = bundle.R[k].y;
      lp[o + 2] = lp[o + 5] = lp[o + 8] = lp[o + 11] = RAY_Z;
    }
    bundle.lines.geometry.attributes.position.needsUpdate = true;
    return Math.abs(bundle.R[0].y - bundle.R[2].y);
  }

  /* ---- 상태 ---- */
  const size = { width: 0, height: 0 };
  let far = U_FAR.wide;
  let power = focusPower(far);
  let pupil = PUPIL_MM.bright;
  let lux = 1;
  const last = { u: -1, power: -1, pupil: -1, blur: 0 };
  let shown = "";
  let sliderNow = 1; // 화면 크기가 바뀔 때도 지금 거리에 초점을 맞춰 둔다

  return {
    scene,
    camera,
    controls,
    pickTargets,

    resize(width, height) {
      size.width = width;
      size.height = height;
      const narrow = width < 560;
      const hudWidth = narrow ? 172 : 232;
      hud.style.width = `${hudWidth}px`;
      $(".hud__place").hidden = narrow;
      $(".eye-hud-front").style.maxWidth = narrow ? "104px" : "140px";
      imageLabel.el.style.marginTop = narrow ? "0" : ""; // 선 끝에 바로 붙인다
      const content = narrow ? CONTENT.narrow : CONTENT.wide;
      far = narrow ? U_FAR.narrow : U_FAR.wide;
      power = focusPower(U_NEAR + (far - U_NEAR) * sliderNow);
      last.u = -1; // 상 이름표 자리도 새 크기에 맞춰 다시 잡는다
      camera.aspect = width / height;
      // 정보판이 덮지 않는 빈자리 가운데에 장면을 둔다: 넓은 화면은 정보판 왼쪽, 좁은 화면은 정보판과 안내 문구 사이
      const freeW = narrow ? width : width - hudWidth - 28;
      const bottom = narrow ? HINT_SPACE : 0;
      const freeH = narrow ? Math.max(height * 0.3, height - hud.offsetTop - hud.offsetHeight - bottom) : height;
      camera.setViewOffset(width, height, (width - freeW) / 2, -(height - freeH) / 2 + bottom, width, height);
      camera.updateProjectionMatrix();
      const halfTan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const distance = 1.06 * Math.max(content.width / 2 / (halfTan * freeW), content.height / 2 / (halfTan * freeH)) * height;
      controls.target.set(content.x, 0, 0);
      camera.position.copy(controls.target).addScaledVector(VIEW_DIR, distance);
      controls.framedDistance = distance;
      controls.update();
      layoutCard();
    },

    update(dt, state) {
      const t = state.paused ? 0 : dt;
      const v = (sliderNow = state.slider);
      const meters = distanceAt(v);
      const u = U_NEAR + (far - U_NEAR) * v;
      treeGroup.position.x = LENS_X - u;

      // 수정체는 바로가 아니라 0.3초쯤 걸려 초점을 맞춘다: 막대를 움직이는 동안 잠깐 흐려진다
      // 멈춰 있을 때는 바로 맞은 모습을 보여 준다
      const need = focusPower(u);
      power = state.paused ? need : need + (power - need) * Math.exp(-t / 0.3);
      if (Math.abs(power - need) < 1e-5) power = need;
      const near = clamp01((power - focusPower(far)) / (P_NEAR - focusPower(far)));
      lens.set(near);
      ciliary.set(near);
      zonuleMesh.morphTargetInfluences[0] = near;
      ciliaryMaterial.emissiveIntensity = 0.28 * near; // 수축할수록 힘을 주는 듯 붉게

      pupil = pupilStep(pupil, bright ? PUPIL_MM.bright : PUPIL_MM.dark, t);
      const pupilR = pupil / 12;
      iris.set((pupilR - IRIS_MIN) / (IRIS_MAX - IRIS_MIN));
      lux += ((bright ? 1 : 0) - lux) * (1 - Math.exp(-t / 0.45));

      /* ---- 밝기: 하늘·빛 ---- */
      skyU.top.value.lerpColors(SKY.dark.top, SKY.bright.top, lux);
      skyU.horizon.value.lerpColors(SKY.dark.horizon, SKY.bright.horizon, lux);
      skyU.bottom.value.lerpColors(SKY.dark.bottom, SKY.bright.bottom, lux);
      skyU.sunColor.value.lerpColors(SKY.dark.sun, SKY.bright.sun, lux);
      skyU.sunGlow.value = 0.15 + 0.35 * lux;
      hemi.intensity = 0.4 + 0.55 * lux;
      key.intensity = 0.7 + 1.5 * lux;
      scene.environmentIntensity = 0.3 + 0.3 * lux;
      backGlow.material.opacity = 0.2 + 0.15 * lux;
      leaderMaterial.color.lerpColors(LEADER.dark, LEADER.bright, lux);

      /* ---- 빛줄기와 상 (값이 바뀔 때만 다시 계산) ---- */
      if (u !== last.u || power !== last.power || pupil !== last.pupil) {
        last.u = u;
        last.power = power;
        last.pupil = pupil;
        const x0 = treeGroup.position.x;
        last.blur = trace(bundles[0], x0, TREE_H / 2, pupilR * 0.92, power);
        trace(bundles[1], x0, -TREE_H / 2, pupilR * 0.92, power);
        const a = bundles[0].R[1];
        const b = bundles[1].R[1];
        const s = Math.abs(a.y - b.y) / TREE_H;
        imageTree.scale.set(s, s, s * 0.35); // 망막에 붙은 얇은 그림처럼 납작하게
        imageTree.position.set((a.x + b.x) / 2 - 0.06 - 0.2 * s, (a.y + b.y) / 2, 0.02);
        // 좁은 화면에서는 눈알도 정보판도 덮지 않게 오른쪽 아래에 두고 선으로 잇는다
        if (size.width < 560) imageAnchor.set(EX + 2.0, -2.5, 0.1);
        else imageAnchor.set(EX + 0.55, Math.max(a.y, b.y) + 0.25, 0.1);
        const ends = imageLine.geometry.attributes.position;
        ends.setXYZ(0, imageTree.position.x, imageTree.position.y, 0.06);
        ends.setXYZ(1, imageAnchor.x, imageAnchor.y, imageAnchor.z);
        ends.needsUpdate = true;
      }
      // 동공이 크면 빛이 많이 들어온다: 어두운 곳에서는 동공이 커질수록 빛줄기가 밝아진다
      const light = Math.min(1.15, (0.16 + 0.84 * lux) * (pupil / PUPIL_MM.bright) ** 2);
      const sharp = clamp01(1 - last.blur * 5);
      for (const bundle of bundles) {
        bundle.fan.material.opacity = 0.08 + 0.28 * light;
        bundle.lines.material.opacity = 0.35 + 0.55 * Math.min(1, light);
        bundle.glow.position.set(bundle.R[1].x - 0.05, bundle.R[1].y, 0.06);
        bundle.glow.scale.setScalar(0.45 + last.blur * 2.2);
        bundle.glow.material.opacity = (0.35 + 0.5 * sharp) * Math.min(1, light);
      }
      imageTrunk.opacity = imageCrown.opacity = (0.15 + 0.8 * sharp) * Math.min(1, 0.3 + 0.7 * light);

      /* ---- 미션 ---- */
      if (pupil >= 6) complete("dark");
      const focused = Math.abs(power - need) < 0.004;
      if (Math.round(meters * 100) <= 25 && focused) complete("near");
      controls.update();

      /* ---- 정보판 ---- */
      const narrow = size.width < 560;
      const lensWord = near > 0.66 ? "두꺼워요" : near > 0.3 ? "조금 두꺼워요" : "얇아요";
      const hudKey = `${pupil.toFixed(1)}|${lensWord}|${focused}|${narrow}`;
      if (hudKey !== shown) {
        shown = hudKey;
        pupilDot.setAttribute("r", ((21 * pupil) / 11.5).toFixed(2)); // 홍채 지름 약 11.5 mm 에 맞춘 비율
        $(".eye-hud-mm").textContent = `동공 지름 약 ${pupil.toFixed(1)} mm`;
        $(".eye-hud-lens").textContent = narrow ? `수정체: ${lensWord}` : `수정체: ${lensWord} · 섬모체 ${near > 0.3 ? "수축" : "이완"}`;
        $(".eye-hud-focus").textContent = focused ? "✔ 초점이 맞아 또렷해요" : "… 초점을 맞추는 중";
      }

      /* ---- 이름표 ---- */
      const { width, height } = size;
      const show = !isZoomedOut(controls, 1.5);
      for (const p of labels) {
        const visible = show && (!narrow || p.narrow);
        p.label.place(p.at, camera, width, height, visible);
        p.label.el.style.pointerEvents = visible ? "auto" : "none";
        if (p.line) p.line.visible = visible;
      }
      const showImage = show && sharp > 0.5;
      imageLabel.place(imageAnchor, camera, width, height, showImage);
      imageLine.visible = showImage && narrow;
    },
  };
}
