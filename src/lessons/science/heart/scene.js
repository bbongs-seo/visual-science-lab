import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { createSkyDome, fbm, paintTexture, seededRandom, tileNoise, useStudioLight } from "../../../shared/three/look.js";
import {
  ADULT_REST_BPM,
  atriaSqueeze,
  beatsPerDay,
  breathRate,
  CIRCUIT,
  heartRate,
  inMan,
  oxygenAt,
  valveOpen,
  ventricleSqueeze,
} from "../../../shared/body.js";

/* 앞에서 마주 보고 그린 그림이라 화면 왼쪽(-x)이 몸의 오른쪽(우심방·우심실)이다 */
const CAVITY_Z = 0.12; // 잘라 낸 단면(z 0.22)과 방 바닥(z 0.02) 사이 가운데
const LUNG_X = 3.4;
const LUNG_Y = 1.1;
const LUNG_Z = -0.4;
const PAD_Y = -3.2; // 온몸 받침
const DS = 0.02; // 피가 지나는 길을 이 간격으로 미리 찍어 둔다
const LOOP_BEATS = 16; // 피가 한 바퀴 도는 동안 심장이 뛰는 수 (실제 어른은 쉴 때 약 70번: 화면에서 4~5배 빠르다)
const BLOOD_COUNT = 280;

const OXY = new THREE.Color(0xff2b3d); // 산소가 많은 피: 밝은 빨강
const DEOXY = new THREE.Color(0x6a0c22); // 산소가 적은 피: 검붉은색 (파랑이 아니다)

const V = (x, y, z = CAVITY_Z) => new THREE.Vector3(x, y, z);
const curve = (points) => new THREE.CatmullRomCurve3(points, false, "centripetal");

/* ---------------- 심장 모양 (단면) ---------------- */

// 바깥 테두리: 위가 넓고 끝(심첨)이 몸의 왼쪽(+x) 아래로 향한다
const OUTLINE = [[0, 1.36], [0.7, 1.46], [1.35, 1.28], [1.78, 0.75], [1.86, 0.05], [1.62, -0.7], [1.12, -1.38], [0.5, -1.9], [0.12, -1.98], [-0.3, -1.78], [-0.98, -1.22], [-1.48, -0.52], [-1.7, 0.18], [-1.6, 0.82], [-1.25, 1.26], [-0.65, 1.42]];
/** 한쪽 방 구멍: 심방 → 판막 목 → 심실 → 동맥으로 나가는 길. side -1 은 오른쪽(화면 왼쪽), 1 은 왼쪽(거울) */
function chamberHole(side) {
  const path = new THREE.Path();
  const P = (x, y) => [x * -side, y]; // 오른쪽 방 좌표로 그리고 거울로 뒤집는다
  const q = (cx, cy, x, y) => path.quadraticCurveTo(...P(cx, cy), ...P(x, y));
  path.moveTo(...P(-0.78, 0.22)); // 판막 목 안쪽
  q(-0.6, 0.45, -0.62, 0.74); // 심방
  q(-0.66, 1.1, -0.98, 1.1);
  q(-1.34, 1.1, -1.34, 0.72);
  q(-1.34, 0.42, -1.2, 0.22); // 판막 목 바깥쪽
  q(-1.32, 0.08, -1.3, -0.24); // 심실
  q(-1.24, -0.9, -0.5, -1.32);
  q(-0.15, -1.12, -0.15, -0.4);
  path.lineTo(...P(-0.15, 1.0)); // 동맥으로 나가는 길
  q(-0.15, 1.13, -0.285, 1.13);
  q(-0.42, 1.13, -0.42, 1.0);
  path.lineTo(...P(-0.42, 0.3));
  q(-0.44, 0.04, -0.62, 0.06); // 심방과 나가는 길 사이 벽의 끝
  q(-0.74, 0.08, -0.78, 0.22);
  return path;
}

const AV_Y = 0.22; // 심방과 심실 사이 판막 높이
const SL_Y = 0.98; // 동맥 판막 높이
const TRI = { a: [-1.2, AV_Y], b: [-0.78, AV_Y] };
const PUL = { a: [-0.42, SL_Y], b: [-0.15, SL_Y] };

const closedPath = (points, n) =>
  new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, 0)), true, "centripetal").getPoints(n).map((p) => new THREE.Vector2(p.x, p.y));

/* ---------------- 이름표와 눌렀을 때 설명 ---------------- */

const valveText =
  "판막은 한쪽으로만 열리는 문이에요. 피가 앞으로 밀 때는 열리고, 거꾸로 밀릴 때는 꽉 닫혀서 피가 늘 한 방향으로만 흘러요. 청진기로 듣는 '쿵-쾅' 심장 소리는 판막이 닫히는 소리예요!";
