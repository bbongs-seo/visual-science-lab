import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { createPuffs, createSkyDome, fbm, paintTexture, seededRandom, tileNoise, useStudioLight } from "../../../shared/three/look.js";
import { BOTTOM_M, EVEREST_M, colorLeft, depthAt, lightLeft, pressureAtm, sliderAt, SLIDER_MAX, thumbKg, waterTemp, weightLike, zoneAt } from "../../../shared/ocean.js";

/* 잠수정은 늘 원점에 있고, 바다(world)가 위로 밀려 올라가며 깊이가 바뀐다.
   깊이는 막대와 같은 세제곱 눈금으로 세로에 늘어놓아 얕은 곳 생물들이 한데 몰리지 않게 한다 */
const K = 0.06; // 막대 한 칸 = 화면 0.06칸 (바다 전체 높이 60칸)
const yOf = (depth) => -sliderAt(depth) * K;
const SURFACE_Y = 1.15; // 0m 일 때 잠수정 지붕이 수면에 닿는다
const FLOOR_Y = -SLIDER_MAX * K - 0.86; // 바닥에 내려앉으면 받침대가 모래에 닿는다
const GLIDE = 2.6; // 막대를 옮기면 잠수정이 따라가는 빠르기
const RED_GONE = 0.01; // 빨간빛이 파란빛의 1% 아래(약 14m)로 줄어야 색깔 판의 빨강이 까맣게 보인다

/* 색깔 판 다섯 색: 이 색들을 '햇빛만으로' 비추면 깊이에 따라 어떻게 보이는지 */
const SWATCHES = [
  { key: "red", hex: 0xff2a2a, letter: "빨" },
  { key: "orange", hex: 0xff8c1a, letter: "주" },
  { key: "yellow", hex: 0xffe02a, letter: "노" },
  { key: "green", hex: 0x2ed84e, letter: "초" },
  { key: "blue", hex: 0x2f7cff, letter: "파" },
];

/** 햇빛 밝기(0~1): 남은 빛의 양을 눈이 느끼는 대로(로그) 줄여 약 1,000m 에서 0 이 된다 */
const daylight = (depth) => THREE.MathUtils.clamp(1 + Math.log10(lightLeft("blue", depth)) / 9.5, 0, 1) ** 3;

/* 깊이별 물빛 [깊이, 위, 수평, 아래] */
const WATER = [
  [0, 0xa8ecff, 0x34acd6, 0x0d5e8e],
  [15, 0x6ad6ea, 0x1b8cb8, 0x0a4c7c],
  [60, 0x2f9fd4, 0x0f639e, 0x073c6c],
  [200, 0x114e8e, 0x083266, 0x041d46],
  [600, 0x06224c, 0x041836, 0x020c22],
  [1000, 0x061a40, 0x030d26, 0x010612],
  [BOTTOM_M, 0x04122e, 0x020a1c, 0x01040c],
].map(([d, ...c]) => [d, ...c.map((hex) => new THREE.Color(hex))]);

function waterColors(depth, top, horizon, bottom) {
  let i = 1;
  while (i < WATER.length - 1 && depth > WATER[i][0]) i += 1;
  const [d0, t0, h0, b0] = WATER[i - 1];
  const [d1, t1, h1, b1] = WATER[i];
  const f = THREE.MathUtils.clamp((depth - d0) / (d1 - d0), 0, 1);
  top.lerpColors(t0, t1, f);
  horizon.lerpColors(h0, h1, f);
  bottom.lerpColors(b0, b1, f);
}

const BODIES = {
  sub: {
    id: "sub",
    title: "🟡 심해 잠수정",
    text: "두꺼운 금속 공 모양 방에 사람이 타서 엄청난 수압을 견뎌요. 1960년 트리에스테호가 사람을 태우고 처음으로 마리아나 해구 가장 깊은 곳(챌린저 해연)에 내려갔어요. 앞쪽 불빛으로 깜깜한 바다를 비춰요.",
  },
  card: {
    id: "card",
    title: "🎨 색깔 판",
    text: "빨강·주황·노랑·초록·파랑을 칠한 판이에요. 햇빛만 비출 때 깊이에 따라 어떤 색이 먼저 까맣게 변하는지 보여 줘요. 빨간색이 가장 먼저, 파란색이 가장 늦게 사라져요.",
  },
  dolphin: {
    id: "dolphin",
    title: "🐬 큰돌고래",
    text: "물고기가 아니라 공기로 숨 쉬는 포유류라서 물 위로 자주 올라와요. 주로 수면 가까이에서 지내지만 수백 m, 드물게 1,000m 까지 내려가기도 해요. 소리를 내고 메아리를 들어 먹이를 찾아요.",
  },
  turtle: {
    id: "turtle",
    title: "🐢 푸른바다거북",
    text: "햇빛이 잘 드는 얕은 바다에서 바다풀을 뜯어 먹어요. 앞지느러미를 날개처럼 저어 헤엄쳐요. 바다거북 가운데 장수거북은 1,000m 넘게 잠수한 기록도 있어요.",
  },
  squid: {
    id: "squid",
    title: "🦑 대왕오징어",
    text: "가장 긴 다리 두 개(촉완)까지 합하면 몸길이가 10m 를 넘기도 해요. 눈 지름이 약 27cm 로 동물 가운데 가장 큰 편이라 어두운 곳에서도 잘 봐요. 살아 있는 모습은 2004년에야 약 900m 깊이에서 처음 사진에 찍혔어요.",
  },
  whale: {
    id: "whale",
    title: "🐋 향유고래",
    text: "숨을 한 번 쉬고 1시간쯤 잠수해서 보통 수백~1,000m, 깊을 때는 2,000m 넘게 내려가 오징어를 잡아먹어요. 대왕오징어도 잡아먹어요. 깜깜한 곳에서는 '딸깍' 소리를 내고 메아리로 먹이를 찾아요.",
  },
  jelly: {
    id: "jelly",
    title: "🪼 왕관해파리(아톨라해파리)",
    text: "누가 건드리면 몸 둘레를 따라 파란 빛이 빙글빙글 돌아요. 더 큰 동물을 불러 자기를 공격하는 동물을 쫓아내려는 '도난 경보기'라는 생각도 있어요. 몸은 빨간색이지만 빨간빛이 없는 깊은 바다에서는 까맣게 보여요.",
  },
  angler: {
    id: "angler",
    title: "🎣 초롱아귀",
    text: "머리에 달린 낚싯대 끝 '초롱'이 빛나요. 초롱 속에 사는 세균이 빛을 내요. 깜깜한 바다에서 빛을 보고 다가온 작은 물고기를 큰 입으로 한입에 꿀꺽! 보통 약 1,000~4,000m 에 살아요.",
  },
  beaked: {
    id: "beaked",
    title: "🐳 민부리고래",
    text: "가장 깊이 잠수하는 포유류예요. 약 3,000m 까지 내려가고, 숨을 참고 3시간 넘게 잠수한 기록도 있어요. 사람이 공기통 없이 숨만 참고 내려간 기록은 약 100m 남짓이에요.",
  },
  dumbo: {
    id: "dumbo",
    title: "🐙 덤보문어",
    text: "머리 위 귀처럼 생긴 지느러미를 펄럭이며 둥실둥실 헤엄쳐요. 문어 가운데 가장 깊은 곳에 살아서, 약 7,000m 깊이에서 발견된 적도 있어요.",
  },
  snailfish: {
    id: "snailfish",
    title: "🐟 꼼치",
    text: "2022년 일본 앞바다 해구 약 8,300m 에서 촬영되어, 지금까지 찍힌 물고기 가운데 가장 깊은 곳이에요. 비늘이 없고 몸이 말랑해서 큰 수압을 잘 견뎌요. 과학자들은 약 8,400m 보다 깊은 곳에서는 물고기가 살기 어렵다고 생각해요.",
  },
  amphipod: {
    id: "amphipod",
    title: "🦐 단각류(옆새우 무리)",
    text: "새우를 닮은 손가락 마디만 한 동물이에요. 마리아나 해구 가장 깊은 바닥(약 10,900m)에도 많이 살아요. 위에서 가라앉아 온 먹이를 먹는데, 나무 조각까지 소화할 수 있는 종류도 있어요.",
  },
};

/* 깊이 줄자의 눈금 */
const MARKS = [
  [10, "10m · 빨간빛이 사라져요"],
  [200, "200m · 햇빛이 거의 끝나요"],
  [1000, "1,000m · 완전히 캄캄해요"],
  [3700, "약 3,700m · 바다의 평균 깊이"],
  [6000, "6,000m · 해구가 시작돼요"],
  [EVEREST_M, "8,849m · 에베레스트산 높이"],
  [BOTTOM_M, "약 10,900m · 챌린저 해연 바닥"],
];

const fmt = (n) => Math.round(n).toLocaleString("ko-KR");

/* ---------------- 절차적 질감 ---------------- */

