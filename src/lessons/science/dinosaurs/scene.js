import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { createLabel, createOrbitControls, isZoomedOut, liftAbove } from "../../../shared/three/stage.js";
import { createSkyDome, fbm, paintTexture, seededRandom, tileNoise, useStudioLight } from "../../../shared/three/look.js";
import { BUS_HEIGHT, BUS_LENGTH, CHILD_HEIGHT, DINOSAURS, busCount, formatAgo, formatMass } from "../../../shared/dino.js";

/* 1칸 = 1m. 공룡은 모두 머리가 -x, 꼬리가 +x 쪽이고, 코끝이 자기 자리(nose)에 온다 */
const UP = new THREE.Vector3(0, 1, 0);
const ALONG = new THREE.Vector3(1, 0, 0);
const BUS_WIDTH = 2.5;
const CHILD_GAP = 1.2; // 어린이는 고른 공룡 코끝 앞에 선다
const BUS_GAP = 2.4; // 버스 앞머리는 코끝에서 이만큼 떨어져 선다 (그 사이에 어린이)
const LANE = 7.5; // 다음 공룡에게 갈 때 버스가 달리는 앞쪽 길
const PULL = 9; // 길로 나가고 들어오는 빠르기(m/s)
const FOG = 0xf0dcb4;
const { smoothstep, lerp } = THREE.MathUtils;

/* ---------------- 공룡 모양 ----------------
   spine: 코끝 → 꼬리 끝 등뼈를 따라 [x, y, z, 옆 반지름, 위아래 반지름]. 그 둘레를 타원으로 쓸어 매끈한 몸을 만든다.
   legs/arms: 몸 오른쪽(+z) 다리 [x, y, z, 반지름] (왼쪽은 거울로 만든다), foot: [x, y, z, 가로, 높이, 폭].
   eye/mouth 의 i 는 spine 몇 번째 점쯤인지(소수 가능), angle 은 옆(0)에서 위로 돌린 각도. top 은 이름표를 띄울 가장 높은 곳 */
const SHAPES = {
  compy: {
    spine: [[0, 0.33, 0, 0.008, 0.008], [0.035, 0.345, 0, 0.026, 0.028], [0.075, 0.36, 0, 0.034, 0.036], [0.115, 0.345, 0, 0.026, 0.028], [0.17, 0.3, 0, 0.024, 0.026], [0.26, 0.255, 0, 0.06, 0.068], [0.37, 0.26, 0, 0.058, 0.06], [0.5, 0.255, 0, 0.03, 0.032], [0.72, 0.23, 0, 0.014, 0.014], [1.0, 0.2, 0, 0.002, 0.002]],
    legs: [{ points: [[0.37, 0.24, 0.03, 0.03], [0.34, 0.17, 0.04, 0.026], [0.39, 0.075, 0.04, 0.012], [0.36, 0.015, 0.04, 0.009]], foot: [0.345, 0.01, 0.04, 0.035, 0.01, 0.016] }],
    arms: [{ points: [[0.24, 0.23, 0.04, 0.012], [0.22, 0.2, 0.05, 0.009], [0.2, 0.205, 0.05, 0.006]] }],
    eye: { i: 1.7, angle: 0.45, r: 0.014 },
    mouth: { from: 0.2, to: 1.5, angle: -0.5, r: 0.0025 },
    colors: { back: 0x7aa83e, belly: 0xf2e6b8, stripe: 0x4e7a2a, every: 0.05 },
    sway: [0.4, 1, 0.05, 3],
    top: [0.075, 0.4],
  },
  raptor: {
    spine: [[0, 0.56, 0, 0.012, 0.012], [0.07, 0.585, 0, 0.042, 0.045], [0.16, 0.615, 0, 0.06, 0.062], [0.25, 0.6, 0, 0.05, 0.052], [0.35, 0.53, 0, 0.045, 0.05], [0.5, 0.49, 0, 0.1, 0.115], [0.68, 0.5, 0, 0.11, 0.12], [0.84, 0.52, 0, 0.085, 0.09], [1.1, 0.53, 0, 0.05, 0.05], [1.5, 0.53, 0, 0.028, 0.028], [2, 0.53, 0, 0.004, 0.004]],
    legs: [{ points: [[0.8, 0.48, 0.07, 0.07], [0.74, 0.36, 0.08, 0.06], [0.7, 0.28, 0.085, 0.04], [0.8, 0.11, 0.085, 0.022], [0.73, 0.02, 0.085, 0.016]], foot: [0.71, 0.015, 0.085, 0.06, 0.016, 0.028] }],
    arms: [{ points: [[0.47, 0.45, 0.09, 0.025], [0.42, 0.37, 0.12, 0.02], [0.5, 0.33, 0.13, 0.014], [0.55, 0.32, 0.13, 0.008]] }],
    eye: { i: 1.8, angle: 0.4, r: 0.022 },
    mouth: { from: 0.2, to: 1.7, angle: -0.5, r: 0.004 },
    colors: { back: 0xa8642e, belly: 0xf0dcb8, stripe: 0x6a3a1a, every: 0.09, feather: 0x6a3a1a, featherTip: 0xf4e4c4 },
    sway: [0.85, 2, 0.05, 2.6],
    top: [0.16, 0.7],
  },
  stego: {
    spine: [[0, 0.85, 0, 0.06, 0.06], [0.25, 0.92, 0, 0.17, 0.19], [0.55, 1.0, 0, 0.21, 0.24], [0.95, 1.12, 0, 0.24, 0.28], [1.7, 1.5, 0, 0.5, 0.55], [2.7, 1.95, 0, 0.82, 0.85], [3.9, 2.3, 0, 0.98, 1.0], [5.0, 2.35, 0, 0.88, 0.92], [6.2, 2.05, 0, 0.55, 0.55], [7.5, 1.55, 0, 0.28, 0.28], [9, 1.1, 0, 0.04, 0.04]],
    legs: [
      { points: [[2.7, 1.55, 0.5, 0.34], [2.6, 0.9, 0.55, 0.26], [2.68, 0.15, 0.55, 0.22]], foot: [2.68, 0.1, 0.55, 0.28, 0.12, 0.26] },
      { points: [[4.9, 2.0, 0.55, 0.5], [4.6, 1.15, 0.6, 0.36], [4.8, 0.15, 0.6, 0.26]], foot: [4.78, 0.1, 0.6, 0.32, 0.13, 0.28] },
    ],
    eye: { i: 1.7, angle: 0.4, r: 0.055 },
    mouth: { from: 0.15, to: 1.5, angle: -0.55, r: 0.012 },
    colors: { back: 0x8a9a56, belly: 0xeadcae, stripe: 0x6a7a3e, every: 0.6, plate: 0xe0763a, plateTip: 0xffd27a, spike: 0xf4ead0 },
    sway: [5.2, 9, 0.25, 1.3],
    top: [4.4, 4],
  },
  trex: {
    spine: [[0, 3.0, 0, 0.14, 0.16], [0.3, 3.08, 0, 0.36, 0.42], [0.8, 3.24, 0, 0.48, 0.6], [1.3, 3.36, 0, 0.54, 0.62], [1.9, 3.15, 0, 0.46, 0.52], [2.7, 2.95, 0, 0.72, 0.9], [3.7, 2.95, 0, 0.88, 1.0], [4.7, 3.15, 0, 0.72, 0.78], [6.2, 3.05, 0, 0.5, 0.55], [8, 2.75, 0, 0.3, 0.33], [10, 2.35, 0, 0.14, 0.16], [12, 1.95, 0, 0.02, 0.02]],
    legs: [{ points: [[4.55, 2.75, 0.5, 0.55], [4.25, 2.1, 0.62, 0.58], [3.85, 1.45, 0.66, 0.36], [4.35, 0.6, 0.62, 0.2], [4.05, 0.18, 0.62, 0.15]], foot: [3.8, 0.13, 0.62, 0.55, 0.14, 0.3] }],
    arms: [{ points: [[2.5, 2.45, 0.6, 0.13], [2.25, 2.1, 0.75, 0.1], [1.95, 2.15, 0.78, 0.07], [1.85, 2.2, 0.78, 0.04]] }],
    eye: { i: 2.55, angle: 0.5, r: 0.14 },
    mouth: { from: 0.2, to: 2.4, angle: -0.42, r: 0.035 },
    colors: { back: 0x4f8a4a, belly: 0xe8d9a8, stripe: 0x3a6a38, every: 0.9 },
    sway: [4.8, 12, 0.35, 1.2],
    top: [1.2, 4],
  },
  brachio: {
    spine: [[0, 11.05, 0, 0.1, 0.1], [0.3, 11.2, 0, 0.3, 0.3], [0.75, 11.45, 0, 0.36, 0.42], [1.15, 11.35, 0, 0.3, 0.34], [1.7, 10.6, 0, 0.3, 0.34], [2.8, 8.9, 0, 0.42, 0.48], [4.1, 7.15, 0, 0.6, 0.68], [5.5, 5.95, 0, 0.95, 1.05], [7.1, 5.3, 0, 1.38, 1.45], [9.3, 4.85, 0, 1.55, 1.55], [11.5, 4.55, 0, 1.3, 1.35], [13.5, 4.1, 0, 0.85, 0.85], [16.2, 3.35, 0, 0.5, 0.5], [19, 2.45, 0, 0.22, 0.22], [22, 1.75, 0, 0.03, 0.03]],
    legs: [
      { points: [[7.2, 4.7, 1.0, 0.6], [7.0, 2.6, 1.05, 0.48], [7.15, 0.3, 1.05, 0.44]], foot: [7.15, 0.2, 1.05, 0.55, 0.22, 0.5] },
      { points: [[11.3, 4.0, 0.95, 0.75], [10.9, 2.2, 1.0, 0.55], [11.15, 0.3, 1.0, 0.48]], foot: [11.15, 0.2, 1.0, 0.62, 0.22, 0.55] },
    ],
    eye: { i: 1.6, angle: 0.35, r: 0.1 },
    mouth: { from: 0.15, to: 1.3, angle: -0.5, r: 0.025 },
    colors: { back: 0x6f8fa8, belly: 0xe2e4d0, stripe: 0x5a7890, every: 1.4 },
    sway: [12, 22, 0.8, 0.8],
    top: [0.85, 12],
  },
  argentino: {
    spine: [[0, 7.25, 0, 0.12, 0.12], [0.4, 7.4, 0, 0.36, 0.36], [0.9, 7.5, 0, 0.42, 0.48], [1.4, 7.4, 0, 0.36, 0.4], [2.2, 7.05, 0, 0.42, 0.48], [4.2, 6.6, 0, 0.66, 0.76], [6.6, 6.1, 0, 1.05, 1.15], [8.9, 5.5, 0, 1.6, 1.7], [11.3, 5.05, 0, 2.05, 2.05], [14.2, 4.95, 0, 2.3, 2.2], [17, 5.0, 0, 1.95, 1.9], [20, 4.75, 0, 1.25, 1.25], [24, 3.9, 0, 0.66, 0.66], [28.5, 2.85, 0, 0.28, 0.28], [33, 2.0, 0, 0.04, 0.04]],
    legs: [
      { points: [[11.2, 4.1, 1.35, 0.9], [11.0, 2.1, 1.4, 0.7], [11.15, 0.35, 1.4, 0.66]], foot: [11.15, 0.25, 1.4, 0.8, 0.3, 0.75] },
      { points: [[16.8, 4.1, 1.3, 1.05], [16.3, 2.3, 1.35, 0.8], [16.6, 0.35, 1.35, 0.7]], foot: [16.6, 0.25, 1.35, 0.85, 0.3, 0.78] },
    ],
    eye: { i: 1.7, angle: 0.35, r: 0.11 },
    mouth: { from: 0.2, to: 1.4, angle: -0.5, r: 0.03 },
    colors: { back: 0xb08a5e, belly: 0xf0e2c6, stripe: 0x8c6a44, every: 1.8 },
    sway: [18, 33, 1.0, 0.65],
    top: [0.9, 8],
  },
};