const BODIES = {
  heart: { id: "heart", title: "❤️ 심장", text: "내 주먹만 한 크기의 근육 주머니예요. 쉬지 않고 오므렸다 폈다 하며 피를 내보내요. 어른 심장은 하루에 약 10만 번, 평생 약 30억 번이나 뛰어요!" },
  ra: { id: "ra", title: "우심방 (오른쪽 심방)", text: "온몸을 돌고 온, 산소가 적은 피가 대정맥을 따라 들어오는 방이에요. 화면에서는 왼쪽에 있지만 마주 보고 그렸기 때문에 몸의 오른쪽이에요." },
  rv: { id: "rv", title: "우심실 (오른쪽 심실)", text: "우심방에서 받은 피를 힘껏 조여 폐동맥으로 내보내요. 바로 옆 폐까지만 보내면 되어서 좌심실보다 벽이 얇아요." },
  la: { id: "la", title: "좌심방 (왼쪽 심방)", text: "폐에서 산소를 받아 밝은 빨강이 된 피가 폐정맥을 따라 들어오는 방이에요." },
  lv: { id: "lv", title: "좌심실 (왼쪽 심실)", text: "심장에서 가장 힘센 방이에요. 피를 대동맥으로 밀어 머리끝부터 발끝까지 보내야 해서 벽이 가장 두꺼워요." },
  tricuspid: { id: "valve", title: "🚪 판막 (우심방과 우심실 사이)", text: `${valveText} 심실이 조일 때 닫혀 피가 심방으로 되돌아가지 못해요.` },
  mitral: { id: "valve", title: "🚪 판막 (좌심방과 좌심실 사이)", text: `${valveText} 심실이 조일 때 닫혀 피가 심방으로 되돌아가지 못해요.` },
  pulmonary: { id: "valve", title: "🚪 판막 (우심실과 폐동맥 사이)", text: `${valveText} 심실이 쉴 때 닫혀 폐동맥으로 나간 피가 심실로 되돌아오지 못해요.` },
  aortic: { id: "valve", title: "🚪 판막 (좌심실과 대동맥 사이)", text: `${valveText} 심실이 쉴 때 닫혀 대동맥으로 나간 피가 심실로 되돌아오지 못해요.` },
  lung: { id: "lung", title: "🫁 폐", text: "숨을 들이쉬면 공기 속 산소가 아주 가는 혈관(모세 혈관) 속 피로 옮겨 가고, 피 속 이산화 탄소는 공기로 나와 숨을 내쉴 때 밖으로 나가요. 그래서 폐를 지난 피는 밝은 빨강이 돼요." },
  body: { id: "body", title: "🏃 온몸", text: "피는 온몸의 아주 가는 혈관(모세 혈관)을 지나며 근육·뇌·장기에 산소와 영양소를 나눠 주고 이산화 탄소를 받아 와요. 산소를 내준 피는 검붉은색이 돼요. 달릴 때는 다리 근육이 산소를 훨씬 많이 써요." },
  aorta: { id: "aorta", title: "대동맥", text: "좌심실에서 나온 피가 온몸으로 가는 가장 굵은 혈관이에요. 어른은 지름이 약 2.5cm 로 엄지손가락보다 굵어요. 심장이 뛸 때마다 피가 울컥 밀려 나가는 게 보이나요?" },
  vc: { id: "vc", title: "대정맥", text: "온몸을 돌고 온, 산소가 적은 검붉은 피가 우심방으로 돌아오는 굵은 혈관이에요(실제로는 위·아래 두 개). 손등 정맥이 파랗게 보이는 건 피부를 지나 되돌아오는 빛 가운데 파란빛이 상대적으로 많기 때문이고, 정맥 속 피도 검붉은색이에요." },
  pa: { id: "pa", title: "폐동맥", text: "우심실에서 폐로 가는 혈관이에요. 심장에서 나가는 혈관이라 '동맥'이지만, 산소가 적은 검붉은 피가 흘러요!" },
  pv: { id: "pv", title: "폐정맥", text: "폐에서 산소를 받은 밝은 빨간 피가 좌심방으로 돌아오는 혈관이에요. 심장으로 들어오는 혈관이라 '정맥'이지만 산소가 많은 피가 흘러요." },
  trachea: { id: "trachea", title: "기관", text: "코와 입으로 들어온 공기가 지나가는 관이에요. 아래에서 두 갈래 기관지로 나뉘어 양쪽 폐로 들어가요. 달리면 숨이 빨라져 공기가 더 자주 드나들어요." },
};

const FOLLOW_TEXT = {
  vc: "대정맥 → 심장으로",
  ra: "우심방",
  rv: "우심실",
  pa: "폐동맥 → 폐로",
  lung: "폐에서 산소를 받아요!",
  pv: "폐정맥 → 심장으로",
  la: "좌심방",
  lv: "좌심실",
  aorta: "대동맥 → 온몸으로",
  body: "온몸에 산소를 나눠 줘요",
};

/* ---------------- 절차적 질감 ---------------- */

/** 잘라 낸 심장 근육 단면: 근육 결이 비스듬히 지나간다 */
const fiberTexture = () => {
  const noise = tileNoise(41, 32);
  return paintTexture("heart-fiber", {
    size: 256,
    pixel(u, v) {
      const n = fbm(noise, u * 16, v * 16, 3);
      const k = 0.9 + 0.08 * Math.sin((u * 2 + v) * Math.PI * 14 + n * 7) + 0.06 * n;
      return [226 * k, 92 * k, 108 * k];
    },
  });
};

/** 폐: 작은 공기 주머니(폐포)가 오글오글 모인 무늬 */
const alveoliTexture = () => {
  const random = seededRandom(57);
  return paintTexture("heart-alveoli", {
    size: 256,
    repeat: 2,
    paint(ctx, size) {
      ctx.fillStyle = "#f6a3b6";
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 420; i += 1) {
        const x = random() * size;
        const y = random() * size;
        const r = 4 + random() * 7;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255, 228, 236, 0.45)";
        ctx.fill();
        ctx.strokeStyle = "rgba(196, 70, 104, 0.28)";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    },
  });
};

/** 기관: 물렁뼈 고리가 줄지어 있다 (u 가 관 길이 방향) */
const ringTexture = () =>
  paintTexture("heart-rings", {
    size: 128,
    pixel(u) {
      const k = 0.82 + 0.18 * Math.max(0, Math.sin(u * Math.PI * 2 * 8));
      return [244 * k, 226 * k, 220 * k];
    },
  });