const glowTexture = () =>
  paintTexture("abyss-glow", {
    size: 128,
    paint(ctx, size) {
      const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.25, "rgba(255,255,255,0.5)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    },
  });

/** 물결 무늬: 아래에서 올려다본 수면이 빛 그물처럼 일렁인다 */
const rippleTexture = () => {
  const noise = tileNoise(301, 16);
  return paintTexture("abyss-ripple", {
    size: 256,
    pixel(u, v) {
      const n = fbm(noise, u * 16, v * 16, 3);
      const line = Math.max(0, 1 - Math.abs(Math.sin(n * 18)) * 2.2) ** 1.5;
      const k = 170 + 85 * line;
      return [k * 0.92, k, k];
    },
  });
};

/** 위에서 비스듬히 내려오는 빛줄기: 위가 밝고 아래로 사라지며 양옆이 부드럽다 */
const rayTexture = () =>
  paintTexture("abyss-ray", {
    size: 128,
    paint(ctx, size) {
      const image = ctx.createImageData(size, size);
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          const side = Math.sin((x / (size - 1)) * Math.PI) ** 2;
          const fall = (1 - y / size) ** 1.6;
          const i = (y * size + x) * 4;
          image.data[i] = image.data[i + 1] = image.data[i + 2] = 255;
          image.data[i + 3] = 255 * side * fall;
        }
      }
      ctx.putImageData(image, 0, 0);
    },
  });

/** 전등 빛기둥: 전등 쪽이 밝고 멀어질수록 사라진다 */
const beamTexture = () =>
  paintTexture("abyss-beam", {
    size: 64,
    paint(ctx, size) {
      const g = ctx.createLinearGradient(0, 0, 0, size);
      g.addColorStop(0, "rgba(255,255,255,0.9)");
      g.addColorStop(0.35, "rgba(255,255,255,0.3)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    },
  });

/** 바닥 진흙: 고운 회갈색 펄에 작은 구멍과 알갱이 */
const oozeTexture = () => {
  const noise = tileNoise(311, 32);
  const random = seededRandom(313);
  return paintTexture("abyss-ooze", {
    size: 256,
    repeat: 10,
    pixel(u, v) {
      const n = fbm(noise, u * 32, v * 32, 5);
      const speck = random() > 0.985 ? -40 : random() > 0.97 ? 24 : 0;
      const k = 150 + n * 70 + speck;
      return [k * 0.98, k * 0.94, k * 0.86];
    },
  });
};

/** 해구 벽 바위: 짙은 현무암에 금이 간 무늬 */
const rockTexture = () => {
  const noise = tileNoise(317, 32);
  return paintTexture("abyss-rock", {
    size: 256,
    repeat: 4,
    pixel(u, v) {
      const n = fbm(noise, u * 32, v * 32, 5);
      const crack = Math.abs(fbm(noise, u * 16 + 7, v * 16 + 3, 3) - 0.5) < 0.02 ? 0.55 : 1;
      const k = (60 + n * 80) * crack;
      return [k * 0.92, k * 0.96, k * 1.08];
    },
  });
};

/** 거북 등딱지: 큰 비늘판마다 가운데가 밝은 무늬 */
const shellTexture = () =>
  paintTexture("abyss-shell", {
    size: 256,
    paint(ctx, size) {
      ctx.fillStyle = "#4a3a1e";
      ctx.fillRect(0, 0, size, size);
      const cells = [];
      for (let row = 0; row < 4; row += 1) for (let col = 0; col < 6; col += 1) cells.push([(col + (row % 2) * 0.5) * (size / 5.5), (row + 0.5) * (size / 4)]);
      for (const [x, y] of cells) {
        const g = ctx.createRadialGradient(x, y, 2, x, y, size / 9);
        g.addColorStop(0, "#c49a4e");
        g.addColorStop(0.6, "#8a6430");
        g.addColorStop(1, "#5a4020");
        ctx.fillStyle = g;
        ctx.beginPath();
        for (let k = 0; k < 6; k += 1) {
          const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
          ctx.lineTo(x + Math.cos(a) * size * 0.092, y + Math.sin(a) * size * 0.115);
        }
        ctx.closePath();
        ctx.fill();
      }
    },
  });

/* ---------------- 생물 만들기 도구 ---------------- */

/** 옆모습 [반지름, 길이] 을 돌려 만든 몸통. 꼬리가 x=0, 머리가 +x 쪽이다 */
function bodyAlongX(profile, segments = 32) {
  const geometry = new THREE.LatheGeometry(
    profile.map(([r, x]) => new THREE.Vector2(r, x)),
    segments
  );
  geometry.rotateZ(-Math.PI / 2);
  return geometry;
}

/** 등은 짙고 배는 밝게(바다 동물의 보호색). getColor(x, ny) 를 주면 그 색을 꼭짓점마다 칠한다 */
function paintVertices(geometry, getColor) {
  const p = geometry.attributes.position;
  const n = geometry.attributes.normal;
  const colors = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i += 1) {
    getColor(c, p.getX(i), n.getY(i));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geometry;
}

const countershade = (back, belly, soft = 0.35) => {
  const a = new THREE.Color(back);
  const b = new THREE.Color(belly);
  return (c, x, ny) => c.lerpColors(b, a, THREE.MathUtils.smoothstep(ny, -soft, soft));
};

/** 동물 피부: 살짝 윤기가 도는 매끈한 재질 */
const skin = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.42, ...extra });

const ellipsoid = (rx, ry, rz, material, segments = 20) => {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, segments, Math.round(segments * 0.7)), material);
  mesh.scale.set(rx, ry, rz);
  return mesh;
};

const EYE_WHITE = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 });
const EYE_DARK = new THREE.MeshStandardMaterial({ color: 0x101018, roughness: 0.15 });
const EYE_SHINE = new THREE.MeshBasicMaterial({ color: 0xffffff });

/** 동그란 눈: 흰자, 큰 눈동자, 반짝이는 점. out 은 눈이 바라보는 바깥 방향 */
function addEye(parent, position, radius, out, { white = true } = {}) {
  const eye = new THREE.Group();
  eye.position.copy(position);
  const dir = out.clone().normalize();
  if (white) eye.add(new THREE.Mesh(new THREE.SphereGeometry(radius, 16, 12), EYE_WHITE));
  const pupil = new THREE.Mesh(new THREE.SphereGeometry(radius * (white ? 0.68 : 1), 16, 12), EYE_DARK);
  pupil.position.copy(dir).multiplyScalar(white ? radius * 0.45 : 0);
  const shine = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.24, 10, 8), EYE_SHINE);
  shine.position.copy(dir).multiplyScalar(radius * (white ? 1.05 : 0.95)).add(new THREE.Vector3(radius * 0.25, radius * 0.3, 0));
  eye.add(pupil, shine);
  parent.add(eye);
  return eye;
}

/** 얇은 지느러미 판(납작한 타원) */
const fin = (rx, ry, material) => ellipsoid(rx, ry, 0.03, material, 16);

/** 고래·돌고래 꼬리지느러미: 가로로 누운 두 날개 */
function flukes(span, material) {
  const group = new THREE.Group();
  for (const side of [-1, 1]) {
    const blade = ellipsoid(span * 0.32, span * 0.04, span * 0.5, material, 16);
    blade.position.set(-span * 0.18, 0, side * span * 0.42);
    blade.rotation.y = side * 0.55;
    group.add(blade);
  }
  return group;
}

/** 누르는 자리 (보이지 않는 타원). 작은 생물도 손가락으로 누르기 쉽게 넉넉히 잡는다 */
function touch(group, body, rx, ry = rx, rz = rx, center = new THREE.Vector3()) {
  const hit = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial());
  hit.visible = false;
  hit.scale.set(rx, ry, rz);
  hit.position.copy(center);
  hit.userData.body = body;
  group.add(hit);
  return hit;
}

/* ---------------- 생물들 (각각 { group, touch, animate(time) }) ---------------- */

function createDolphin() {
  const group = new THREE.Group();
  const material = skin(0xffffff, { vertexColors: true });
  const shade = countershade(0x5f7f9c, 0xe9f1f6);
  // 앞몸과 꼬리를 나눠 꼬리가 위아래로 저어진다
  const front = new THREE.Mesh(paintVertices(bodyAlongX([[0.24, 0.8], [0.32, 1.1], [0.35, 1.45], [0.31, 1.78], [0.21, 2.0], [0.1, 2.1], [0.07, 2.2], [0.06, 2.38], [0, 2.43]]), shade), material);
  front.scale.z = 0.9;
  const tail = new THREE.Group();
  tail.position.x = 0.8;
  const tailBody = new THREE.Mesh(paintVertices(bodyAlongX([[0, -0.85], [0.06, -0.78], [0.12, -0.5], [0.2, -0.2], [0.24, 0]]), shade), material);
  tailBody.scale.z = 0.85;
  const fluke = flukes(0.62, skin(0x5a7a96));
  fluke.position.x = -0.78;
  tail.add(tailBody, fluke);
  const dorsal = new THREE.Mesh(
    new THREE.ExtrudeGeometry(new THREE.Shape().moveTo(0, 0).quadraticCurveTo(0.08, 0.3, -0.24, 0.42).quadraticCurveTo(-0.16, 0.2, -0.3, 0).closePath(), { depth: 0.04, bevelEnabled: false }).translate(0, 0, -0.02),
    skin(0x56769a)
  );
  dorsal.position.set(1.45, 0.28, 0);
  const flippers = [-1, 1].map((side) => {
    const flipper = ellipsoid(0.2, 0.03, 0.09, skin(0x6a88a4));
    flipper.position.set(1.62, -0.17, side * 0.26);
    flipper.rotation.set(side * -0.5, side * 0.4, -0.3);
    return flipper;
  });
  group.add(front, tail, dorsal, ...flippers);
  for (const side of [-1, 1]) addEye(group, new THREE.Vector3(1.98, 0.06, side * 0.17), 0.045, new THREE.Vector3(0.4, 0.1, side));
  const hit = touch(group, BODIES.dolphin, 1.3, 0.5, 0.5, new THREE.Vector3(1.1, 0, 0));
  group.scale.setScalar(0.95);
  return {
    group,
    touch: hit,
    animate(time) {
      tail.rotation.z = Math.sin(time * 6) * 0.28;
      front.rotation.z = -Math.sin(time * 6) * 0.04;
    },
  };
}