const BODIES = {
  compy: { id: "compy", title: "🦎 콤프소그나투스", text: "몸길이 약 1m, 무게 약 3kg으로 닭과 비슷했어요. 날쌔게 뛰어다니며 작은 동물을 잡아먹었어요. 화석의 배 속에서 도마뱀 뼈가 나온 적도 있어요!" },
  raptor: { id: "raptor", title: "🪶 벨로키랍토르", text: "몸길이는 약 2m지만 절반쯤이 꼬리라서, 무게는 약 15kg으로 칠면조만 했어요. 앞다리 뼈에 깃털이 붙었던 자국이 남아 있어 깃털 난 공룡이었다는 걸 알아요. 뒷발에는 낫처럼 휜 큰 발톱이 있었어요." },
  stego: { id: "stego", title: "🛡️ 스테고사우루스", text: "등에 커다란 골판이 두 줄로 엇갈려 서 있고, 꼬리 끝에는 뾰족한 가시가 있었어요. 가시는 몸을 지키는 데 썼어요. 골판을 왜 가졌는지는 아직 연구 중인데, 서로 뽐내거나 알아보는 데 썼다는 생각이 많아요." },
  trex: { id: "trex", title: "🦖 티라노사우루스", text: "몸길이 약 12m로 버스 한 대만 했고, 무게는 약 8톤이에요. 무는 힘이 땅 위에 살았던 동물 가운데 가장 셌을 거예요. 앞다리는 짧았지만 근육이 단단했어요." },
  brachio: { id: "brachio", title: "🦒 브라키오사우루스", text: "앞다리가 뒷다리보다 길어서 몸이 앞쪽으로 높았어요. 목을 들면 머리가 땅에서 약 12m, 4층 건물 높이쯤이라 높은 나무의 잎도 먹을 수 있었어요." },
  argentino: { id: "argentino", title: "🦕 아르젠티노사우루스", text: "지금까지 발견된 가장 큰 공룡 가운데 하나예요. 등뼈 하나의 높이가 약 1.6m로 어린이 키보다 컸어요! 다만 뼈가 몇 개만 발견되어서 길이 약 30~35m, 무게 약 70톤은 어림한 값이에요." },
  bird: { id: "bird", title: "🐔 닭 — 살아 있는 공룡", text: "새는 깃털 난 작은 육식 공룡의 후손이라 과학자들은 새도 공룡이라고 불러요. 그래서 닭은 악어보다 티라노사우루스와 더 가까운 친척이에요!" },
  bus: { id: "bus", title: "🚌 버스", text: "길이 12m, 높이 3.2m인 큰 버스예요. 공룡 몸길이를 버스 몇 대로 세어 보세요. 티라노사우루스는 딱 버스 한 대 길이예요." },
  child: { id: "child", title: "🧒 어린이", text: "키 1.4m인 10살 어린이예요. 콤프소그나투스나 벨로키랍토르보다는 크지만, 브라키오사우루스 앞다리 길이에도 못 미쳐요." },
};