const glowTexture = () =>
  paintTexture("heart-glow", {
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

/* ---------------- 피가 지나는 길 ---------------- */

/** 길 조각들. 앞 조각의 끝점과 다음 조각의 첫 점이 같아야 피 알갱이가 끊김 없이 이어 간다 */
function buildCurves() {
  const lungC = (side) => new THREE.Vector3(LUNG_X * side, LUNG_Y, LUNG_Z);
  const inLung = (side, x, y, z) => lungC(side).add(new THREE.Vector3(x * side, y, z));
  const raEntry = V(-1.25, 0.8);
  const triV = V((TRI.a[0] + TRI.b[0]) / 2, AV_Y);
  const pulV = V((PUL.a[0] + PUL.b[0]) / 2, SL_Y);
  const mitV = V(-triV.x, AV_Y);
  const aorV = V(-pulV.x, SL_Y);
  const lanesY = [-2.85, -3.2, -3.55];
  const aortaEnd = new THREE.Vector3(2.05, -2.45, 0.05);
  const vcStart = new THREE.Vector3(-2.3, -2.45, 0.05);

  const c = {
    vc: curve([vcStart, new THREE.Vector3(-2.35, -1.6, -0.05), new THREE.Vector3(-2.3, -0.6, 0.1), new THREE.Vector3(-2.05, 0.55, -0.1), new THREE.Vector3(-1.5, 0.8, -0.3), raEntry]),
    ra: curve([raEntry, V(-0.98, 0.72), V(-0.92, 0.42), triV]),
    rv: curve([triV, V(-0.95, -0.3), V(-0.78, -0.88), V(-0.48, -1.06), V(-0.3, -0.62), V(-0.29, 0.25), pulV]),
    lv: curve([mitV, V(0.9, -0.3), V(0.74, -0.88), V(0.46, -1.06), V(0.3, -0.62), V(0.29, 0.25), aorV]),
    aorta: curve([
      aorV,
      V(0.29, 1.25, -0.35),
      V(0.32, 1.75, 0),
      V(0.38, 2.55, 0.1),
      new THREE.Vector3(0.78, 3.25, -0.05),
      new THREE.Vector3(1.42, 3.3, -0.5),
      new THREE.Vector3(1.92, 2.75, -1.0),
      new THREE.Vector3(2.05, 1.6, -1.15),
      new THREE.Vector3(2.05, -0.5, -1.15),
      new THREE.Vector3(2.05, -1.7, -0.7),
      aortaEnd,
    ]),
    pa: [],
    lung: [],
    pv: [],
    la: [],
    body: lanesY.map((y, k) =>
      curve([
        aortaEnd,
        new THREE.Vector3(1.75, y + 0.15, 0.18),
        new THREE.Vector3(1.1, y, 0.22),
        new THREE.Vector3(0.45, y + (k === 1 ? 0.12 : -0.12), 0.24),
        new THREE.Vector3(-0.25, y + (k === 1 ? -0.12 : 0.12), 0.24),
        new THREE.Vector3(-1.0, y, 0.22),
        new THREE.Vector3(-1.85, y + 0.15, 0.18),
        vcStart,
      ])
    ),
  };
  for (const side of [-1, 1]) {
    const lungIn = inLung(side, -1.25, 0.5, 0.45);
    const lungOut = inLung(side, -1.2, -0.45, 0.42);
    const laEntry = side < 0 ? V(0.98, 1.02) : V(1.3, 0.78);
    c.pa.push(
      curve([
        pulV,
        V(-0.29, 1.25, -0.3),
        V(-0.3, 1.75, 0.2),
        V(-0.32, 2.15, 0.45),
        new THREE.Vector3(-0.25 + side * 0.25, 2.5, 0.52),
        new THREE.Vector3(side * 1.4, 2.15, 0.42),
        lungIn,
      ])
    );
    c.lung.push(
      curve([lungIn, inLung(side, -0.6, 0.62, 0.48), inLung(side, 0.05, 0.95, 0.42), inLung(side, 0.48, 0.38, 0.45), inLung(side, 0.5, -0.38, 0.45), inLung(side, 0.02, -0.78, 0.45), inLung(side, -0.55, -0.55, 0.45), lungOut])
    );
    c.pv.push(
      side < 0
        ? curve([lungOut, new THREE.Vector3(-1.75, 1.45, -0.75), new THREE.Vector3(-0.5, 1.85, -1.05), new THREE.Vector3(0.55, 1.75, -0.85), new THREE.Vector3(0.95, 1.3, -0.4), laEntry])
        : curve([lungOut, new THREE.Vector3(1.95, 0.75, 0.12), new THREE.Vector3(1.65, 0.86, -0.3), laEntry])
    );
    c.la.push(curve([laEntry, V(0.98, 0.68), V(0.93, 0.42), mitV]));
  }
  return c;
}

/** 피가 한 바퀴 도는 길 하나를 DS 간격 점으로 찍는다. 폐 두 개 × 온몸 길 세 개 = 길 여섯 개 */
function buildRoute(c, lung, lane) {
  const parts = [c.vc, c.ra, c.rv, c.pa[lung], c.lung[lung], c.pv[lung], c.la[lung], c.lv, c.aorta, c.body[lane]];
  const pos = [];
  const seg = [];
  const segT = [];
  const start = {};
  parts.forEach((part, k) => {
    const n = Math.max(2, Math.ceil(part.getLength() / DS));
    start[CIRCUIT[k].id] = seg.length;
    part.getSpacedPoints(n).slice(0, -1).forEach((p, j) => {
      pos.push(p.x, p.y, p.z);
      seg.push(k);
      segT.push(j / n);
    });
  });
  const count = seg.length;
  // 방 안에서는 피가 넓게 퍼지고, 혈관에서는 가늘게, 모세 혈관에서는 한 줄로 지나간다
  const spread = { ra: 0.24, rv: 0.2, la: 0.24, lv: 0.17, vc: 0.1, aorta: 0.1, pa: 0.08, pv: 0.07, lung: 0.015, body: 0.015 };
  const raw = Float32Array.from(seg, (k) => spread[CIRCUIT[k].id]);
  const width = new Float32Array(count);
  const W = 12; // 이웃 점끼리 고르게 해서 방 ↔ 혈관 사이에서 알갱이가 튀지 않게
  for (let i = 0; i < count; i += 1) {
    let sum = 0;
    for (let d = -W; d <= W; d += 1) sum += raw[(i + d + count) % count];
    width[i] = sum / (W * 2 + 1);
  }
  return {
    count,
    length: count * DS,
    pos: Float32Array.from(pos),
    seg: Uint8Array.from(seg),
    oxygen: Float32Array.from(seg, (k, i) => oxygenAt(CIRCUIT[k].id, segT[i])),
    width,
    start,
  };
}

/** 혈관 관: 피 색이 비치는 반투명 관. from→to 색이 다르면 길이를 따라 색이 바뀐다 (모세 혈관) */
function vesselTube(path, radius, from, to = from, opacity = 0.42) {
  const geometry = new THREE.TubeGeometry(path, Math.max(24, Math.ceil(path.getLength() * 14)), radius, 14);
  const uv = geometry.attributes.uv;
  const colors = new Float32Array(uv.count * 3);
  const a = new THREE.Color(from);
  const b = new THREE.Color(to);
  const tint = new THREE.Color();
  for (let i = 0; i < uv.count; i += 1) tint.copy(a).lerp(b, uv.getX(i)).toArray(colors, i * 3);
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return new THREE.Mesh(
    geometry,
    new THREE.MeshPhysicalMaterial({ vertexColors: true, transparent: true, opacity, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.15, depthWrite: false })
  );
}

/** 적혈구 모양: 가운데가 오목한 납작한 원반 */
function bloodCellGeometry() {
  const profile = [[0, 0.018], [0.03, 0.022], [0.06, 0.036], [0.082, 0.032], [0.092, 0], [0.082, -0.032], [0.06, -0.036], [0.03, -0.022], [0, -0.018]].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(profile, 16);
}

export function createScene({ canvas, overlay, complete, signal }) {
  const scene = new THREE.Scene();
  useStudioLight(scene, 0.65);
  scene.add(createSkyDome({ top: 0xe9e4fb, horizon: 0xfbeef2, bottom: 0xe4dcf4, exponent: 0.7 }));
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 400);
  const controls = createOrbitControls(camera, canvas, { minDistance: 6, maxDistance: 34 });
  controls.minAzimuthAngle = -1.05; // 심장 뒤쪽은 잘라 낸 그림의 뒷면이라 앞쪽만 돌려 본다
  controls.maxAzimuthAngle = 1.05;
  const framing = {
    direction: new THREE.Vector3(0.12, 0.1, 1).normalize(),
    wideTargetX: 1.4,
    narrowTargetX: 0,
    wideDistance: 12.8,
    narrowDistance: 23,
    targetY: -0.35,
    narrowTargetY: 1.6, // 좁은 화면에서는 위쪽 정보판 아래 빈자리로 내린다
  };

  scene.add(new THREE.HemisphereLight(0xfff4f6, 0x9a88b8, 0.75));
  const key = new THREE.DirectionalLight(0xfff2e6, 2.0);
  key.position.set(-5, 8, 10);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 2, far: 30 });
  key.shadow.bias = -0.0006;
  key.shadow.radius = 4;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xc8b8ff, 1.3); // 뒤에서 비추는 빛이 테두리를 살린다
  rim.position.set(4, 3, -8);
  scene.add(rim);

  // 몸 실루엣: 가슴 속을 들여다보고 있다는 느낌만 은은하게
  const torso = new THREE.Shape();
  torso.moveTo(-0.95, 6.4);
  torso.lineTo(-0.95, 5.35);
  torso.bezierCurveTo(-1.6, 4.9, -4.3, 5.0, -4.95, 4.1);
  torso.bezierCurveTo(-5.3, 3.2, -4.9, 0, -4.7, -6.6);
  torso.lineTo(4.7, -6.6);
  torso.bezierCurveTo(4.9, 0, 5.3, 3.2, 4.95, 4.1);
  torso.bezierCurveTo(4.3, 5.0, 1.6, 4.9, 0.95, 5.35);
  torso.lineTo(0.95, 6.4);
  const silhouette = new THREE.Mesh(new THREE.ShapeGeometry(torso, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, depthWrite: false }));
  silhouette.position.set(0, -0.7, -2.6);
  const outline = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(torso.getPoints(40)),
    new THREE.LineBasicMaterial({ color: 0xb4a2e0, transparent: true, opacity: 0.7 })
  );
  outline.position.set(0, -0.7, -2.58);
  scene.add(silhouette, outline);

  const pickTargets = [];
  const touch = (geometry, body, parent, position) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
    mesh.visible = false;
    mesh.userData.body = body;
    if (position) mesh.position.copy(position);
    parent.add(mesh);
    pickTargets.push(mesh);
    return mesh;
  };

  /* ---- 심장: 앞쪽 절반(방 구멍이 뚫린 단면)과 뒤쪽 절반 ---- */
  const heart = new THREE.Group();
  scene.add(heart);
  const shape = new THREE.Shape(closedPath(OUTLINE, 160));
  shape.holes.push(chamberHole(-1), chamberHole(1));
  const outer = new THREE.MeshPhysicalMaterial({ color: 0xc72a42, roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.3, sheen: 0.6, sheenColor: 0xff9aa8 });
  const cut = new THREE.MeshStandardMaterial({ map: fiberTexture(), roughness: 0.62 });
  const front = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.04, bevelSegments: 3 }),
    [cut, outer]
  );
  front.position.z = 0.02;
  const back = new THREE.Mesh(
    new THREE.ExtrudeGeometry(new THREE.Shape(closedPath(OUTLINE, 160)), { depth: 0.7, bevelEnabled: true, bevelThickness: 0.22, bevelSize: 0.14, bevelSegments: 6 }),
    [new THREE.MeshStandardMaterial({ color: 0xe597a4, roughness: 0.7 }), outer] // 앞면이 곧 방 바닥(심장 안쪽 벽)
  );
  back.position.z = -0.9;
  front.castShadow = back.castShadow = true;
  front.receiveShadow = back.receiveShadow = true;
  front.userData.body = back.userData.body = BODIES.heart;
  pickTargets.push(front, back);
  heart.add(front, back);
  // 방 누르는 자리 (보이지 않는다): 방 바닥 바로 앞에 두어 판막을 먼저 누를 수 있게
  const room = new THREE.CircleGeometry(0.4, 20);
  touch(room, BODIES.ra, heart, V(-0.95, 0.66, 0.04));
  touch(room, BODIES.la, heart, V(0.95, 0.66, 0.04));
  touch(new THREE.CircleGeometry(0.42, 20).scale(1, 1.35, 1), BODIES.rv, heart, V(-0.72, -0.55, 0.04));
  touch(new THREE.CircleGeometry(0.38, 20).scale(1, 1.35, 1), BODIES.lv, heart, V(0.68, -0.55, 0.04));

  // 판막: 문짝 두 개가 경첩(벽)에 붙어 열리고 닫힌다
  const valveMaterial = new THREE.MeshPhysicalMaterial({ color: 0xfff0cc, emissive: 0x6a5020, emissiveIntensity: 0.25, roughness: 0.35, clearcoat: 0.8 });
  const valves = [];
  const addValve = (hingeA, hingeB, av, body) => {
    const span = Math.hypot(hingeB[0] - hingeA[0], hingeB[1] - hingeA[1]);
    const leaf = new RoundedBoxGeometry(span * 0.56, 0.075, 0.18, 2, 0.03);
    const flaps = [hingeA, hingeB].map((hinge, k) => {
      const pivot = new THREE.Group();
      pivot.position.set(hinge[0], hinge[1], CAVITY_Z);
      const dir = k === 0 ? 1 : -1;
      const mesh = new THREE.Mesh(leaf, valveMaterial);
      mesh.position.x = (dir * span * 0.56) / 2;
      mesh.castShadow = true;
      pivot.add(mesh);
      heart.add(pivot);
      return { pivot, dir, base: Math.atan2(hingeB[1] - hingeA[1], hingeB[0] - hingeA[0]) };
    });
    // 아이 손가락으로 누르기 쉽게 판막보다 넉넉히 크게. 방 누르는 자리(z 0.04)보다 앞에 있어 먼저 맞는다
    touch(new THREE.BoxGeometry(span + 0.6, 0.75, 0.5), body, heart, V((hingeA[0] + hingeB[0]) / 2, (hingeA[1] + hingeB[1]) / 2));
    valves.push({ flaps, av });
  };
  addValve(TRI.a, TRI.b, true, BODIES.tricuspid);
  addValve([-TRI.b[0], TRI.b[1]], [-TRI.a[0], TRI.a[1]], true, BODIES.mitral);
  addValve(PUL.a, PUL.b, false, BODIES.pulmonary);
  addValve([-PUL.b[0], SL_Y], [-PUL.a[0], SL_Y], false, BODIES.aortic);

  // 쿵 할 때마다 심장 뒤가 붉게 번진다
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff6a7a, transparent: true, opacity: 0.3, depthWrite: false }));
  glow.position.set(0, -0.2, -1.6);
  glow.scale.setScalar(6.5);
  scene.add(glow);

  /* ---- 혈관과 피가 도는 길 ---- */
  const c = buildCurves();
  const ARTERY = 0xff3b4c;
  const VEIN = 0x7a1430;
  const vessels = [
    // 심장 안 방에 닿는 끝점은 빼고 그린다: 관 끝이 단면 밖으로 삐져나오지 않게 (그 끝은 심장 벽 속에 숨는다)
    [vesselTube(curve(c.vc.points.slice(0, -1)), 0.2, VEIN), BODIES.vc],
    [vesselTube(curve(c.aorta.points.slice(1)), 0.2, ARTERY), BODIES.aorta],
    ...c.pa.map((p) => [vesselTube(curve(p.points.slice(1)), 0.16, VEIN), BODIES.pa]),
    ...c.pv.map((p) => [vesselTube(curve(p.points.slice(0, -1)), 0.13, ARTERY), BODIES.pv]),
    ...c.lung.map((p) => [vesselTube(p, 0.05, VEIN, ARTERY, 0.85), BODIES.lung]),
    ...c.body.map((p) => [vesselTube(p, 0.05, ARTERY, VEIN, 0.85), BODIES.body]),
  ];
  for (const [tube, body] of vessels) {
    tube.userData.body = body;
    tube.renderOrder = 3;
    pickTargets.push(tube);
    scene.add(tube);
  }
  // 굵은 혈관에서 가는 혈관이 갈라지는 마디
  const knot = new THREE.SphereGeometry(0.16, 16, 12);
  [[c.aorta.points.at(-1), ARTERY], [c.body[0].points.at(-1), VEIN]].forEach(([p, color]) => {
    const m = new THREE.Mesh(knot, new THREE.MeshPhysicalMaterial({ color, transparent: true, opacity: 0.6, roughness: 0.2, clearcoat: 1, depthWrite: false }));
    m.position.copy(p);
    scene.add(m);
  });

  /* ---- 폐와 기관 ---- */
  const lungMaterial = new THREE.MeshPhysicalMaterial({
    map: alveoliTexture(),
    roughness: 0.75,
    sheen: 1,
    sheenColor: 0xffd6e0,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const lungProfile = [[0, 1.6], [0.42, 1.52], [0.74, 1.18], [0.95, 0.5], [1.05, -0.2], [1.0, -0.82], [0.78, -1.16], [0.4, -1.3], [0, -1.32]].map(([x, y]) => new THREE.Vector2(x, y));
  const lungs = [-1, 1].map((side) => {
    const lung = new THREE.Mesh(new THREE.LatheGeometry(lungProfile, 48), lungMaterial);
    lung.scale.set(1, 1, 0.7);
    lung.position.set(LUNG_X * side, LUNG_Y, LUNG_Z);
    lung.userData.body = BODIES.lung;
    lung.renderOrder = 4;
    pickTargets.push(lung);
    scene.add(lung);
    return lung;
  });
  const tracheaMaterial = new THREE.MeshStandardMaterial({ map: ringTexture(), roughness: 0.55 });
  const trachea = new THREE.Mesh(new THREE.TubeGeometry(curve([new THREE.Vector3(0, 4.9, -1.4), new THREE.Vector3(0, 4.0, -1.4), new THREE.Vector3(0, 3.55, -1.35)]), 24, 0.24, 16), tracheaMaterial);
  trachea.userData.body = BODIES.trachea;
  pickTargets.push(trachea);
  scene.add(trachea);
  for (const side of [-1, 1]) {
    const bronchus = new THREE.Mesh(
      new THREE.TubeGeometry(curve([new THREE.Vector3(0, 3.6, -1.35), new THREE.Vector3(side * 1.1, 3.3, -1.25), new THREE.Vector3(side * 2.2, 2.75, -0.85), new THREE.Vector3(side * 2.85, 2.15, -0.6)]), 32, 0.16, 12),
      tracheaMaterial
    );
    bronchus.userData.body = BODIES.trachea;
    pickTargets.push(bronchus);
    scene.add(bronchus);
  }

  /* ---- 온몸 받침 ---- */
  const pad = new THREE.Mesh(
    new RoundedBoxGeometry(5.4, 1.3, 0.5, 4, 0.22),
    new THREE.MeshPhysicalMaterial({ color: 0xf6a88e, roughness: 0.6, sheen: 0.6, sheenColor: 0xffe8dc })
  );
  pad.position.set(-0.12, PAD_Y, -0.2);
  pad.receiveShadow = true;
  pad.userData.body = BODIES.body;
  pickTargets.push(pad);
  scene.add(pad);

  /* ---- 피 알갱이 ---- */
  const routes = [];
  for (let lung = 0; lung < 2; lung += 1) for (let lane = 0; lane < 3; lane += 1) routes.push(buildRoute(c, lung, lane));
  const ids = CIRCUIT.map((s) => s.id);
  const SEG = Object.fromEntries(ids.map((id, k) => [id, k]));
  const cells = new THREE.InstancedMesh(bloodCellGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0 }), BLOOD_COUNT);
  cells.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  cells.frustumCulled = false;
  scene.add(cells);

  const random = seededRandom(7);
  const route = new Uint8Array(BLOOD_COUNT);
  const along = new Float32Array(BLOOD_COUNT); // 길 위 거리
  const offset = new Float32Array(BLOOD_COUNT * 3); // 길 가운데에서 비켜난 방향 (공 안의 한 점)
  const wait = new Float32Array(BLOOD_COUNT); // 판막이 닫혔을 때 멈춰 기다리는 자리 (방 안에 고루 차게)
  const turn = [];
  for (let i = 0; i < BLOOD_COUNT; i += 1) {
    route[i] = Math.floor(random() * routes.length);
    along[i] = random() * routes[route[i]].length;
    let x, y, z;
    do [x, y, z] = [random() * 2 - 1, random() * 2 - 1, random() * 2 - 1];
    while (x * x + y * y + z * z > 1);
    offset.set([x, y, z * 0.3], i * 3);
    wait[i] = 0.1 + random() * 0.8;
    turn.push(new THREE.Quaternion().setFromEuler(new THREE.Euler(random() * 6, random() * 6, random() * 6)));
  }

  // 따라가는 피 한 방울: 빛 고리가 붙어 다닌다
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xfff2a0, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
  halo.scale.setScalar(0.85);
  halo.renderOrder = 6;
  scene.add(halo);

  /* ---- 화면 위 글씨 ---- */
  const labels = {
    ra: createLabel(overlay, "우심방", "shadow"),
    rv: createLabel(overlay, "우심실", "shadow"),
    la: createLabel(overlay, "좌심방", "shadow"),
    lv: createLabel(overlay, "좌심실", "shadow"),
    lungL: createLabel(overlay, "폐", "low"),
    lungR: createLabel(overlay, "폐", "low"),
    body: createLabel(overlay, "온몸 (근육·뇌·장기)", "low"),
    aorta: createLabel(overlay, "대동맥", "weight"),
    pv: createLabel(overlay, "폐정맥", "weight"),
    vc: createLabel(overlay, "대정맥", "season"),
    pa: createLabel(overlay, "폐동맥", "season"),
    follow: createLabel(overlay, "", "pin"),
  };
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place"></p>
    <p class="hud__value"><span class="hrt-icon" style="display:inline-block">❤️</span> <span class="hrt-bpm"></span></p>
    <p class="hud__sub hrt-breath"></p>
    <p class="hud__sub hrt-day"></p>
    <p class="hud__sub"><span style="color:#ff4a5a">●</span> <span class="hrt-oxy"></span> <span style="color:#b0203c">●</span> <span class="hrt-deoxy"></span></p>
    <div class="hud__actions">
      <button type="button" class="hud__btn" data-act="follow">🔴 피 따라가기</button>
    </div>`;
  overlay.append(hud);
  const $ = (s) => hud.querySelector(s);
  const beatIcon = $(".hrt-icon");
  const followButton = $('[data-act="follow"]');
  let shown = "";
  let shownBeat = "";

  let following = -1;
  let visitedLung = false;
  const savedOffset = new Float32Array(3);
  let savedWait = 0;
  followButton.addEventListener(
    "click",
    () => {
      // 대정맥을 따라 심장으로 막 들어오려는 피를 고른다: 우심방 → 폐 → 좌심방 순서를 처음부터 볼 수 있게
      let best = -1;
      let bestGap = Infinity;
      for (let i = 0; i < BLOOD_COUNT; i += 1) {
        const r = routes[route[i]];
        const gap = r.start.ra * DS - 1.2 - along[i];
        if (i !== following && gap > 0 && gap < bestGap) {
          best = i;
          bestGap = gap;
        }
      }
      if (best < 0) return;
      // 앞서 따라가던 피는 원래 자리(길 가운데에서 비켜난 정도)와 기다리는 자리로 되돌린다
      if (following >= 0) {
        offset.set(savedOffset, following * 3);
        wait[following] = savedWait;
      }
      following = best;
      visitedLung = false;
      savedOffset.set(offset.subarray(best * 3, best * 3 + 3));
      savedWait = wait[best];
      offset.fill(0, best * 3, best * 3 + 3);
      wait[best] = 0.15;
    },
    { signal }
  );

  const matrix = new THREE.Matrix4();
  const place = new THREE.Vector3();
  const cellScale = new THREE.Vector3();
  const tint = new THREE.Color();
  const anchor = new THREE.Vector3();
  const size = { width: 0, height: 0 };
  let bpm = heartRate(0);
  let beat = 0; // 심장 한 번 뛰는 단계 (0~1 이 한 번)
  let breath = 0;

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
      applyResponsiveFraming(camera, controls, width, height, framing);
    },

    update(dt, state) {
      const t = state.paused ? 0 : dt * state.speed;
      const activity = state.slider;
      // 심장은 활동을 바꾸자마자가 아니라 몇 초에 걸쳐 빨라지고 느려진다
      const target = heartRate(activity);
      bpm += (target - bpm) * Math.min(1, t * 0.7);
      if (Math.abs(target - bpm) < 0.3) bpm = target;
      if (bpm >= 150) complete("run");
      const breaths = breathRate(activity);
      beat += (bpm / 60) * t;
      breath += (breaths / 60) * t;
      const phase = beat % 1;
      const vs = ventricleSqueeze(phase);
      const as = atriaSqueeze(phase);
      const avOpen = valveOpen(true, phase);
      const slOpen = valveOpen(false, phase);

      // 심장이 조이고 풀린다 (심방이 먼저, 이어서 심실)
      heart.scale.set(1 - 0.035 * vs - 0.012 * as, 1 - 0.03 * vs - 0.015 * as, 1 - 0.02 * vs);
      glow.material.opacity = 0.22 + 0.4 * vs;
      glow.scale.setScalar(6.2 + vs * 1.2);
      for (const valve of valves) {
        const open = valveOpen(valve.av, phase);
        // 심방-심실 판막은 심실 쪽(아래)으로, 동맥 판막은 동맥 쪽(위)으로 열린다
        const swing = open * 1.3 * (valve.av ? 1 : -1);
        for (const flap of valve.flaps) flap.pivot.rotation.z = flap.base - flap.dir * swing;
      }

      // 숨: 들이쉬면 폐가 부풀고 내쉬면 줄어든다
      const inhale = 0.5 - 0.5 * Math.cos(breath * Math.PI * 2);
      for (const lung of lungs) lung.scale.set(1 + 0.06 * inhale, 1 + 0.05 * inhale, 0.7 * (1 + 0.06 * inhale));

      // 피 알갱이: 정맥은 고르게, 동맥은 심실이 조일 때 울컥, 판막이 닫히면 방 안에서 기다린다
      const unit = (routes[0].length * bpm) / 60 / LOOP_BEATS;
      const arterial = 0.4 + 2.2 * vs;
      for (let i = 0; i < BLOOD_COUNT; i += 1) {
        const r = routes[route[i]];
        let s = along[i];
        const k = Math.min(r.count - 1, Math.floor(s / DS));
        const seg = r.seg[k];
        let speed = 1;
        let gate = -1; // 이 점(길 위 순번)을 넘지 못한다
        let room = 0;
        if (seg === SEG.ra || seg === SEG.la) {
          speed = avOpen > 0.5 ? 2.2 : 1;
          if (avOpen < 0.5) {
            gate = seg === SEG.ra ? r.start.rv : r.start.lv;
            room = gate - r.start[ids[seg]];
          }
        } else if (seg === SEG.rv || seg === SEG.lv) {
          speed = slOpen > 0.5 ? 3 : 1.2;
          if (slOpen < 0.5) {
            gate = seg === SEG.rv ? r.start.pa : r.start.aorta;
            room = gate - r.start[ids[seg]];
          }
        } else if (seg === SEG.pa || seg === SEG.aorta) speed = arterial;
        else if (seg === SEG.lung || seg === SEG.body) speed = 0.9;
        const next = s + unit * speed * t;
        if (gate >= 0) {
          const limit = (gate - wait[i] * room * 0.85) * DS;
          s = s > limit ? s : Math.min(next, limit);
        } else s = next;
        if (s >= r.length) {
          // 한 바퀴를 돌면 다음에는 다른 폐·다른 온몸 길로 간다 (길 첫머리는 모두 같은 대정맥)
          s -= r.length;
          if (i !== following) route[i] = Math.floor(Math.random() * routes.length);
        }
        along[i] = s;

        const rr = routes[route[i]];
        const j = Math.min(rr.count - 1, Math.floor(s / DS));
        const w = rr.width[j];
        place.set(rr.pos[j * 3] + offset[i * 3] * w, rr.pos[j * 3 + 1] + offset[i * 3 + 1] * w, rr.pos[j * 3 + 2] + offset[i * 3 + 2] * w);
        cellScale.setScalar(i === following ? 1.6 : 1);
        cells.setMatrixAt(i, matrix.compose(place, turn[i], cellScale));
        cells.setColorAt(i, tint.copy(DEOXY).lerp(OXY, rr.oxygen[j]));
        if (i === following) {
          halo.position.copy(place);
          const segId = ids[rr.seg[j]];
          if (segId === "lung") visitedLung = true;
          if (visitedLung && segId === "la") complete("lungs");
          if (labels.follow.el.textContent !== FOLLOW_TEXT[segId]) labels.follow.el.textContent = FOLLOW_TEXT[segId];
        }
      }
      cells.instanceMatrix.needsUpdate = true;
      cells.instanceColor.needsUpdate = true;
      halo.material.opacity = following >= 0 ? 0.75 + 0.25 * Math.sin(beat * Math.PI * 2) : 0;
      controls.update();

      /* ---- 정보판 ---- */
      const shownBpm = Math.round(bpm);
      const roomy = size.width > 560; // 좁은 화면에서는 정보판 글을 줄여 장면을 덜 가린다
      const key = `${shownBpm}|${Math.round(breaths)}|${roomy}`;
      if (key !== shown) {
        shown = key;
        $(".hud__place").textContent = roomy ? "초등학생 심장 · 어른은 쉴 때 약 60~80번" : "초등학생 심장";
        $(".hrt-bpm").textContent = `1분에 ${shownBpm}번`;
        $(".hrt-breath").textContent = `숨${roomy ? "은" : ""} 1분에 ${Math.round(breaths)}번`;
        $(".hrt-day").textContent = `${roomy ? "이 빠르기로 " : ""}하루면 약 ${inMan(beatsPerDay(shownBpm))} 번`;
        $(".hrt-oxy").textContent = roomy ? "산소 많은 피" : "산소 많음";
        $(".hrt-deoxy").textContent = roomy ? "산소 적은 피" : "적음";
        hud.dataset.time = shownBpm > ADULT_REST_BPM * 1.7 ? "sunset" : "day";
      }
      const pump = `scale(${(1 + 0.25 * vs).toFixed(2)})`;
      if (pump !== shownBeat) beatIcon.style.transform = shownBeat = pump;

      /* ---- 이름표 ---- */
      const { width, height } = size;
      const show = !isZoomedOut(controls, 1.4);
      labels.ra.place(anchor.set(-0.95, 1.15, 0.7), camera, width, height, show && roomy);
      labels.la.place(anchor.set(0.95, 1.15, 0.7), camera, width, height, show && roomy);
      labels.rv.place(anchor.set(-0.75, -1.55, 0.7), camera, width, height, show);
      labels.lv.place(anchor.set(0.7, -1.62, 0.7), camera, width, height, show);
      labels.lungL.place(anchor.set(-LUNG_X - 0.2, LUNG_Y - 1.55, 0), camera, width, height, show);
      labels.lungR.place(anchor.set(LUNG_X + 0.2, LUNG_Y - 1.55, 0), camera, width, height, show && roomy);
      const bodyText = roomy ? "온몸 (근육·뇌·장기)" : "온몸";
      if (labels.body.el.textContent !== bodyText) labels.body.el.textContent = bodyText;
      labels.body.place(anchor.set(roomy ? -3.9 : -2.1, PAD_Y - 0.2, 0.3), camera, width, height, show);
      labels.aorta.place(anchor.set(1.95, 3.25, -0.6), camera, width, height, show && roomy);
      labels.pa.place(anchor.set(-1.3, 2.7, 0.4), camera, width, height, show && roomy);
      labels.vc.place(anchor.set(-2.95, -1.3, 0), camera, width, height, show && roomy);
      labels.pv.place(anchor.set(2.35, 0.45, 0.2), camera, width, height, show && roomy);
      labels.follow.place(halo.position, camera, width, height, following >= 0);
    },
  };
}