function createTurtle() {
  const group = new THREE.Group();
  const shell = ellipsoid(0.78, 0.3, 0.62, new THREE.MeshStandardMaterial({ map: shellTexture(), roughness: 0.45 }), 28);
  shell.position.y = 0.06;
  const belly = ellipsoid(0.74, 0.12, 0.58, skin(0xe6d6a0));
  belly.position.y = -0.04;
  const flesh = skin(0x8aa06a);
  const head = ellipsoid(0.22, 0.17, 0.18, flesh);
  head.position.set(0.92, 0.06, 0);
  const neck = ellipsoid(0.2, 0.12, 0.13, flesh);
  neck.position.set(0.72, 0.02, 0);
  for (const side of [-1, 1]) addEye(group, new THREE.Vector3(1.0, 0.12, side * 0.12), 0.045, new THREE.Vector3(0.6, 0.2, side));
  const flappers = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(0.42, -0.02, side * 0.5);
    const blade = ellipsoid(0.24, 0.035, 0.55, flesh);
    blade.position.set(-0.12, 0, side * 0.45);
    blade.rotation.y = side * 0.5;
    pivot.add(blade);
    flappers.push([pivot, side]);
    const back = ellipsoid(0.18, 0.03, 0.14, flesh);
    back.position.set(-0.68, -0.04, side * 0.42);
    back.rotation.y = side * -0.6;
    group.add(pivot, back);
  }
  group.add(shell, belly, head, neck);
  const hit = touch(group, BODIES.turtle, 1.15, 0.5, 1.0, new THREE.Vector3(0.1, 0, 0));
  return {
    group,
    touch: hit,
    animate(time) {
      for (const [pivot, side] of flappers) pivot.rotation.x = side * Math.sin(time * 2.2) * 0.45;
      head.position.y = 0.06 + Math.sin(time * 1.1) * 0.02;
    },
  };
}

function createSquid() {
  const group = new THREE.Group();
  const shade = countershade(0xc4463a, 0xf0a084, 0.6);
  const material = skin(0xffffff, { vertexColors: true });
  const mantle = new THREE.Mesh(paintVertices(bodyAlongX([[0, 0], [0.16, 0.25], [0.36, 0.9], [0.42, 1.6], [0.37, 2.3], [0.31, 2.55], [0.34, 2.62], [0.36, 2.85], [0.3, 3.05], [0.2, 3.15], [0, 3.18]]), shade), material);
  const finMaterial = skin(0xd0604a);
  for (const side of [-1, 1]) {
    const f = ellipsoid(0.34, 0.03, 0.3, finMaterial);
    f.position.set(0.25, 0, side * 0.22);
    f.rotation.y = side * 0.45;
    group.add(f);
  }
  group.add(mantle);
  for (const side of [-1, 1]) addEye(group, new THREE.Vector3(2.85, 0.05, side * 0.27), 0.12, new THREE.Vector3(0.2, 0.05, side));
  // 팔 8개와 긴 촉완 2개: 머리 앞에서 뻗어 나가 하늘하늘 흔들린다
  const arms = [];
  const armMaterial = skin(0xd8664c);
  for (let k = 0; k < 10; k += 1) {
    const long = k >= 8;
    const a = (k / 8) * Math.PI * 2 + (long ? 0.4 : 0);
    const spread = long ? 0.06 : 0.16;
    const length = long ? 3.4 : 1.5;
    const points = [];
    for (let j = 0; j <= 6; j += 1) {
      const t = j / 6;
      points.push(new THREE.Vector3(t * length, Math.cos(a) * (0.12 + t * spread * 4) + Math.sin(t * 5 + k) * 0.08, Math.sin(a) * (0.12 + t * spread * 4)));
    }
    const pivot = new THREE.Group();
    pivot.position.x = 3.1;
    const arm = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 24, long ? 0.035 : 0.055, 6), armMaterial);
    pivot.add(arm);
    if (long) {
      const club = ellipsoid(0.22, 0.06, 0.08, armMaterial);
      club.position.copy(points[6]);
      pivot.add(club);
    }
    arms.push(pivot);
    group.add(pivot);
  }
  const hit = touch(group, BODIES.squid, 2.6, 0.7, 0.7, new THREE.Vector3(2.6, 0, 0));
  return {
    group,
    touch: hit,
    animate(time) {
      arms.forEach((arm, k) => {
        arm.rotation.z = Math.sin(time * 1.4 + k) * 0.12;
        arm.rotation.y = Math.cos(time * 1.1 + k * 1.7) * 0.1;
      });
      mantle.scale.set(1, 1 + Math.sin(time * 2) * 0.04, 1 + Math.sin(time * 2) * 0.04);
    },
  };
}

function createSpermWhale() {
  const group = new THREE.Group();
  const material = skin(0xffffff, { vertexColors: true, roughness: 0.6 });
  const body = new THREE.Mesh(
    paintVertices(bodyAlongX([[0, 0], [0.12, 0.3], [0.36, 1.2], [0.72, 2.6], [0.98, 3.8], [1.08, 4.8], [1.1, 5.8], [1.08, 6.6], [0.98, 6.95], [0.6, 7.08], [0, 7.12]], 40), countershade(0x4a5662, 0x8a949c, 0.5)),
    material
  );
  body.scale.set(1, 1.08, 0.86);
  const jaw = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 2.2, 6, 12).rotateZ(Math.PI / 2), skin(0xe0ddd6));
  jaw.position.set(5.6, -0.9, 0);
  jaw.rotation.z = 0.05;
  const tail = new THREE.Group();
  tail.add(flukes(1.7, skin(0x46525e)));
  tail.position.x = 0.15;
  for (const side of [-1, 1]) {
    const flipper = ellipsoid(0.42, 0.05, 0.18, skin(0x4e5a66));
    flipper.position.set(4.7, -0.55, side * 0.85);
    flipper.rotation.set(side * -0.4, side * 0.5, -0.3);
    group.add(flipper);
    addEye(group, new THREE.Vector3(5.2, -0.35, side * 0.86), 0.07, new THREE.Vector3(0.3, 0, side));
  }
  group.add(body, jaw, tail);
  const hit = touch(group, BODIES.whale, 3.7, 1.2, 1.1, new THREE.Vector3(3.6, 0, 0));
  return {
    group,
    touch: hit,
    animate(time) {
      tail.rotation.z = Math.sin(time * 1.3) * 0.18;
    },
  };
}

function createJelly(glow) {
  const group = new THREE.Group();
  const bellMaterial = new THREE.MeshPhysicalMaterial({ color: 0xc0283e, emissive: 0x3a0612, roughness: 0.25, clearcoat: 1, transparent: true, opacity: 0.86, side: THREE.DoubleSide });
  const bell = new THREE.Mesh(
    new THREE.LatheGeometry([[0, 0.46], [0.22, 0.44], [0.42, 0.36], [0.56, 0.22], [0.64, 0.08], [0.66, 0], [0.6, -0.02]].map(([r, y]) => new THREE.Vector2(r, y)), 40),
    bellMaterial
  );
  const core = ellipsoid(0.32, 0.2, 0.32, new THREE.MeshStandardMaterial({ color: 0x6a0a1e, roughness: 0.6 }));
  core.position.y = 0.16;
  group.add(bell, core);
  // 가장자리를 따라 빙글빙글 도는 파란 빛 (경보 빛)
  const beads = [];
  for (let k = 0; k < 16; k += 1) {
    const a = (k / 16) * Math.PI * 2;
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshBasicMaterial({ color: 0x66f2ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    bead.position.set(Math.cos(a) * 0.62, 0.03, Math.sin(a) * 0.62);
    beads.push(bead);
    group.add(bead);
  }
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0x3ad8ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.scale.setScalar(2.6);
  group.add(halo);
  const tentacleMaterial = new THREE.MeshStandardMaterial({ color: 0xd8506a, roughness: 0.5, transparent: true, opacity: 0.8 });
  const tentacles = new THREE.Group();
  for (let k = 0; k < 20; k += 1) {
    const a = (k / 20) * Math.PI * 2;
    const long = k === 0;
    const length = long ? 2.6 : 0.55 + (k % 3) * 0.15;
    const points = [0, 0.5, 1].map((t) => new THREE.Vector3(Math.cos(a) * (0.6 + t * 0.12), -t * length, Math.sin(a) * (0.6 + t * 0.12) + (long ? t * 0.4 : 0)));
    tentacles.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 10, long ? 0.022 : 0.014, 5), tentacleMaterial));
  }
  group.add(tentacles);
  const hit = touch(group, BODIES.jelly, 0.9, 0.7, 0.9);
  return {
    group,
    touch: hit,
    animate(time) {
      const pulse = Math.sin(time * 2.4);
      bell.scale.set(1 + pulse * 0.07, 1 - pulse * 0.08, 1 + pulse * 0.07);
      tentacles.scale.y = 1 + pulse * 0.05;
      const head = (time * 9) % 16;
      beads.forEach((bead, k) => {
        const behind = (head - k + 16) % 16;
        bead.material.opacity = 0.15 + 0.85 * Math.max(0, 1 - behind / 5);
      });
      halo.material.opacity = 0.35 + 0.15 * Math.sin(time * 3);
    },
  };
}