/* ---------------- 쓸어 만든 몸통 ---------------- */

/** 등뼈 곡선 둘레로 타원 단면을 쓸어 몸통·다리를 만든다. ref 는 단면을 세울 기준 방향(몸통은 위, 다리는 앞뒤) */
function tube(points, ref = UP) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const radii = new THREE.CatmullRomCurve3(points.map(([, , , rw, rh = rw]) => new THREE.Vector3(rw, rh, 0)));
  const p = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const side = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const r = new THREE.Vector3();
  /** t(0~1) 자리, 옆에서 위로 angle 만큼 돈 겉면 점. grow 0 이면 가운데 */
  const at = (t, angle, out, grow = 1) => {
    curve.getPoint(t, p);
    curve.getTangent(t, tan);
    side.crossVectors(tan, ref).normalize();
    nrm.crossVectors(side, tan).normalize();
    radii.getPoint(t, r);
    return out
      .copy(p)
      .addScaledVector(side, Math.max(r.x, 0.0005) * grow * Math.cos(angle))
      .addScaledVector(nrm, Math.max(r.y, 0.0005) * grow * Math.sin(angle));
  };
  // x 로 등뼈 자리(t)를 찾으려고 가운데 선을 미리 훑어 둔다
  const samples = Array.from({ length: 241 }, (_, i) => curve.getPoint(i / 240).x);
  const tAtX = (x) => samples.reduce((best, sx, i) => (Math.abs(sx - x) < Math.abs(samples[best] - x) ? i : best), 0) / 240;
  return {
    at,
    tAtX,
    /** paint(color, x, y, up): up 은 단면의 위(1)·아래(-1) — 등과 배 색을 나눈다 */
    geometry(segments, radial, paint) {
      const count = (segments + 1) * radial;
      const positions = new Float32Array(count * 3);
      const colors = new Float32Array(count * 3);
      const v = new THREE.Vector3();
      const c = new THREE.Color();
      for (let i = 0; i <= segments; i += 1) {
        for (let j = 0; j < radial; j += 1) {
          const a = (j / radial) * Math.PI * 2;
          at(i / segments, a, v);
          const k = (i * radial + j) * 3;
          v.toArray(positions, k);
          paint(c, v.x, v.y, Math.sin(a));
          c.toArray(colors, k);
        }
      }
      const index = [];
      for (let i = 0; i < segments; i += 1) {
        for (let j = 0; j < radial; j += 1) {
          const a = i * radial + j;
          const b = (i + 1) * radial + j;
          const cc = (i + 1) * radial + ((j + 1) % radial);
          const d = i * radial + ((j + 1) % radial);
          index.push(a, b, d, b, cc, d);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      g.setIndex(index);
      g.computeVertexNormals();
      return g;
    },
  };
}

/** 모양을 옮기고 꼭짓점 색을 칠해 합칠 수 있게 만든다. color 는 색 하나 또는 (color, x, y, z) 함수(옮기기 전 좌표) */
function piece(geometry, color, matrix) {
  geometry.deleteAttribute("uv");
  const p = geometry.attributes.position;
  const colors = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i += 1) {
    if (typeof color === "function") color(c, p.getX(i), p.getY(i), p.getZ(i));
    else c.set(color);
    c.toArray(colors, i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  if (matrix) geometry.applyMatrix4(matrix);
  return geometry;
}

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const tmpS = new THREE.Vector3();
const tmpP = new THREE.Vector3();
/** 자리·회전(오일러)·크기로 행렬을 만든다 */
const pose = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  tmpM.compose(tmpP.set(x, y, z), tmpQ.setFromEuler(tmpE.set(rx, ry, rz, "YZX")), tmpS.set(sx, sy, sz));

/** 납작하게 늘인 깃털·잎 한 장: 뿌리가 원점, +x 로 뻗는다 */
const blade = (length, width, thickness, color) =>
  piece(new THREE.SphereGeometry(1, 10, 6).translate(1, 0, 0), color, new THREE.Matrix4().makeScale(length / 2, thickness, width)); // 색은 늘이기 전 x(0~2)로 칠한다

/** 꼬리 쪽이 흔들리는 셰이더: 꼭짓점 x 가 sway[0]~[1] 사이에서 점점 크게 옆으로 흔든다 */
function swayMaterial(time, [from, to, amp, speed]) {
  const material = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.62, clearcoat: 0.22, clearcoatRoughness: 0.55 });
  const sway = { value: new THREE.Vector4(from, to, amp, speed) };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.uniforms.uSway = sway;
    shader.vertexShader =
      "uniform float uTime;\nuniform vec4 uSway;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        float swayK = clamp((transformed.x - uSway.x) / (uSway.y - uSway.x), 0.0, 1.0);
        transformed.z += uSway.z * swayK * swayK * sin(uTime * uSway.w - swayK * 1.8);`
      );
  };
  return material;
}

/** 등은 짙고 배는 옅은 색, 등에는 가로 줄무늬 */
function skinPaint({ back, belly, stripe, every }) {
  const b = new THREE.Color(back);
  const w = new THREE.Color(belly);
  const s = new THREE.Color(stripe);
  return (c, x, y, up) => {
    c.copy(w).lerp(b, smoothstep(up, -0.55, 0.35));
    const band = smoothstep(Math.sin((x / every) * Math.PI), 0.45, 0.85) * smoothstep(up, 0.15, 0.65);
    c.lerp(s, band * 0.8);
  };
}

/** 공룡 한 마리: 몸·다리·장식을 한 덩어리로 합치고(꼬리가 함께 흔들린다), 눈은 따로 붙여 깜빡인다 */
function buildDino(id, time) {
  const shape = SHAPES[id];
  const n = shape.spine.length - 1;
  const body = tube(shape.spine);
  const segments = Math.round(70 + n * 6);
  const paint = skinPaint(shape.colors);
  const limbColor = new THREE.Color(shape.colors.back).lerp(new THREE.Color(shape.colors.belly), 0.25);
  const toeColor = limbColor.clone().multiplyScalar(0.72);
  const parts = [body.geometry(segments, 28, paint)];
  const v = new THREE.Vector3();

  for (const side of [1, -1]) {
    for (const limb of [...shape.legs, ...(shape.arms || [])]) {
      const points = limb.points.map(([x, y, z, r]) => [x, y, z * side, r]);
      const footY = limb.points.at(-1)[1];
      const top = limb.points[0][1];
      parts.push(tube(points, ALONG).geometry(26, 14, (c, x, y) => c.copy(limbColor).lerp(toeColor, 1 - smoothstep(y, footY, footY + (top - footY) * 0.4))));
      if (limb.foot) {
        const [x, y, z, sx, sy, sz] = limb.foot;
        parts.push(piece(new THREE.SphereGeometry(1, 16, 10), toeColor, pose(x, y, z * side, 0, 0, 0, sx, sy, sz)));
      }
    }
  }

  // 웃는 입 선과 콧구멍
  const n2t = (i) => i / n;
  const { mouth, eye } = shape;
  const smile = [];
  for (let k = 0; k <= 8; k += 1) {
    const s = k / 8;
    smile.push(body.at(n2t(mouth.from + (mouth.to - mouth.from) * s), mouth.angle + 0.28 * s * s, new THREE.Vector3(), 1.01));
  }
  const smileCurve = new THREE.CatmullRomCurve3(smile);
  const dark = 0x3a2418;
  for (const side of [1, -1]) {
    const g = new THREE.TubeGeometry(smileCurve, 16, mouth.r, 6);
    if (side < 0) g.scale(1, 1, -1).index.array.reverse(); // 거울로 뒤집으면 면 방향도 뒤집는다
    parts.push(piece(g, dark));
    body.at(n2t(0.45), 0.6, v);
    parts.push(piece(new THREE.SphereGeometry(mouth.r * 1.6, 8, 6), dark, pose(v.x, v.y, v.z * side)));
  }

  const extras = EXTRAS[id];
  if (extras) extras(parts, body, shape);

  const geometry = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  const mesh = new THREE.Mesh(geometry, swayMaterial(time, shape.sway));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.body = BODIES[id];

  const group = new THREE.Group();
  group.add(mesh);

  // 크고 반짝이는 눈: 흰자 + 까만 눈동자 + 빛 한 점
  const eyes = [];
  const center = new THREE.Vector3();
  const out = new THREE.Vector3();
  const white = new THREE.MeshStandardMaterial({ color: 0xfffdf6, roughness: 0.25 });
  const pupil = new THREE.MeshStandardMaterial({ color: 0x1a1410, roughness: 0.2 });
  const shine = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const side of [1, -1]) {
    body.at(n2t(eye.i), 0, center, 0);
    body.at(n2t(eye.i), eye.angle, v);
    center.z *= side;
    v.z *= side;
    out.copy(v).sub(center).normalize();
    const e = new THREE.Group();
    e.position.copy(v).addScaledVector(out, -eye.r * 0.35);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(eye.r, 20, 14), white);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(eye.r * 0.58, 16, 12), pupil);
    dot.position.copy(out).multiplyScalar(eye.r * 0.55).add(tmpP.set(-eye.r * 0.12, 0, 0));
    const spark = new THREE.Mesh(new THREE.SphereGeometry(eye.r * 0.17, 8, 6), shine);
    spark.position.copy(out).multiplyScalar(eye.r * 1.0).add(tmpP.set(-eye.r * 0.2, eye.r * 0.3, 0));
    e.add(ball, dot, spark);
    group.add(e);
    eyes.push(e);
  }
  return { group, mesh, eyes };
}

/** 공룡마다 붙는 장식: 골판·가시, 깃털, 이마 볏 */
const EXTRAS = {
  stego(parts, body, shape) {
    const v = new THREE.Vector3();
    const topAt = (x) => body.at(body.tAtX(x), Math.PI / 2, v).y;
    const base = new THREE.Color(shape.colors.plate);
    const tip = new THREE.Color(shape.colors.plateTip);
    for (let i = 0; i < 17; i += 1) {
      const x = 1.35 + i * 0.37;
      const h = 0.2 + 0.62 * Math.exp(-(((x - 4.4) / 1.9) ** 2));
      // 둥근 공을 위로 갈수록 좁히고 얇게 눌러 연잎 모양 골판을 만든다
      const g = new THREE.SphereGeometry(1, 16, 12);
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k += 1) p.setXYZ(k, p.getX(k) * (1 - 0.55 * Math.max(p.getY(k), 0)), p.getY(k), p.getZ(k) * 0.11);
      g.computeVertexNormals();
      parts.push(piece(g, (c, gx, gy) => c.copy(base).lerp(tip, smoothstep(gy, -0.2, 0.9)), pose(x, topAt(x) + h * 0.72, i % 2 ? 0.12 : -0.12, 0, 0, i % 2 ? 0.08 : -0.08, h * 0.85, h, h)));
    }
    // 꼬리 끝 가시 네 개: 옆·위·뒤로 뻗는다
    for (const [x, side] of [[8.0, 1], [8.0, -1], [8.55, 1], [8.55, -1]]) {
      body.at(body.tAtX(x), side > 0 ? 0.6 : Math.PI - 0.6, v);
      const dir = new THREE.Vector3(0.55, 0.5, 0.65 * side).normalize();
      const g = new THREE.ConeGeometry(0.06, 0.6, 10).translate(0, 0.3, 0);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir));
      parts.push(piece(g, shape.colors.spike, tmpM.makeTranslation(v.x, v.y, v.z)));
    }
  },
  raptor(parts, body, shape) {
    const feather = new THREE.Color(shape.colors.feather);
    const tip = new THREE.Color(shape.colors.featherTip);
    // 깃털 한 장: 뿌리는 짙고 끝은 옅은 줄무늬
    const plume = (length, width) => blade(length, width, width * 0.22, (c, x) => c.copy(feather).lerp(tip, smoothstep(x, 1.3, 1.9)));
    for (const side of [1, -1]) {
      // 앞다리 깃털: 팔뚝을 따라 뒤아래로 늘어진다
      for (let k = 0; k < 5; k += 1) {
        const s = k / 4;
        parts.push(plume(0.13 + 0.05 * s, 0.022).applyMatrix4(pose(0.42 + 0.12 * s, 0.37 - 0.045 * s, 0.14 * side, Math.PI / 2, 0, -0.9 + 0.25 * s)));
      }
      // 이마 볏
      for (let k = 0; k < 3; k += 1) parts.push(plume(0.06, 0.012).applyMatrix4(pose(0.15 + k * 0.03, 0.665, 0.012 * side, Math.PI / 2, 0.12 * side, 0.7 - k * 0.15)));
    }
    // 꼬리 깃털 부채
    for (let k = 0; k < 9; k += 1) {
      const s = k / 8;
      const x = 1.2 + s * 0.75;
      for (const side of [1, -1]) parts.push(plume(0.2 - 0.05 * s, 0.026).applyMatrix4(pose(x, 0.53, 0.015 * side, 0, -0.9 * side + 0.6 * side * s, 0.04)));
    }
  },
  brachio(parts, body, shape) {
    // 콧등 위로 둥글게 솟은 머리
    parts.push(piece(new THREE.SphereGeometry(1, 16, 12), shape.colors.back, pose(0.82, 11.72, 0, 0, 0, 0.2, 0.3, 0.2, 0.24)));
  },
};

/* ---------------- 버스 · 어린이 · 닭 ---------------- */

function createBus() {
  const bus = new THREE.Group();
  const paintMat = new THREE.MeshPhysicalMaterial({ color: 0xffc21f, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.2 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x1c2a3c, roughness: 0.08, metalness: 0.3, clearcoat: 1 });
  const black = new THREE.MeshStandardMaterial({ color: 0x23252a, roughness: 0.7 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xd8dce4, metalness: 0.85, roughness: 0.28 });
  const add = (geometry, material, x, y, z) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = true;
    bus.add(m);
    return m;
  };
  add(new RoundedBoxGeometry(BUS_LENGTH, 2.7, BUS_WIDTH, 4, 0.25), paintMat, 0, 1.85, 0);
  // 창문 띠와 창틀
  add(new THREE.BoxGeometry(BUS_LENGTH - 2.2, 0.95, BUS_WIDTH + 0.02), glass, -0.5, 2.45, 0);
  for (let x = -5.4; x <= 4.2; x += 1.2) add(new THREE.BoxGeometry(0.12, 0.96, BUS_WIDTH + 0.04), paintMat, x, 2.45, 0);
  add(new THREE.BoxGeometry(0.06, 1.25, BUS_WIDTH - 0.3), glass, BUS_LENGTH / 2 - 0.01, 2.3, 0); // 앞 유리
  add(new THREE.BoxGeometry(0.06, 0.8, BUS_WIDTH - 0.5), glass, -BUS_LENGTH / 2 + 0.01, 2.5, 0);
  add(new THREE.BoxGeometry(BUS_LENGTH + 0.02, 0.1, BUS_WIDTH + 0.02), black, 0, 1.7, 0); // 허리 띠
  for (const x of [BUS_LENGTH / 2, -BUS_LENGTH / 2]) add(new RoundedBoxGeometry(0.22, 0.32, BUS_WIDTH + 0.04, 2, 0.08), black, x, 0.72, 0); // 범퍼
  for (const z of [0.85, -0.85]) {
    add(new THREE.SphereGeometry(0.14, 12, 8), new THREE.MeshStandardMaterial({ color: 0xfffbe0, emissive: 0xfff2b0, emissiveIntensity: 0.6 }), BUS_LENGTH / 2 + 0.04, 1.0, z);
    add(new THREE.SphereGeometry(0.1, 10, 8), new THREE.MeshStandardMaterial({ color: 0xff4a3a, emissive: 0xff2a1a, emissiveIntensity: 0.4 }), -BUS_LENGTH / 2 - 0.03, 1.0, z);
  }
  const wheels = [];
  const tire = new THREE.CylinderGeometry(0.52, 0.52, 0.36, 24).rotateX(Math.PI / 2);
  const hub = new THREE.CylinderGeometry(0.26, 0.26, 0.38, 6).rotateX(Math.PI / 2);
  for (const x of [3.9, -3.5]) {
    for (const z of [1.1, -1.1]) {
      const w = add(tire, black, x, 0.52, z);
      w.add(new THREE.Mesh(hub, chrome));
      wheels.push(w);
    }
  }
  bus.children.forEach((m) => (m.userData.body = BODIES.bus));
  return { bus, wheels };
}

function createGhostBus() {
  const g = new THREE.Group();
  const box = new THREE.BoxGeometry(BUS_LENGTH - 0.15, BUS_HEIGHT - 0.25, BUS_WIDTH);
  const fill = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: 0xffd65a, transparent: true, opacity: 0, depthWrite: false }));
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: 0xffe68a, transparent: true, opacity: 0 }));
  fill.position.y = edges.position.y = (BUS_HEIGHT + 0.25) / 2;
  g.add(fill, edges);
  return { group: g, fill, edges };
}

function createChild() {
  const child = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0xf1c7a0, roughness: 0.7 });
  const shirt = new THREE.MeshStandardMaterial({ color: 0x2f8ae0, roughness: 0.75 });
  const shorts = new THREE.MeshStandardMaterial({ color: 0x2a3560, roughness: 0.8 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0xff6a3d, roughness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a1e18, roughness: 0.6 });
  const mesh = (g, m, x, y, z) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    o.castShadow = true;
    o.userData.body = BODIES.child;
    return o;
  };
  for (const z of [-0.07, 0.07]) {
    child.add(mesh(new THREE.CapsuleGeometry(0.055, 0.55, 4, 10), skin, 0, 0.34, z), mesh(new THREE.SphereGeometry(0.07, 12, 8).scale(1.5, 0.6, 1), dark, 0.03, 0.02, z));
  }
  child.add(
    mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.2, 16), shorts, 0, 0.68, 0),
    mesh(new THREE.CapsuleGeometry(0.15, 0.28, 6, 16), shirt, 0, 0.95, 0),
    mesh(new THREE.SphereGeometry(0.125, 20, 16), skin, 0, 1.265, 0),
    mesh(new RoundedBoxGeometry(0.16, 0.3, 0.26, 3, 0.05), capMat, -0.17, 0.98, 0) // 가방
  );
  const cap = mesh(new THREE.SphereGeometry(0.13, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), capMat, 0, 1.285, 0);
  const brim = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.015, 16).scale(1.3, 1, 1), capMat, 0.12, 1.29, 0);
  child.add(cap, brim);
  for (const z of [-0.045, 0.045]) child.add(mesh(new THREE.SphereGeometry(0.016, 8, 6), dark, 0.115, 1.28, z));
  const arms = [-1, 1].map((s) => {
    const pivot = new THREE.Group();
    pivot.position.set(0, 1.12, 0.19 * s);
    pivot.add(mesh(new THREE.CapsuleGeometry(0.045, 0.38, 4, 10), shirt, 0, -0.22, 0));
    child.add(pivot);
    return pivot;
  });
  // 누르기 쉬운 보이지 않는 기둥
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.5, 8), new THREE.MeshBasicMaterial());
  hit.visible = false;
  hit.position.y = 0.75;
  hit.userData.body = BODIES.child;
  child.add(hit);
  return { child, arms, hit };
}

function createChicken() {
  const hen = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xfbf6ea, roughness: 0.85 });
  const red = new THREE.MeshStandardMaterial({ color: 0xe8352a, roughness: 0.5 });
  const yellow = new THREE.MeshStandardMaterial({ color: 0xf6b52a, roughness: 0.55 });
  const add = (parent, g, m, x, y, z) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    o.castShadow = true;
    parent.add(o);
    return o;
  };
  add(hen, new THREE.SphereGeometry(1, 20, 14).scale(0.17, 0.13, 0.12), white, 0, 0.24, 0);
  const tail = add(hen, new THREE.SphereGeometry(1, 14, 10).scale(0.06, 0.11, 0.05), white, 0.15, 0.33, 0);
  tail.rotation.z = -0.5;
  for (const z of [-0.04, 0.04]) {
    add(hen, new THREE.CylinderGeometry(0.008, 0.008, 0.12, 6), yellow, 0.01, 0.09, z);
    add(hen, new THREE.SphereGeometry(1, 8, 6).scale(0.035, 0.006, 0.02), yellow, -0.01, 0.03, z);
  }
  // 고개를 숙여 모이를 쪼는 머리 (목 뿌리를 돌린다)
  const neck = new THREE.Group();
  neck.position.set(-0.11, 0.3, 0);
  hen.add(neck);
  add(neck, new THREE.SphereGeometry(0.065, 16, 12), white, -0.04, 0.1, 0);
  add(neck, new THREE.ConeGeometry(0.018, 0.05, 8).rotateZ(Math.PI / 2), yellow, -0.115, 0.095, 0);
  for (const [x, y] of [[-0.07, 0.17], [-0.035, 0.18], [0, 0.165]]) add(neck, new THREE.SphereGeometry(0.022, 8, 6), red, x, y, 0);
  add(neck, new THREE.SphereGeometry(1, 8, 6).scale(0.014, 0.025, 0.01), red, -0.095, 0.05, 0);
  for (const z of [-0.05, 0.05]) add(neck, new THREE.SphereGeometry(0.011, 8, 6), new THREE.MeshBasicMaterial({ color: 0x111111 }), -0.08, 0.115, z);
  const hit = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 8), new THREE.MeshBasicMaterial());
  hit.visible = false;
  hit.position.y = 0.25;
  hit.userData.body = BODIES.bird;
  hen.add(hit);
  return { hen, neck, hit };
}

/* ---------------- 옛날 들판 ---------------- */

const terrainNoise = tileNoise(37, 32);
/** 공룡이 선 줄은 평평하고, 멀어질수록 낮은 언덕과 먼 산이 둘러싼다 */
function groundHeight(x, z) {
  const d = Math.hypot(x / 1.5, z);
  const rolling = fbm(terrainNoise, x * 0.018 + 3, z * 0.018 + 7, 4) * 7 * smoothstep(d, 70, 170);
  const ridge = smoothstep(d, 240, 430) ** 1.4 * (24 + 90 * fbm(terrainNoise, x * 0.007 + 1, z * 0.007 + 4, 4));
  return rolling + ridge;
}

function createTerrain(trackFrom, trackTo) {
  const geometry = new THREE.PlaneGeometry(1400, 1400, 220, 220);
  geometry.rotateX(-Math.PI / 2);
  const p = geometry.attributes.position;
  const colors = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  const moss = new THREE.Color(0x7f9a46);
  const olive = new THREE.Color(0x9a9a54);
  const earth = new THREE.Color(0xc0a06a);
  const track = new THREE.Color(0xc9a878);
  const far = new THREE.Color(0x7a8a6a);
  for (let i = 0; i < p.count; i += 1) {
    const x = p.getX(i);
    const z = p.getZ(i);
    p.setY(i, groundHeight(x, z));
    const n = fbm(terrainNoise, x * 0.03, z * 0.03, 4);
    c.copy(moss).lerp(olive, smoothstep(n, 0.35, 0.65)).lerp(earth, smoothstep(n, 0.6, 0.75) * 0.7);
    // 버스가 달리는 흙길
    const onTrack = (1 - smoothstep(Math.abs(z - LANE), 1.6, 3.2)) * (1 - smoothstep(Math.max(trackFrom - x, x - trackTo, 0), 0, 8));
    c.lerp(track, onTrack * 0.85);
    c.lerp(far, smoothstep(Math.hypot(x, z), 200, 420) * 0.5);
    c.toArray(colors, i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const noise = tileNoise(39, 32);
  const random = seededRandom(41);
  const map = paintTexture("dino-ground", {
    size: 256,
    repeat: 160,
    pixel(u, v) {
      const k = 200 + 45 * fbm(noise, u * 16, v * 16, 4) + (random() - 0.5) * 40;
      return [k, k * 0.98, k * 0.9];
    },
  });
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, map, roughness: 0.95 }));
  mesh.receiveShadow = true;
  return mesh;
}

/** 소철: 짧은 줄기 위에 깃 모양 잎이 둥글게 펼쳐진다. 키가 큰 나무고사리도 같은 방법(줄기만 길게) */
function palmGeometry(trunkHeight, leafLength, droop, seed) {
  const random = seededRandom(seed);
  const parts = [];
  const bark = new THREE.Color(0x6a4a30);
  const ring = new THREE.Color(0x8a6a44);
  parts.push(piece(new THREE.CylinderGeometry(0.2, 0.3, trunkHeight, 10, 8).translate(0, trunkHeight / 2, 0), (c, x, y) => c.copy(bark).lerp(ring, Math.sin(y * 28) > 0.3 ? 0.6 : 0)));
  const leaf = new THREE.Color(0x4f8a34);
  const leafTip = new THREE.Color(0x9ac25a);
  const count = 14;
  for (let k = 0; k < count; k += 1) {
    const g = blade(leafLength * (0.85 + random() * 0.3), 0.22, 0.04, (c, x) => c.copy(leaf).lerp(leafTip, smoothstep(x, 0.6, 2)));
    parts.push(g.applyMatrix4(pose(0, trunkHeight, 0, 0, (k / count) * Math.PI * 2 + random() * 0.3, 0.55 - droop * random() - (k % 2) * 0.35)));
  }
  const geometry = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  return geometry;
}

/** 원시 침엽수: 곧은 줄기 위쪽에 층층이 둥근 가지 뭉치 (높이 약 20m) */
function coniferGeometry() {
  const parts = [piece(new THREE.CylinderGeometry(0.3, 0.55, 18, 10).translate(0, 9, 0), 0x5a4030)];
  const green = new THREE.Color(0x3d6a3a);
  const light = new THREE.Color(0x5f8a48);
  for (let k = 0; k < 6; k += 1) {
    const r = 3.8 - k * 0.5;
    const y = 10.5 + k * 1.7;
    parts.push(piece(new THREE.SphereGeometry(1, 14, 8), (c, x, yy) => c.copy(green).lerp(light, smoothstep(yy, 0, 1)), pose(0, y, 0, 0, k, 0, r, 0.9, r)));
  }
  const geometry = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  return geometry;
}

/** 땅에 붙은 고사리 덤불 */
function fernGeometry() {
  const random = seededRandom(77);
  const parts = [];
  const leaf = new THREE.Color(0x5a8a36);
  const tip = new THREE.Color(0xa8c860);
  for (let k = 0; k < 9; k += 1) {
    const g = blade(0.9 + random() * 0.4, 0.13, 0.025, (c, x) => c.copy(leaf).lerp(tip, smoothstep(x, 0.5, 2)));
    parts.push(g.applyMatrix4(pose(0, 0.05, 0, 0, (k / 9) * Math.PI * 2 + random() * 0.4, 0.75 + random() * 0.3)));
  }
  const geometry = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  return geometry;
}

/** 여러 그루를 한 번에 그린다 */
function scatter(geometry, spots, tint) {
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), spots.length);
  const c = new THREE.Color();
  spots.forEach(([x, z, s, turn, shade], i) => {
    mesh.setMatrixAt(i, pose(x, groundHeight(x, z) - 0.05, z, 0, turn, 0, s));
    mesh.setColorAt(i, c.set(tint).multiplyScalar(shade));
  });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** 둥근 빛 번짐 (화산 연기) */
const softTexture = () =>
  paintTexture("dino-soft", {
    size: 128,
    paint(ctx, size) {
      const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.45, "rgba(255,255,255,0.5)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    },
  });

/* ---------------- 줄 세우기 ---------------- */

const shownNumber = (v) => String(Math.round(v * 10) / 10);
const busText = (length) => {
  const ratio = busCount(length);
  return ratio >= 0.5 ? `버스 약 ${shownNumber(ratio)}대` : `버스 길이의 1/${Math.round(1 / ratio)}`;
};
/** 공룡 길이를 덮는 데 필요한 버스 수 (딱 맞으면 그 수 그대로) */
const busesFor = (length) => Math.max(1, Math.ceil(busCount(length) - 0.05));

export function createScene({ canvas, overlay, complete }) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(FOG, 170, 900);
  useStudioLight(scene, 0.35);

  // 좁은 화각으로 멀리서 본다: 앞뒤로 떨어진 것끼리 크기가 부풀어 보이는 원근 왜곡을 줄인다
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 1600);
  const controls = createOrbitControls(camera, canvas, { minDistance: 1.5, maxDistance: 260 });
  controls.maxTargetRadius = 200; // 줄이 200m 넘게 길어서 끝까지 옮겨 볼 수 있게
  controls.maxPolarAngle = Math.PI / 2 - 0.03; // 땅 밑으로 들어가지 않게
  const viewDir = new THREE.Vector3(-0.28, 0.17, 1).normalize(); // 머리 쪽 앞에서 낮게: 먼 언덕과 하늘이 화면 위쪽에 걸린다

  // 늦은 오후 하늘: 해가 머리 쪽(왼쪽) 앞에서 비춘다
  const sunDir = new THREE.Vector3(-0.7, 0.32, -0.62).normalize();
  scene.add(createSkyDome({ top: 0x4f86c8, horizon: 0xf8dcae, bottom: FOG, exponent: 0.5, sunDir: sunDir.toArray(), sunColor: 0xffe2b0, sunSize: 0.012, sunGlow: 0.8, haze: 0.4 }));
  scene.add(new THREE.HemisphereLight(0xfff0d8, 0x5a6a3a, 1.1));
  const sun = new THREE.DirectionalLight(0xffe0b0, 2.4);
  const lightDir = new THREE.Vector3(-0.55, 0.62, 0.56).normalize();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);

  /* ---- 공룡 줄: 작은 것부터. 공룡마다 코끝 앞에 [버스 · 어린이] 자리를 두고 같은 줄(z=0)에 세워 원근 차이 없이 견준다 ---- */
  const time = { value: 0 };
  let cursor = 0;
  const slots = DINOSAURS.map((d) => {
    const nose = cursor + 2 + BUS_LENGTH + BUS_GAP + d.length * 0.06;
    cursor = nose + d.length;
    return { ...d, nose };
  });
  const shift = -cursor / 2 - 6;
  const pickTargets = [];
  const dinos = slots.map((slot) => {
    slot.nose += shift;
    const built = buildDino(slot.id, time);
    built.group.position.x = slot.nose;
    scene.add(built.group);
    pickTargets.push(built.mesh);
    const shape = SHAPES[slot.id];
    const halfWidth = Math.max(...shape.spine.map((p) => p[3]), ...shape.legs.map((l) => l.points[0][2] + l.points[0][3]));
    // 큰 공룡은 버스 윤곽을 몸 옆(앞쪽)에 코끝부터 이어 그려 몇 대인지 센다. 작은 공룡은 옆에 선 버스만으로 충분하다
    const buses = slot.length > 3 ? busesFor(slot.length) : 0;
    const busFront = slot.nose - BUS_GAP;
    const right = slot.nose + Math.max(slot.length, buses * BUS_LENGTH, 3);
    // 작은 공룡은 버스 앞머리만 보이게 가까이, 큰 공룡은 버스 전체가 들어오게 잡는다
    const left = slot.length > 3 ? busFront - BUS_LENGTH - 0.5 : busFront - 2.2;
    const h = Math.max(slot.height, slot.length > 3 ? BUS_HEIGHT : CHILD_HEIGHT) * 1.08;
    return {
      ...built,
      slot,
      buses,
      busX: busFront - BUS_LENGTH / 2,
      ghostZ: halfWidth + BUS_WIDTH / 2 + 0.5,
      frame: { cx: (left + right) / 2, cy: h * 0.46, w: right - left, h },
      phase: slot.nose,
      blinkAt: 1 + Math.abs(Math.sin(slot.nose)) * 4,
    };
  });

  /* ---- 들판 ---- */
  const lineFrom = dinos[0].busX - BUS_LENGTH;
  const lineTo = slots.at(-1).nose + slots.at(-1).length + 6;
  scene.add(createTerrain(lineFrom, lineTo));
  const random = seededRandom(23);
  /** 공룡 줄과 그 앞(카메라 쪽)은 비워 둔다 */
  const open = (x, z, front) => !(x > lineFrom - 20 && x < lineTo + 20 && z > -9 && z < front);
  const spots = (count, rMin, rMax, front, scale, zMax = 400) => {
    const out = [];
    while (out.length < count) {
      const a = random() * Math.PI * 2;
      const d = rMin + random() * (rMax - rMin);
      const x = Math.cos(a) * d * 1.4;
      const z = Math.sin(a) * d;
      if (!open(x, z, front) || z > zMax) continue;
      out.push([x, z, scale[0] + random() * (scale[1] - scale[0]), random() * Math.PI * 2, 0.8 + random() * 0.4]);
    }
    return out;
  };
  scene.add(
    // 키 큰 나무는 멀리 숲으로 물려 공룡 뒤가 덜 복잡하고, 먼 언덕과 하늘이 보이게 한다
    scatter(coniferGeometry(), spots(90, 150, 330, 400, [0.6, 1.3], -60), 0xffffff),
    scatter(palmGeometry(1.2, 2.2, 0.5, 5), spots(80, 16, 220, 40, [0.7, 1.5]), 0xffffff),
    scatter(palmGeometry(4.2, 3.2, 0.9, 9), spots(45, 40, 240, 60, [0.7, 1.3], -30), 0xffffff),
    scatter(fernGeometry(), spots(480, 9, 200, 30, [0.6, 1.6]), 0xffffff)
  );

  // 먼 화산과 피어오르는 연기
  const volcanoProfile = [[70, 0], [52, 22], [34, 52], [18, 78], [14, 84], [10, 80]].map(([r, y]) => new THREE.Vector2(r, y));
  const volcano = new THREE.Mesh(new THREE.LatheGeometry(volcanoProfile, 40), new THREE.MeshStandardMaterial({ color: 0x6a5a5a, roughness: 1, flatShading: true }));
  volcano.position.set(-170, groundHeight(-170, -470) - 6, -470);
  scene.add(volcano);
  const soft = softTexture();
  const smoke = Array.from({ length: 12 }, (_, i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: 0x8a7a78, transparent: true, opacity: 0, depthWrite: false }));
    s.userData.age = i / 12;
    scene.add(s);
    return s;
  });

  /* ---- 버스 · 어린이 · 닭 ---- */
  const { bus, wheels } = createBus();
  scene.add(bus);
  pickTargets.push(...bus.children);
  const ghosts = [0, 1, 2].map(() => {
    const ghost = createGhostBus();
    scene.add(ghost.group);
    return ghost;
  });
  const kid = createChild();
  scene.add(kid.child);
  pickTargets.push(kid.hit);
  const hen = createChicken();
  // 닭은 콤프소그나투스 꼬리 뒤에서 모이를 쫀다
  hen.hen.position.set(slots[0].nose + slots[0].length + 0.6, 0, 0.2);
  hen.hen.rotation.y = 0.5;
  hen.hen.scale.setScalar(0.9);
  scene.add(hen.hen);
  pickTargets.push(hen.hit);

  /* ---- 정보판 · 이름표 ---- */
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place"></p>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>
    <p class="hud__sub"></p>
    <p class="hud__sub"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const rows = [...hud.querySelectorAll(".hud__sub")];
  const labels = {
    name: createLabel(overlay, "", "day"),
    bus: createLabel(overlay, "🚌 버스 12m", "low"),
    child: createLabel(overlay, "어린이 1.4m", "pole"),
    ghosts: ghosts.map((_, k) => createLabel(overlay, `${k + 1}대`, "pole")),
  };

  /* ---- 버스 운전: 줄에서 앞길로 빠져나가 → 길을 따라 달리고 → 고른 공룡 앞에 들어와 선다 ---- */
  let goal = -1;
  let busF = 0; // 버스가 있는 자리 (공룡 번호 사이 소수)
  let busZ = 0;
  let parked = false;
  let parkedFor = 0;
  let width = 1;
  let height = 1;
  const view = { cx: 0, cy: 0, w: 0, h: 0, busX: 0 };
  const blend = (fi) => {
    const i0 = Math.floor(fi);
    const i1 = Math.min(i0 + 1, dinos.length - 1);
    const k = fi - i0;
    const a = dinos[i0];
    const b = dinos[i1];
    view.cx = lerp(a.frame.cx, b.frame.cx, k);
    view.cy = lerp(a.frame.cy, b.frame.cy, k);
    view.w = lerp(a.frame.w, b.frame.w, k);
    view.h = lerp(a.frame.h, b.frame.h, k);
    view.busX = lerp(a.busX, b.busX, k);
  };
  const fit = Math.tan(THREE.MathUtils.degToRad(14));
  /** 카메라가 버스를 따라가며 지금 자리를 한 화면에 담는다 */
  function frame() {
    const aspect = width / height;
    const narrow = aspect < 0.95;
    const distance = Math.max((view.w * 0.56) / (fit * aspect), (view.h * 0.74) / fit) + 1;
    // 좁은 화면은 위쪽 정보판을 피해 공룡이 아래쪽에 오도록 중심을 올린다
    controls.target.set(view.cx, view.cy + (narrow ? view.h * 0.15 : 0), 0.8);
    camera.position.copy(controls.target).addScaledVector(viewDir, distance);
    controls.framedDistance = distance;
    controls.update();
    // 그림자 상자도 보는 자리를 따라간다
    const half = Math.max(view.w, view.h) * 0.62 + 3;
    Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 400 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.target.position.set(view.cx, 0, 2);
    sun.position.copy(sun.target.position).addScaledVector(lightDir, 160);
  }

  function showInfo(d) {
    // 좁은 화면 정보판(폭 168px)에도 한 줄씩 들어가게 짧게 나눈다
    hud.querySelector(".hud__place").textContent = `🕰️ ${formatAgo(d.mya)}`;
    hud.querySelector(".hud__value").textContent = d.name;
    rows[0].textContent = `📏 길이 약 ${d.length}m`;
    rows[1].textContent = `🚌 ${busText(d.length)}`;
    rows[2].textContent = `↕️ 높이 약 ${d.height}m`;
    rows[3].textContent = `⚖️ 무게 ${formatMass(d.mass)}`;
    labels.name.el.textContent = d.name;
  }

  const anchor = new THREE.Vector3();
  let lastBusX = 0;
  let ghostShow = 0;
  let yaw = 0;

  return {
    scene,
    camera,
    controls,
    pickTargets,

    resize(w, h) {
      width = w;
      height = h;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      blend(busF);
      frame();
    },

    update(dt, state) {
      const t = state.paused ? 0 : dt;
      time.value += t;

      // 막대로 공룡을 고르면 버스가 그 공룡 앞으로 간다 (멈춤 중에도 막대는 따른다)
      const want = Math.round(state.slider);
      if (want !== goal) {
        if (goal < 0) {
          busF = want; // 처음에는 바로 그 자리에 서 있다
          parked = true;
          blend(busF);
          frame();
        } else parked = false;
        goal = want;
        showInfo(slots[goal]);
      }
      const startZ = busZ;
      if (busF !== goal) {
        if (busZ < LANE) busZ = Math.min(LANE, busZ + PULL * dt); // 먼저 앞길로 빠져나간다
        else {
          const before = busF;
          busF += (goal - busF) * (1 - Math.exp(-dt * 2)) + Math.sign(goal - busF) * dt * 0.15;
          if (Math.abs(goal - busF) < 0.003 || Math.sign(goal - busF) !== Math.sign(goal - before)) busF = goal;
        }
      } else if (busZ > 0) busZ = Math.max(0, busZ - PULL * dt); // 공룡 앞으로 들어와 선다
      else if (!parked) {
        parked = true;
        parkedFor = 0;
        if (goal === slots.length - 1) complete("bus");
        if (slots[goal].height < CHILD_HEIGHT) complete("small");
      }
      blend(busF);
      if (!parked) frame();
      else controls.update();
      parkedFor += t;

      // 버스: 바퀴는 달린 거리만큼 구르고, 길로 나가고 들어올 때 살짝 방향을 튼다
      const dx = view.busX - lastBusX;
      lastBusX = view.busX;
      const dz = busZ - startZ;
      bus.position.set(view.busX, 0, busZ);
      for (const w of wheels) w.rotation.z -= (Math.abs(dz) > Math.abs(dx) ? Math.abs(dz) : dx) / 0.52;
      yaw += ((dz > 0 ? -0.22 : dz < 0 ? 0.22 : 0) - yaw) * Math.min(1, dt * 8);
      bus.rotation.y = yaw;

      // 버스 윤곽: 서면 공룡 몸 옆에 코끝부터 버스 길이만큼 이어 나타난다
      const here = dinos[goal];
      ghostShow += ((parked ? 1 : 0) - ghostShow) * Math.min(1, dt * 3);
      ghosts.forEach((g, k) => {
        const on = k < here.buses ? ghostShow : 0;
        g.group.visible = on > 0.01;
        g.group.position.set(here.slot.nose + (k + 0.5) * BUS_LENGTH, 0, here.ghostZ);
        g.fill.material.opacity = on * 0.16;
        g.edges.material.opacity = on * 0.9;
      });

      // 어린이: 버스를 타고 가서, 서면 내려 코끝 앞에 서서 손을 흔든다
      kid.child.visible = parked;
      const hop = parked ? Math.max(0, Math.sin(Math.min(parkedFor / 0.45, 1) * Math.PI)) * 0.35 : 0;
      kid.child.position.set(here.slot.nose - CHILD_GAP, hop, 0.3);
      kid.child.rotation.y = -1.4;
      const waving = parked && parkedFor < 3.5;
      kid.arms[1].rotation.x = waving ? -2.6 + Math.sin(parkedFor * 9) * 0.35 : 0;

      // 공룡: 숨 쉬고 가끔 눈을 깜빡인다 (꼬리 흔들림은 셰이더)
      for (const d of dinos) {
        const breath = Math.sin(time.value * 1.6 + d.phase);
        d.group.scale.set(1, 1 + 0.006 * breath, 1 + 0.012 * breath);
        if (time.value > d.blinkAt + 0.16) d.blinkAt = time.value + 2.5 + Math.abs(Math.sin(time.value * 7.3 + d.phase)) * 4;
        const shut = time.value > d.blinkAt ? 0.12 : 1;
        for (const e of d.eyes) e.scale.y = shut;
      }

      // 닭은 고개를 숙여 모이를 쫀다
      const peck = (time.value * 0.9) % 2.2;
      hen.neck.rotation.z = peck < 0.6 ? Math.sin((peck / 0.6) * Math.PI) * 0.9 : 0;

      // 화산 연기: 천천히 오르며 퍼지고 옅어진다
      for (const s of smoke) {
        s.userData.age = (s.userData.age + t * 0.03) % 1;
        const a = s.userData.age;
        s.position.set(volcano.position.x + a * 50, volcano.position.y + 86 + a * 70, volcano.position.z + a * 10);
        s.scale.setScalar(18 + a * 60);
        s.material.opacity = 0.55 * Math.sin(a * Math.PI);
      }

      /* ---- 이름표 ---- */
      const show = !isZoomedOut(controls, 1.8);
      const top = SHAPES[here.slot.id].top;
      // 이름표 아래 끝이 머리 위에 오게 반 높이만큼 더 올린다. 작은 공룡은 곁의 어린이 머리보다도 높게
      const y = Math.max(top[1] + here.slot.height * 0.05, CHILD_HEIGHT + 0.1);
      const above = -(labels.name.el.offsetHeight / 2 + 6);
      labels.name.place(anchor.set(here.slot.nose + top[0], y, 0), camera, width, height, show && parked, above);
      labels.bus.place(anchor.set(view.busX, BUS_HEIGHT + 0.6, busZ), camera, width, height, show);
      labels.ghosts.forEach((label, k) =>
        label.place(anchor.set(here.slot.nose + (k + 1) * BUS_LENGTH - 0.8, BUS_HEIGHT + 0.25, here.ghostZ), camera, width, height, show && ghostShow > 0.5 && k < here.buses)
      );
      // 어린이 이름표는 발밑 풀밭에 단다. 위에 달면 큰 공룡의 머리·목을 가린다
      const below = labels.child.el.offsetHeight / 2 + 4;
      labels.child.place(anchor.set(here.slot.nose - CHILD_GAP, 0, 0.3), camera, width, height, show && parked, below);
      liftAbove(labels.name, labels.child);
    },
  };
}