function createAngler(glow) {
  const group = new THREE.Group();
  const bodyMaterial = skin(0x4a3442, { roughness: 0.62 });
  const body = ellipsoid(0.78, 0.68, 0.6, bodyMaterial, 32);
  // 활짝 벌린 입 (안쪽은 짙은 자주색), 작고 하얀 이빨이 위아래로 몇 개
  const mouth = ellipsoid(0.2, 0.3, 0.42, new THREE.MeshStandardMaterial({ color: 0x2a0816, roughness: 0.7 }));
  mouth.position.set(0.66, -0.14, 0);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.045, 8, 32).scale(0.72, 1, 1.3).rotateY(Math.PI / 2), bodyMaterial);
  lip.position.set(0.7, -0.14, 0);
  const toothMaterial = new THREE.MeshStandardMaterial({ color: 0xfff8ec, roughness: 0.3 });
  for (let k = 0; k < 9; k += 1) {
    const a = (k / 8 - 0.5) * 2.2;
    const upper = k % 2 === 0;
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.1, 6), toothMaterial);
    tooth.position.set(0.74, -0.14 + (upper ? 0.27 : -0.27) * Math.cos(a * 0.5), Math.sin(a) * 0.36);
    tooth.rotation.x = upper ? Math.PI : 0;
    group.add(tooth);
  }
  for (const side of [-1, 1]) {
    addEye(group, new THREE.Vector3(0.42, 0.34, side * 0.38), 0.1, new THREE.Vector3(0.5, 0.2, side));
    const pectoral = fin(0.2, 0.16, skin(0x6a5060));
    pectoral.position.set(-0.05, -0.1, side * 0.58);
    pectoral.rotation.y = side * 0.7;
    group.add(pectoral);
  }
  const tail = new THREE.Group();
  tail.position.x = -0.68;
  const tailFin = fin(0.32, 0.3, skin(0x6a5060));
  tailFin.position.x = -0.22;
  tail.add(tailFin);
  // 낚싯대와 빛나는 초롱
  const rod = new THREE.Group();
  rod.position.set(0.35, 0.6, 0);
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.25, 0.55, 0), new THREE.Vector3(0.8, 0.62, 0), new THREE.Vector3(1.05, 0.3, 0)]);
  rod.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.022, 6), bodyMaterial));
  const lure = new THREE.Group();
  lure.position.set(1.05, 0.22, 0);
  lure.add(
    new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), new THREE.MeshBasicMaterial({ color: 0xd8ffff })),
    new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0x5ff6ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))
  );
  const lureGlow = lure.children[1];
  // 빛은 그룹 밖(장면)에 둔다. 그룹을 숨길 때 빛 개수가 바뀌면 모든 재질의 셰이더를 다시 만들어 화면이 멈칫한다
  const lureLight = new THREE.PointLight(0x7ff6ff, 0, 5, 1.4);
  rod.add(lure);
  group.add(body, mouth, lip, tail, rod);
  const hit = touch(group, BODIES.angler, 1.4, 1.2, 1.0, new THREE.Vector3(0.4, 0.3, 0));
  return {
    group,
    touch: hit,
    light: lureLight,
    animate(time) {
      const beat = 0.75 + 0.25 * Math.sin(time * 2.6);
      lure.getWorldPosition(lureLight.position);
      lureGlow.scale.setScalar(1.1 + beat * 0.7);
      lureGlow.material.opacity = beat;
      lureLight.intensity = 2.5 + beat * 3;
      rod.rotation.z = Math.sin(time * 1.3) * 0.06;
      tail.rotation.y = Math.sin(time * 3) * 0.3;
    },
  };
}

function createBeakedWhale() {
  const group = new THREE.Group();
  const back = new THREE.Color(0x6a6058);
  const pale = new THREE.Color(0xe4dcd0);
  const belly = new THREE.Color(0x9a9088);
  const material = skin(0xffffff, { vertexColors: true, roughness: 0.55 });
  // 머리 쪽으로 갈수록 하얘진다 (나이 든 민부리고래는 머리가 하얗다)
  const body = new THREE.Mesh(
    paintVertices(bodyAlongX([[0, 0], [0.1, 0.25], [0.3, 0.9], [0.55, 2.0], [0.6, 2.9], [0.52, 3.6], [0.36, 4.05], [0.2, 4.3], [0.12, 4.42], [0.1, 4.6], [0, 4.66]], 36), (c, x, ny) => {
      c.lerpColors(belly, back, THREE.MathUtils.smoothstep(ny, -0.4, 0.4)).lerp(pale, THREE.MathUtils.smoothstep(x, 3.2, 4.1));
    }),
    material
  );
  body.scale.z = 0.92;
  const dorsal = fin(0.2, 0.16, skin(0x5e544c));
  dorsal.position.set(1.4, 0.48, 0);
  dorsal.rotation.z = -0.4;
  const tail = flukes(1.0, skin(0x5e544c));
  tail.position.x = 0.1;
  group.add(body, dorsal, tail);
  for (const side of [-1, 1]) {
    addEye(group, new THREE.Vector3(3.85, 0.02, side * 0.35), 0.05, new THREE.Vector3(0.3, 0.1, side));
    const flipper = ellipsoid(0.22, 0.03, 0.09, skin(0x6a6058));
    flipper.position.set(3.2, -0.32, side * 0.5);
    flipper.rotation.set(side * -0.4, side * 0.4, -0.3);
    group.add(flipper);
  }
  const hit = touch(group, BODIES.beaked, 2.5, 0.8, 0.8, new THREE.Vector3(2.3, 0, 0));
  return {
    group,
    touch: hit,
    animate(time) {
      tail.rotation.z = Math.sin(time * 1.8) * 0.2;
    },
  };
}

function createDumbo() {
  const group = new THREE.Group();
  const flesh = skin(0xf3a9bc, { roughness: 0.5, transparent: true, opacity: 0.95 });
  const mantle = ellipsoid(0.5, 0.56, 0.5, flesh, 28);
  mantle.position.y = 0.22;
  const web = new THREE.Mesh(new THREE.ConeGeometry(0.78, 0.62, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0xf0a0b4, roughness: 0.5, side: THREE.DoubleSide, transparent: true, opacity: 0.92 }));
  web.position.y = -0.22;
  group.add(mantle, web);
  const ears = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(0, 0.48, side * 0.4);
    const ear = ellipsoid(0.2, 0.04, 0.3, skin(0xf6b4c6));
    ear.position.z = side * 0.24;
    pivot.add(ear);
    group.add(pivot);
    return [pivot, side];
  });
  // 우산처럼 펼친 막 가장자리로 팔 끝이 살짝 말려 나온다
  const armMaterial = skin(0xe892a8);
  for (let k = 0; k < 8; k += 1) {
    const a = (k / 8) * Math.PI * 2;
    const points = [0, 0.5, 1].map((t) => new THREE.Vector3(Math.cos(a) * (0.72 + t * 0.12), -0.5 - t * 0.12 + t * t * 0.14, Math.sin(a) * (0.72 + t * 0.12)));
    group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 8, 0.035, 6), armMaterial));
  }
  for (const side of [-1, 1]) addEye(group, new THREE.Vector3(side * 0.2, 0.26, 0.42), 0.085, new THREE.Vector3(side * 0.4, 0.1, 1));
  const hit = touch(group, BODIES.dumbo, 0.95, 0.95, 0.95);
  return {
    group,
    touch: hit,
    animate(time) {
      for (const [pivot, side] of ears) pivot.rotation.x = side * Math.sin(time * 3) * 0.45;
      web.scale.set(1 + Math.sin(time * 1.5) * 0.06, 1, 1 + Math.sin(time * 1.5) * 0.06);
    },
  };
}

function createSnailfish() {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color: 0xf8d6dc, emissive: 0x3a1820, roughness: 0.3, transparent: true, opacity: 0.86 });
  const head = new THREE.Mesh(bodyAlongX([[0.2, 0.9], [0.27, 1.15], [0.29, 1.35], [0.24, 1.55], [0.12, 1.66], [0, 1.68]]), material);
  head.scale.z = 0.9;
  const tail = new THREE.Group();
  tail.position.x = 0.9;
  const tailBody = new THREE.Mesh(bodyAlongX([[0, -0.9], [0.04, -0.8], [0.1, -0.45], [0.2, 0]]), material);
  tailBody.scale.z = 0.8;
  const finMaterial = new THREE.MeshStandardMaterial({ color: 0xffe4ea, roughness: 0.3, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
  for (const side of [-1, 1]) {
    const ribbon = fin(0.46, 0.08, finMaterial);
    ribbon.position.set(-0.45, side * 0.15, 0);
    tail.add(ribbon);
  }
  const tailFin = fin(0.16, 0.12, finMaterial);
  tailFin.position.x = -0.92;
  tail.add(tailBody, tailFin);
  for (const side of [-1, 1]) {
    addEye(group, new THREE.Vector3(1.47, 0.08, side * 0.2), 0.04, new THREE.Vector3(0.4, 0.1, side), { white: false });
    const pectoral = fin(0.16, 0.14, finMaterial);
    pectoral.position.set(1.0, -0.08, side * 0.26);
    pectoral.rotation.y = side * 0.6;
    group.add(pectoral);
  }
  group.add(head, tail);
  const hit = touch(group, BODIES.snailfish, 1.0, 0.45, 0.45, new THREE.Vector3(0.9, 0, 0));
  return {
    group,
    touch: hit,
    animate(time) {
      tail.rotation.y = Math.sin(time * 4) * 0.35;
    },
  };
}

function createAmphipod() {
  const group = new THREE.Group();
  const shell = skin(0xf8d8c8, { roughness: 0.3 });
  // 동그랗게 굽은 마디 몸통 (마디끼리 겹쳐 통통한 한 덩어리로 보인다)
  for (let k = 0; k < 8; k += 1) {
    const a = -0.3 + k * 0.36;
    const r = 0.095 - k * 0.007;
    const seg = ellipsoid(r * 1.05, r, r * 0.85, shell, 14);
    seg.position.set(0.18 - Math.sin(a) * 0.22 + 0.04, Math.cos(a) * 0.1 - 0.02, 0);
    seg.rotation.z = a * 0.6;
    group.add(seg);
  }
  const thin = new THREE.MeshStandardMaterial({ color: 0xead6c8, roughness: 0.4 });
  for (const side of [-1, 1]) {
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.32, 5), thin);
    antenna.position.set(0.32, 0.12, side * 0.04);
    antenna.rotation.set(side * 0.3, 0, -1.0);
    group.add(antenna);
    addEye(group, new THREE.Vector3(0.27, 0.06, side * 0.05), 0.018, new THREE.Vector3(0.3, 0, side), { white: false });
    for (let j = 0; j < 3; j += 1) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.14, 4), thin);
      leg.position.set(0.18 - j * 0.09, -0.08, side * 0.07);
      leg.rotation.x = side * 0.5;
      group.add(leg);
    }
  }
  group.scale.setScalar(1.7);
  return { group };
}

/* ---------------- 잠수정 ---------------- */

function createSub(glow) {
  const sub = new THREE.Group();
  const hullMaterial = new THREE.MeshPhysicalMaterial({ color: 0xffc23a, roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.2 });
  const navy = new THREE.MeshStandardMaterial({ color: 0x23407e, roughness: 0.4, metalness: 0.2 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xc8ccd4, metalness: 0.85, roughness: 0.3 });
  const hull = new THREE.Mesh(bodyAlongX([[0, -1.45], [0.2, -1.38], [0.42, -1.1], [0.55, -0.6], [0.57, 0], [0.56, 0.7], [0.5, 1.0]], 48), hullMaterial);
  for (const x of [-0.95, 0.82]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(x > 0 ? 0.535 : 0.5, 0.03, 8, 48).rotateY(Math.PI / 2), navy);
    band.position.x = x;
    sub.add(band);
  }
  // 앞쪽 둥근 유리창과 그 안의 조종사
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.5, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2).rotateZ(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xbfe8ff, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.32, envMapIntensity: 2, depthWrite: false })
  );
  dome.position.x = 1.0;
  const cabin = new THREE.Mesh(new THREE.SphereGeometry(0.44, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffc98a, transparent: true, opacity: 0.22, depthWrite: false }));
  cabin.position.x = 0.95;
  const pilot = new THREE.Group();
  pilot.position.set(1.02, -0.12, 0);
  const suit = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.14, 4, 12), new THREE.MeshStandardMaterial({ color: 0xff7a3a, roughness: 0.6 }));
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), new THREE.MeshStandardMaterial({ color: 0xf1c7a0, roughness: 0.6 }));
  face.position.y = 0.24;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), navy);
  cap.position.y = 0.25;
  pilot.add(suit, face, cap);
  addEye(pilot, new THREE.Vector3(0.09, 0.26, 0.04), 0.018, new THREE.Vector3(1, 0, 0.2), { white: false });
  addEye(pilot, new THREE.Vector3(0.09, 0.26, -0.04), 0.018, new THREE.Vector3(1, 0, -0.2), { white: false });
  sub.add(hull, dome, cabin, pilot);

  // 지붕 망루와 둥근 창
  const sail = new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.36, 0.38, 3, 0.13), hullMaterial);
  sail.position.set(-0.2, 0.6, 0);
  const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.06, 20), navy);
  hatch.position.set(-0.2, 0.8, 0);
  sub.add(sail, hatch);
  for (const x of [-0.42, -0.08]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 8, 20), steel);
    ring.position.set(x, 0.6, 0.19);
    const pane = new THREE.Mesh(new THREE.CircleGeometry(0.07, 20), new THREE.MeshBasicMaterial({ color: 0xffe2a0 }));
    pane.position.set(x, 0.6, 0.192);
    sub.add(ring, pane);
  }

  // 받침대
  for (const z of [-0.33, 0.33]) {
    const skid = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 1.9, 4, 10).rotateZ(Math.PI / 2), navy);
    skid.position.set(0, -0.74, z);
    sub.add(skid);
    for (const x of [-0.6, 0.6]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.34, 8), steel);
      strut.position.set(x, -0.58, z * 0.9);
      sub.add(strut);
    }
  }

  // 뒤쪽 프로펠러
  const shroud = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 10, 32).rotateY(Math.PI / 2), navy);
  shroud.position.x = -1.5;
  const propeller = new THREE.Group();
  propeller.position.x = -1.5;
  for (let k = 0; k < 3; k += 1) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.24, 0.08), steel);
    blade.position.y = 0.12;
    const arm = new THREE.Group();
    arm.rotation.x = (k / 3) * Math.PI * 2;
    blade.rotation.y = 0.5;
    arm.add(blade);
    propeller.add(arm);
  }
  sub.add(shroud, propeller);

  // 앞쪽 아래 전등 두 개
  const lampGlows = [];
  for (const z of [-0.3, 0.3]) {
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.16, 16).rotateZ(Math.PI / 2), steel);
    lamp.position.set(1.0, -0.42, z);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.075, 16).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff6d8 }));
    lens.position.set(1.085, -0.42, z);
    const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xfff0c8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    flare.position.set(1.15, -0.42, z);
    lampGlows.push(flare);
    sub.add(lamp, lens, flare);
  }
  // 물속 알갱이에 비친 전등 빛기둥 (꼭짓점이 전등, 앞쪽 아래로 퍼진다)
  const beamMaterial = new THREE.MeshBasicMaterial({ map: beamTexture(), color: 0xfff0d0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const beams = new THREE.Group();
  for (const z of [-0.3, 0.3]) {
    const beam = new THREE.Mesh(new THREE.ConeGeometry(1.1, 4.5, 32, 1, true).translate(0, -2.25, 0), beamMaterial);
    beam.position.set(1.12, -0.42, z);
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(1, -0.34, z * 0.5).normalize());
    beams.add(beam);
  }
  sub.add(beams);

  // 옆구리 색깔 판: 다섯 색 칸 (햇빛만으로 보이는 색을 칠한다)
  const card = new THREE.Mesh(new RoundedBoxGeometry(1.28, 0.34, 0.05, 2, 0.03), new THREE.MeshStandardMaterial({ color: 0x1a2236, roughness: 0.5 }));
  card.position.set(-0.22, -0.02, 0.6);
  card.userData.body = BODIES.card;
  const swatches = SWATCHES.map((swatch, k) => {
    const square = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshBasicMaterial({ color: swatch.hex }));
    square.position.set(-0.7 + k * 0.24, -0.02, 0.627);
    sub.add(square);
    return square;
  });
  sub.add(card);

  const hit = touch(sub, BODIES.sub, 1.7, 0.8, 0.57, new THREE.Vector3(0, 0.05, 0)); // 옆구리 색깔 판은 따로 누를 수 있게 얇게
  return { sub, hit, card, swatches, propeller, lampGlows, beamMaterial };
}

/* ---------------- 바다 바닥과 해구 ---------------- */

const FLOOR_Z = -12;

function createSeafloor() {
  const floor = new THREE.Group();
  const noise = tileNoise(331, 32);
  const ground = new THREE.PlaneGeometry(90, 60, 150, 100);
  ground.rotateX(-Math.PI / 2);
  const p = ground.attributes.position;
  for (let i = 0; i < p.count; i += 1) {
    const x = p.getX(i);
    const z = p.getZ(i) + FLOOR_Z; // 장면 속 z
    // 잠수정 둘레는 평평하고, 뒤로 갈수록 펄이 물결치다가 해구 벽으로 솟는다
    const bumps = (fbm(noise, x * 0.12 + 3, z * 0.12 + 5, 4) - 0.5) * 1.2 * THREE.MathUtils.smoothstep(Math.hypot(x, z + 1), 3, 14);
    const wall = THREE.MathUtils.smoothstep(-z, 16, 30) ** 1.6 * 12 + THREE.MathUtils.smoothstep(Math.abs(x), 18, 40) * 10;
    p.setY(i, bumps + wall);
  }
  ground.computeVertexNormals();
  const mesh = new THREE.Mesh(ground, new THREE.MeshStandardMaterial({ map: oozeTexture(), color: 0xa89f90, roughness: 1 }));
  mesh.position.z = FLOOR_Z;
  const bed = new THREE.Group(); // 바닥 펄과 바위 (해구 벽보다 늦게 보인다)
  bed.add(mesh);
  floor.add(bed);

  // 뒤쪽에 솟은 해구 벽 (바위)
  const wallGeometry = new THREE.PlaneGeometry(110, 14, 120, 24);
  const wp = wallGeometry.attributes.position;
  for (let i = 0; i < wp.count; i += 1) {
    const x = wp.getX(i);
    const y = wp.getY(i);
    wp.setZ(i, (fbm(noise, x * 0.08, y * 0.12 + 9, 5) - 0.5) * 6 - (y + 7) * 0.35);
  }
  wallGeometry.computeVertexNormals();
  const wall = new THREE.Mesh(wallGeometry, new THREE.MeshStandardMaterial({ map: rockTexture(), color: 0x8a96aa, roughness: 0.95 }));
  wall.position.set(0, 7, -36); // 해구가 시작되는 약 6,000m 높이까지
  floor.add(wall);

  // 흩어진 바위 몇 개
  const random = seededRandom(337);
  const rockMaterial = new THREE.MeshStandardMaterial({ map: rockTexture(), color: 0x7a8292, roughness: 0.9, flatShading: true });
  for (let k = 0; k < 9; k += 1) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3 + random() * 0.6, 0), rockMaterial);
    const a = random() * Math.PI * 2;
    const d = 5 + random() * 9;
    rock.position.set(Math.cos(a) * d, 0.05, Math.sin(a) * d * 0.6 - 4);
    rock.scale.y = 0.55;
    rock.rotation.set(random(), random() * 3, random());
    bed.add(rock);
  }
  floor.userData.bed = bed;
  return floor;
}

/* ---------------- 장면 ---------------- */

export function createScene({ canvas, overlay, complete, signal }) {
  const scene = new THREE.Scene();
  useStudioLight(scene, 0.45);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 400);
  scene.add(camera);
  const controls = createOrbitControls(camera, canvas, { minDistance: 6, maxDistance: 26 });
  controls.minPolarAngle = 1.0;
  controls.maxPolarAngle = 2.05;
  const framing = {
    direction: new THREE.Vector3(0.36, -0.06, 1).normalize(),
    wideTargetX: 1.0,
    narrowTargetX: 0.6,
    wideDistance: 11,
    narrowDistance: 16,
    targetY: -0.9,
    narrowTargetY: 0.3, // 좁은 화면에서는 위쪽 정보판 아래로 장면을 내린다
  };

  const top = new THREE.Color();
  const horizon = new THREE.Color();
  const bottom = new THREE.Color();
  const dome = createSkyDome({ top: 0xffffff, horizon: 0xffffff, bottom: 0xffffff, exponent: 0.7 });
  scene.add(dome);
  const domeColors = dome.userData.uniforms;
  scene.fog = new THREE.FogExp2(0x34acd6, 0.03);

  // 빛: 위에서 내려오는 햇빛(물이 걸러 낸 색), 잠수정 전등, 보는 사람 쪽 은은한 보조등
  const hemi = new THREE.HemisphereLight(0xbfeaff, 0x0a2a4a, 1.2);
  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.position.set(3, 12, 5);
  const viewLight = new THREE.PointLight(0xa8c8ff, 0, 0, 1);
  camera.add(viewLight);
  scene.add(hemi, sun);

  const glow = glowTexture();
  const world = new THREE.Group();
  scene.add(world);
  const pickTargets = [];

  /* ---- 수면과 빛줄기 ---- */
  const ripple = rippleTexture();
  ripple.repeat.set(10, 10);
  const surface = new THREE.Mesh(
    new THREE.PlaneGeometry(160, 160).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: ripple, color: 0xc4ecfa, side: THREE.DoubleSide })
  );
  surface.position.y = SURFACE_Y;
  world.add(surface);
  const rayMaterial = new THREE.MeshBasicMaterial({ map: rayTexture(), color: 0xd8f6ff, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const rays = [];
  const rayRandom = seededRandom(351);
  for (let k = 0; k < 9; k += 1) {
    const ray = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0), rayMaterial);
    const w = 0.8 + rayRandom() * 1.6;
    ray.scale.set(w, 9 + rayRandom() * 8, 1);
    ray.position.set(-11 + k * 2.8 + rayRandom(), SURFACE_Y, -3 - rayRandom() * 9);
    ray.userData.x = ray.position.x;
    ray.rotation.z = -0.22 + rayRandom() * 0.08;
    rays.push(ray);
    world.add(ray);
  }

  /* ---- 바닥 ---- */
  const seafloor = createSeafloor();
  const seafloorGround = seafloor.userData.bed;
  seafloor.position.y = FLOOR_Y;
  world.add(seafloor);

  /* ---- 생물: 사는 깊이(m)에 놓고 둘레를 헤엄친다 ---- */
  const creatures = [];
  /** path(time, out) 로 자리를 정하고, 움직이는 방향을 바라보게 한다 */
  function place(made, depth, path, { label, scale = 1, pick = true, face = 0 } = {}) {
    made.group.scale.multiplyScalar(scale);
    made.group.rotation.y = face; // 제자리에 떠 있는 생물이 바라보는 쪽
    made.group.position.y = yOf(depth); // 처음부터 제 깊이에 둔다 (누르는 자리가 잠수정과 겹치지 않게)
    world.add(made.group);
    if (made.light) scene.add(made.light);
    if (pick && made.touch) pickTargets.push(made.touch);
    creatures.push({ ...made, baseY: yOf(depth), path, label: label ? createLabel(overlay, label, "air") : null, prev: new THREE.Vector3(), here: new THREE.Vector3() });
  }
  const circle = (cx, cz, r, speed, phase, bob = 0.25) => (time, out) => {
    const a = time * speed + phase;
    return out.set(cx + Math.cos(a) * r, Math.sin(a * 2) * bob, cz + Math.sin(a) * r * 0.55);
  };
  const cruise = (x0, z, span, speed, phase, bob = 0.2, pitch = 0) => (time, out) =>
    out.set(x0 + Math.sin(time * speed + phase) * span, Math.sin(time * speed * 2 + phase) * bob + Math.sin(time * speed + phase) * pitch, z);
  const hover = (x, z, bob = 0.25, speed = 0.8) => (time, out) => out.set(x, Math.sin(time * speed) * bob, z);

  place(createDolphin(), 3, circle(0.8, -4.5, 5.2, 0.42, 0), { label: "큰돌고래" });
  place(createDolphin(), 6, circle(0.8, -4.5, 5.2, 0.42, 0.75, 0.35));
  place(createTurtle(), 18, cruise(-1.5, -1.8, 4.5, 0.12, 2, 0.15), { label: "푸른바다거북" });
  place(createSquid(), 650, cruise(1.2, -3.6, 2.2, 0.15, 1, 0.2), { label: "대왕오징어", scale: 1.05 });
  place(createSpermWhale(), 1000, cruise(-2.5, -10, 3, 0.08, 0.5, 0.25, -0.8), { label: "향유고래" });
  place(createJelly(glow), 1500, hover(-3.4, -1.2, 0.3, 0.6), { label: "왕관해파리" });
  place(createAngler(glow), 1900, hover(3.5, -0.8, 0.18, 0.9), { label: "초롱아귀", scale: 1.3, face: Math.PI }); // 잠수정 쪽을 바라보는 옆모습
  place(createBeakedWhale(), 2990, cruise(-1.5, -6.5, 3, 0.11, 0, 0.2, -0.6), { label: "민부리고래" });
  place(createDumbo(), 4000, hover(2.6, -1.8, 0.35, 0.7), { label: "덤보문어", scale: 1.1 });
  place(createSnailfish(), 8300, cruise(2.4, -1.4, 1.6, 0.3, 0, 0.12), { label: "꼼치", scale: 1.25 });
  place(createSnailfish(), 8380, cruise(-2.6, -3.2, 1.4, 0.26, 2, 0.1), { scale: 0.8 });
  // 바닥의 단각류 무리 (하나를 누르면 같은 설명)
  const crowd = seededRandom(371);
  for (let k = 0; k < 6; k += 1) {
    const made = createAmphipod();
    const cx = 1.4 + crowd() * 3.4;
    const cz = -2.6 + crowd() * 2.8;
    const r = 0.2 + crowd() * 0.3;
    const turn = crowd() > 0.5 ? 1 : -1;
    const hit = touch(made.group, BODIES.amphipod, 0.25, 0.18, 0.18, new THREE.Vector3(0.18, 0, 0));
    place(
      { ...made, touch: hit, animate() {} },
      BOTTOM_M,
      (time, out) => {
        const a = turn * time * (0.4 + k * 0.07) + k;
        return out.set(cx + Math.cos(a) * r, FLOOR_Y - yOf(BOTTOM_M) + 0.14 + Math.abs(Math.sin(time * 3 + k)) * 0.05, cz + Math.sin(a) * r);
      },
      { label: k === 0 ? "단각류" : null }
    );
  }

  /* ---- 잠수정 ---- */
  const { sub, hit: subHit, card, swatches, propeller, lampGlows, beamMaterial } = createSub(glow);
  scene.add(sub);
  pickTargets.push(subHit, card);
  const lamps = [-0.3, 0.3].map((z) => {
    const lamp = new THREE.SpotLight(0xfff2dc, 0, 0, 0.62, 0.55, 1.2);
    lamp.position.set(1.1, -0.42, z);
    lamp.target.position.set(9, -3.2, z * 4);
    sub.add(lamp, lamp.target);
    return lamp;
  });

  /* ---- 물속 알갱이: 바다 눈(가라앉는 부스러기)과 반짝이는 생물 빛 ---- */
  const BOX = { x: 26, y: 16, z: 22, z0: -14 };
  const snow = createPuffs(520, { color: 0xdfeeff, size: 0.045 });
  const sparks = createPuffs(160, { color: 0x6ff0ff, size: 0.12, blending: THREE.AdditiveBlending });
  const snowBase = new Float32Array(520 * 3);
  const sparkBase = new Float32Array(160 * 4); // x, y, z, 깜빡이는 때
  const dustRandom = seededRandom(361);
  for (let i = 0; i < 520; i += 1) snowBase.set([(dustRandom() - 0.5) * BOX.x, dustRandom() * BOX.y, BOX.z0 + dustRandom() * BOX.z], i * 3);
  for (let i = 0; i < 160; i += 1) sparkBase.set([(dustRandom() - 0.5) * BOX.x, dustRandom() * BOX.y, BOX.z0 + dustRandom() * BOX.z * 0.8, dustRandom() * 10], i * 4);
  const snowPos = snow.points.geometry.attributes.position;
  const snowAlpha = snow.points.geometry.attributes.aAlpha;
  const sparkPos = sparks.points.geometry.attributes.position;
  const sparkAlpha = sparks.points.geometry.attributes.aAlpha;
  const bubbles = createPuffs(90, { color: 0xeafcff, size: 0.07 });
  scene.add(snow.points, sparks.points, bubbles.points);

  /* ---- 깊이 줄자: 잠수정 왼쪽 뒤로 늘어뜨린 줄과 눈금 ---- */
  const RULER = new THREE.Vector3(-5.6, 0, -2.2);
  const rope = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, SURFACE_Y - FLOOR_Y, 6).translate(0, (SURFACE_Y + FLOOR_Y) / 2, 0),
    new THREE.MeshBasicMaterial({ color: 0xe8f4ff, transparent: true, opacity: 0.45, fog: false })
  );
  rope.position.set(RULER.x, 0, RULER.z);
  const ruler = new THREE.Group(); // 좁은 화면에서는 줄자를 잠수정 쪽으로 당긴다
  ruler.add(rope);
  world.add(ruler);
  const tickMaterial = new THREE.MeshBasicMaterial({ color: 0xffe08a, fog: false });
  const marks = MARKS.map(([depth, text]) => {
    const y = depth === BOTTOM_M ? FLOOR_Y : yOf(depth);
    const tick = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), tickMaterial);
    tick.position.set(RULER.x, y, RULER.z);
    ruler.add(tick);
    return { tick, label: createLabel(overlay, text, "season") };
  });

  /* ---- 정보판 ---- */
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place"></p>
    <svg class="gauge" viewBox="0 0 200 52" role="img" aria-label="이 깊이에서 햇빛만으로 보이는 다섯 색">
      <rect width="200" height="52" fill="#0d1436"/>
      <text x="8" y="13" font-size="9.5" fill="#9aa6d6">햇빛만으로 보이는 색</text>
      ${SWATCHES.map((s, k) => `<rect class="aby-sw" x="${8 + k * 38}" y="18" width="32" height="20" rx="5" fill="#000"/><text x="${24 + k * 38}" y="49" text-anchor="middle" font-size="9" fill="#c6d0f0">${s.letter}</text>`).join("")}
    </svg>
    <p class="hud__value"></p>
    <p class="hud__sub" data-thumb></p>
    <p class="hud__sub" data-temp></p>
    <p class="hud__sub" data-everest hidden></p>`;
  overlay.append(hud);
  const $ = (s) => hud.querySelector(s);
  const hudPlace = $(".hud__place");
  const hudValue = $(".hud__value");
  const hudThumb = $("[data-thumb]");
  const hudTemp = $("[data-temp]");
  const hudEverest = $("[data-everest]");
  const swatchRects = [...hud.querySelectorAll(".aby-sw")];
  let shownDepth = -1;
  let hudBox = null; // 정보판 자리. 글이나 화면 크기가 바뀔 때만 다시 잰다 (매 프레임 재면 화면 배치를 계속 다시 한다)
  const hudObserver = new ResizeObserver(() => { hudBox = null; });
  hudObserver.observe(hud);
  signal.addEventListener("abort", () => hudObserver.disconnect(), { once: true });

  /* ---- 움직임 ---- */
  let s = 0; // 지금 잠수정 깊이 (막대 눈금)
  let time = 0;
  let redTimer = 0;
  let width = 1;
  let height = 1;
  const swatchColor = new THREE.Color();
  const sunTint = new THREE.Color();
  const tmp = new THREE.Vector3();
  const stern = new THREE.Vector3();

  /* 바닥 가까이 가면 카메라를 들어 올려 바닥을 내려다본다 (카메라 초기화 버튼도 지금 깊이에 맞춰 잡는다) */
  const BASE_Y = framing.targetY;
  const BASE_NARROW_Y = framing.narrowTargetY;
  let lift = 0;
  let tilt = 0;
  let spread = 1;
  const spherical = new THREE.Spherical();
  const offset = new THREE.Vector3();
  /** 이름표가 화면 가장자리에서 잘리지 않게 안쪽으로 밀고, 정보판에 가려지면 숨긴다 */
  function keepInside(label) {
    const el = label.el;
    if (!el.classList.contains("is-visible")) return;
    // 이름표 글은 바뀌지 않으니 크기는 처음 보일 때 한 번만 잰다
    if (!label.size) label.size = { half: el.offsetWidth / 2 + 6, halfH: el.offsetHeight / 2 };
    const { half, halfH } = label.size;
    const x = THREE.MathUtils.clamp(label.x, half, width - half);
    if (x !== label.x) {
      label.x = x;
      el.style.transform = `translate(${x.toFixed(1)}px, ${label.y.toFixed(1)}px) translate(-50%, -50%)`;
    }
    hudBox ??= { left: hud.offsetLeft, top: hud.offsetTop, bottom: hud.offsetTop + hud.offsetHeight };
    const underHud = hudBox.bottom > hudBox.top && x + half > hudBox.left
      && label.y + halfH > hudBox.top && label.y - halfH < hudBox.bottom;
    if (underHud) el.classList.remove("is-visible");
  }

  function frameTo(w, h) {
    // 좁은 화면(세로로 긴 휴대폰)에서는 생물과 줄자를 가운데로 모아 화면 밖으로 나가지 않게 한다
    const wide = THREE.MathUtils.clamp((w / h - 0.85) / 0.75, 0, 1);
    spread = THREE.MathUtils.lerp(0.72, 1, wide);
    ruler.position.x = THREE.MathUtils.lerp(2.5, 0, wide);
    framing.targetY = BASE_Y + lift;
    framing.narrowTargetY = BASE_NARROW_Y + lift;
    applyResponsiveFraming(camera, controls, w, h, framing);
    tilt = 0;
  }

  function updateHud(depth) {
    const shown = Math.round(depth);
    if (shown === shownDepth) return;
    shownDepth = shown;
    hudBox = null;
    const zone = zoneAt(depth);
    hudPlace.textContent = `${zone.icon} ${zone.name} · ${zone.range}`;
    const kg = thumbKg(depth);
    hudValue.textContent = `수압 약 ${fmt(pressureAtm(depth))}기압`;
    hudThumb.textContent = `엄지손톱 위 약 ${fmt(kg)}kg · ${weightLike(kg).text}만큼`;
    const light = lightLeft("blue", depth) * 100;
    const lightText = light >= 1 ? `약 ${fmt(light)}%` : depth < 1000 ? "아주 조금" : "없어요";
    hudTemp.textContent = `🌡 약 ${fmt(waterTemp(depth))}°C · ☀️ 파란 햇빛 ${lightText}`;
    hudEverest.hidden = depth < EVEREST_M;
    hudEverest.textContent = `🏔 에베레스트산 높이보다 ${fmt(depth - EVEREST_M)}m 더 깊어요`;
    swatchRects.forEach((rect, k) => rect.setAttribute("fill", `#${swatches[k].material.color.getHexString()}`));
  }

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
      frameTo(w, h);
      hudBox = null;
      for (const label of [...creatures.map((c) => c.label), ...marks.map((m) => m.label)]) if (label) label.size = null; // 글자 크기가 화면 폭에 따라 바뀔 수 있다
    },

    update(dt, state) {
      const t = state.paused ? 0 : dt;
      time += t;

      // 잠수정이 막대 깊이로 미끄러지듯 내려간다(멈춤 중에는 바로 옮긴다)
      const goal = state.slider;
      const before = s;
      s = state.paused ? goal : s + (goal - s) * Math.min(1, dt * GLIDE);
      if (Math.abs(goal - s) < 0.05) s = goal;
      const speed = t > 0 ? (s - before) / t : 0; // 멈춤 중에 막대로 옮긴 건 '움직임'이 아니다
      const depth = depthAt(s);
      world.position.y = s * K;

      // 미션: 빨강이 까맣게 변한 약 14~20m 에 잠깐 머물기(힌트와 같은 범위), 가장 깊은 바닥 닿기
      const settled = Math.abs(goal - s) < 0.5;
      const redGone = colorLeft("red", depth) < RED_GONE && depth < 20;
      redTimer = settled && redGone ? redTimer + dt : 0;
      if (redTimer > 0.6) complete("red");
      if (settled && s >= SLIDER_MAX - 0.01) complete("bottom");

      // 물빛과 햇빛
      waterColors(depth, top, horizon, bottom);
      domeColors.top.value.copy(top);
      domeColors.horizon.value.copy(horizon);
      domeColors.bottom.value.copy(bottom);
      scene.fog.color.copy(horizon);
      const day = daylight(depth);
      const dark = 1 - day;
      sunTint.setRGB(colorLeft("orange", depth) * 0.9 + 0.1 * colorLeft("red", depth), 0.55 + 0.45 * colorLeft("green", depth), 1);
      sun.color.copy(sunTint);
      sun.intensity = 2.6 * day;
      hemi.color.copy(sunTint).multiplyScalar(0.4 + 0.6 * day);
      hemi.intensity = 0.5 + 1.0 * day;
      scene.environmentIntensity = 0.12 + 0.35 * day;
      // 어두워질수록 전등을 켠다 (보조등은 깜깜해도 생물이 보이게 은은히)
      const lampOn = THREE.MathUtils.smoothstep(dark, 0.35, 0.8);
      for (const lamp of lamps) lamp.intensity = 32 * lampOn;
      beamMaterial.opacity = 0.07 * lampOn;
      for (const flare of lampGlows) {
        flare.material.opacity = lampOn * 0.9;
        flare.scale.setScalar(0.6 + lampOn * 0.5);
      }
      // 바닥에서는 보조등을 줄여 잠수정 불빛이 닿는 곳만 환하게 한다
      viewLight.intensity = 10 * THREE.MathUtils.smoothstep(dark, 0.4, 0.95) * (1 - 0.55 * THREE.MathUtils.smoothstep(s, 930, 995));
      scene.fog.density = 0.03 + 0.012 * dark;

      // 수면 물결, 빛줄기
      ripple.offset.set(time * 0.012, time * 0.008);
      const shallow = THREE.MathUtils.smoothstep(day, 0.55, 0.98);
      rayMaterial.opacity = 0.2 * shallow;
      rays.forEach((ray, k) => (ray.position.x = ray.userData.x + Math.sin(time * 0.3 + k * 1.7) * 0.35));
      surface.visible = s < 160;

      // 색깔 판: 햇빛만으로 비춘 다섯 색 (빨강부터 까맣게 변한다)
      SWATCHES.forEach((swatch, k) => {
        const keep = colorLeft(swatch.key, depth) * Math.max(day, 0);
        swatchColor.setHex(swatch.hex).multiplyScalar(keep);
        swatches[k].material.color.copy(swatchColor);
      });
      updateHud(depth);

      // 잠수정: 살짝 흔들리고, 내려갈 때 고개를 숙이고, 움직이면 프로펠러가 돌며 거품이 난다
      sub.position.y = Math.sin(time * 1.2) * 0.04 + (s < 3 ? Math.sin(time * 1.7) * 0.03 : 0);
      sub.rotation.z = THREE.MathUtils.lerp(sub.rotation.z, THREE.MathUtils.clamp(-speed * 0.002, -0.25, 0.25), Math.min(1, t * 3));
      sub.rotation.x = Math.sin(time * 0.9) * 0.02;
      propeller.rotation.x += (1.5 + Math.min(Math.abs(speed) * 0.05, 18)) * t;
      if (Math.abs(speed) > 4 && !state.paused) {
        sub.localToWorld(stern.set(-1.6, 0, 0));
        bubbles.burst(stern, 2, () => [-0.6 - Math.random() * 0.6, (Math.random() - 0.3) * 0.6, (Math.random() - 0.5) * 0.6], 1.6);
      }
      bubbles.step(t, -1.4, 1.2);

      // 바다 눈: 물과 함께 있으니 잠수정이 내려가면 위로 지나간다. 천천히 가라앉는다
      const scroll = s * K;
      for (let i = 0; i < 520; i += 1) {
        const y = (((snowBase[i * 3 + 1] + scroll - time * 0.06) % BOX.y) + BOX.y) % BOX.y;
        snowPos.setXYZ(i, snowBase[i * 3], y - BOX.y / 2, snowBase[i * 3 + 2]);
        snowAlpha.array[i] = 0.25 + 0.35 * dark;
      }
      snow.color.setRGB(0.55 + 0.4 * day, 0.65 + 0.33 * day, 0.75 + 0.25 * day);
      const sparkOn = THREE.MathUtils.smoothstep(dark, 0.6, 0.95);
      for (let i = 0; i < 160; i += 1) {
        const y = (((sparkBase[i * 4 + 1] + scroll * 0.9) % BOX.y) + BOX.y) % BOX.y;
        sparkPos.setXYZ(i, sparkBase[i * 4], y - BOX.y / 2, sparkBase[i * 4 + 2]);
        const phase = (time * 0.35 + sparkBase[i * 4 + 3]) % 1;
        sparkAlpha.array[i] = sparkOn * Math.max(0, 1 - Math.abs(phase - 0.1) * 7) ** 2;
      }
      snowPos.needsUpdate = snowAlpha.needsUpdate = sparkPos.needsUpdate = sparkAlpha.needsUpdate = true;

      // 생물: 가까이 있는 것만 움직이고 이름표를 단다
      const zoomed = isZoomedOut(controls, 1.35);
      for (const c of creatures) {
        const worldY = c.baseY + scroll;
        const near = Math.abs(worldY) < 14;
        c.group.visible = near;
        if (c.light && !near) c.light.intensity = 0;
        if (c.label && !near) c.label.place(tmp.set(0, 0, 0), camera, width, height, false);
        if (!near) continue;
        c.prev.copy(c.here);
        c.path(time, c.here);
        c.group.position.set(c.here.x * spread, c.baseY + c.here.y, c.here.z);
        const dx = c.here.x - c.prev.x;
        const dz = c.here.z - c.prev.z;
        if (dx * dx + dz * dz > 1e-8) c.group.rotation.y = THREE.MathUtils.lerp(c.group.rotation.y, Math.atan2(-dz, dx), 0.2);
        c.animate?.(time);
        if (c.label) {
          c.touch.getWorldPosition(tmp);
          tmp.y += c.touch.scale.y * c.group.scale.y + 0.3; // 생물 머리 위
          c.label.place(tmp, camera, width, height, !zoomed && Math.abs(worldY) < 6.5);
          keepInside(c.label);
        }
      }

      // 바닥에 다가가면 카메라를 올리고 살짝 내려다보게 숙인다. 아이가 돌려 놓은 방향은 그대로 둔다
      const bottomNear = THREE.MathUtils.smoothstep(s, 930, 995);
      const wantLift = 2.3 * bottomNear;
      if (Math.abs(wantLift - lift) > 1e-4) {
        controls.target.y += wantLift - lift;
        camera.position.y += wantLift - lift;
        lift = wantLift;
      }
      const wantTilt = 0.3 * bottomNear;
      if (Math.abs(wantTilt - tilt) > 1e-4) {
        offset.copy(camera.position).sub(controls.target);
        spherical.setFromVector3(offset);
        spherical.phi = THREE.MathUtils.clamp(spherical.phi - (wantTilt - tilt), controls.minPolarAngle, controls.maxPolarAngle);
        camera.position.copy(controls.target).add(offset.setFromSpherical(spherical));
        tilt = wantTilt;
      }
      controls.update();
      camera.position.y = Math.max(camera.position.y, FLOOR_Y + scroll + 0.5); // 바닥 밑으로 들어가지 않게
      seafloorGround.visible = s > 935; // 해구 바닥은 가까이 가야 보인다 (멀리서는 깜깜해서 안 보인다)
      seafloor.visible = s > 790;

      // 줄자 눈금 이름표: 잠수정 둘레에 있는 것만
      for (const mark of marks) {
        mark.tick.getWorldPosition(tmp);
        mark.label.place(tmp, camera, width, height, !zoomed && Math.abs(tmp.y) < 5.5, -16);
        keepInside(mark.label);
      }
    },
  };
}
