import * as THREE from "three";
import { ParametricGeometry } from "three/addons/geometries/ParametricGeometry.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { addTouchTarget, createLabel, createOrbitControls, isZoomedOut, liftAbove } from "../../../shared/three/stage.js";
import { createPuffs, createSkyDome, fbm, paintTexture, seededRandom, tileNoise, useStudioLight } from "../../../shared/three/look.js";
import { BEAN_DAYS, NODES_CM, cotyledonFood, leafBirthDay, rootLength, seedSwell, stageAt, stemLength } from "../../../shared/plant.js";

/* 길이 단위: 1칸 = 10cm. 흙 위쪽 면이 y=0 이고, 상자 앞쪽(+z)이 유리라 흙 속 뿌리가 보인다 */
const BOX_W = 0.85; // 상자 안쪽 반 너비 (17cm)
const BOX_D = 0.55; // 상자 안쪽 반 깊이
const SOIL_H = 2; // 흙 깊이 20cm
const SOIL_FACE = 0.42; // 유리 너머로 보이는 흙 단면. 뿌리와 씨는 이 앞(유리 쪽)에 붙어 자란다
const PLANE_Z = 0.49; // 씨·뿌리·떡잎 아래 줄기가 놓인 면
const SEED = new THREE.Vector3(-0.05, -0.28, PLANE_Z); // 씨 가운데 (2.8cm 깊이)
const HOOK_R = 0.045; // 떡잎 아래 줄기가 만드는 고리의 반지름
const JOINT = new THREE.Vector3(SEED.x + 0.08 + HOOK_R * 2, SEED.y - 0.02, PLANE_Z); // 뿌리와 줄기가 갈라지는 곳. 고리 하나 너비만큼 씨 오른쪽 끝에서 떨어져 있다
const ROOT_MAX_CM = (JOINT.y + SOIL_H - 0.06) * 10;
const COMPARE_X = -2.05; // 비교용 상자 자리
const TABLE_Y = -SOIL_H - 0.08;
const SEED_LEN = 0.075; // 마른 씨 반 길이 (씨 길이 1.5cm)

const BODIES = {
  seed: {
    id: "seed",
    title: "🫘 강낭콩 씨",
    text: "씨 껍질 속에는 뿌리·줄기·잎이 될 부분과, 양분을 담은 떡잎 두 장이 있어요. 마른 씨는 몇 년 동안 잠든 채로 지낼 수 있어요. 물을 머금으면 무게가 2배 가까이 되도록 부풀며 깨어나요. 떡잎이 빠져나오면 씨 껍질은 갈라져 벗겨져요. 흙 속에 남기도 하고, 떡잎에 붙어 올라왔다가 떨어지기도 해요.",
  },
  root: {
    id: "root",
    title: "🌱 뿌리",
    text: "씨에서 가장 먼저 나와 아래로 자라요. 식물을 흙에 단단히 붙잡고 물과 거름 성분을 빨아들여요. 씨를 거꾸로 심어도 뿌리는 휘어져서 아래로 자란답니다!",
  },
  cotyledon: {
    id: "cotyledon",
    title: "🍃 떡잎",
    text: "씨 속에 미리 싸 둔 양분 도시락이에요. 본잎이 자라 햇빛으로 스스로 양분을 만들 때까지 어린 싹이 이 양분을 꺼내 써요. 그래서 떡잎은 점점 쪼그라들다가 떨어져요. 완두는 떡잎이 땅속에 남지만 강낭콩은 땅 위로 올라와요.",
  },
  leaf: {
    id: "leaf",
    title: "🌿 본잎",
    text: "떡잎 다음에 나오는 진짜 잎이에요. 강낭콩은 처음 두 장이 마주 난 하트 모양 잎이고, 그 뒤로는 작은 잎 세 장이 모인 겹잎이 하나씩 나요. 잎은 햇빛을 받아 식물이 쓸 양분을 만들어요.",
  },
  stem: {
    id: "stem",
    title: "🌱 줄기",
    text: "뿌리가 빨아들인 물이 줄기를 따라 잎까지 올라가요. 줄기는 잎이 햇빛을 잘 받도록 받쳐 주고, 빛이 오는 쪽으로 살짝 휘어 자라요. 싹이 흙을 뚫을 때는 줄기를 고리처럼 구부려 여린 떡잎과 끝눈이 다치지 않게 해요.",
  },
  flower: {
    id: "flower",
    title: "🌸 강낭콩 꽃",
    text: "나비 모양의 작은 꽃이에요. 강낭콩은 꽃이 활짝 피기 전에 제 꽃가루로 꽃가루받이를 하는 일이 많아요. 꽃가루받이가 끝나면 꽃잎이 시들고 그 자리에서 꼬투리가 자라요.",
  },
  pod: {
    id: "pod",
    title: "🫛 꼬투리",
    text: "강낭콩의 열매예요. 꼬투리 하나에 씨가 4~6개쯤 줄지어 들어 있어요. 다 여물면 꼬투리가 누렇게 마르고, 속의 씨는 처음 심었던 씨와 똑같은 무늬를 하고 있어요. 씨 한 알이 수십 알이 된 거예요!",
  },
  dry: {
    id: "dry",
    title: "💧 물을 주지 않은 씨",
    text: "흙도 온도도 옆 상자와 같지만 물만 주지 않았어요. 씨가 부풀지도, 뿌리를 내지도 않아요. 씨가 깨어나려면 물이 꼭 있어야 해요.",
  },
  dark: {
    id: "dark",
    title: "🌑 빛을 가린 씨",
    text: "깜깜해도 물과 알맞은 온도가 있어서 싹은 텄어요! 하지만 줄기만 가늘고 길쭉하게 자라고, 잎이 초록색이 되지 못해 양분을 만들지 못해요. 떡잎 속 양분이 바닥나면 시들어요.",
  },
};

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);

/** 장면 시간이 흐르는 빠르기(하루/화면 초): 싹이 트는 처음 열흘은 천천히, 그 뒤는 빠르게 */
const daysPerSecond = (day) => (day < 11 ? 0.5 : day < 40 ? 1.5 : 2.4);

/* ---------------- 절차적 질감 ---------------- */

/** 얼룩 강낭콩 씨 껍질: 자줏빛 바탕에 크림색 얼룩 */
const seedCoatTexture = () => {
  const noise = tileNoise(301, 16);
  return paintTexture("seed-coat", {
    size: 256,
    pixel(u, v) {
      const n = fbm(noise, u * 16, v * 8, 4);
      const streak = fbm(noise, u * 5 + 9, v * 22, 3);
      const cream = smooth(0.56, 0.62, n * 0.6 + streak * 0.5);
      const base = [128 + n * 30, 36 + n * 14, 52 + n * 18];
      return base.map((c, i) => c + ([236, 214, 186][i] - c) * cream);
    },
  });
};

/** 흙 단면: 짙은 갈색 바탕에 모래알·작은 돌·질석(흰 알갱이) */
const soilTexture = () => {
  const noise = tileNoise(311, 32);
  const random = seededRandom(313);
  return paintTexture("seed-soil", {
    size: 512,
    pixel(u, v) {
      const n = fbm(noise, u * 32, v * 32, 5);
      const clump = fbm(noise, u * 8 + 3, v * 8 + 7, 3);
      const r = random();
      if (r > 0.994) return [214, 206, 188]; // 질석 알갱이
      const sand = r > 0.93 ? 34 : 0;
      const k = 0.55 + n * 0.6 + (clump - 0.5) * 0.35;
      return [120 * k + sand, 84 * k + sand * 0.8, 58 * k + sand * 0.6];
    },
  });
};

/** 나뭇결 */
const woodTexture = () => {
  const noise = tileNoise(321, 32);
  return paintTexture("seed-wood", {
    size: 256,
    pixel(u, v) {
      const g = fbm(noise, u * 2, v * 32, 4);
      const ring = 0.5 + 0.5 * Math.sin((v * 40 + g * 6) * Math.PI);
      const k = 0.78 + ring * 0.14 + (g - 0.5) * 0.25;
      return [214 * k, 160 * k, 108 * k];
    },
  });
};

/** 잎맥: 밝기만 그린다 (색은 재질 색이 정한다). u 는 잎 길이, v 는 잎 너비 방향 */
const leafTexture = () =>
  paintTexture("seed-leaf", {
    size: 256,
    color: true,
    paint(ctx, size) {
      const g = ctx.createLinearGradient(0, 0, 0, size);
      g.addColorStop(0, "#c8c8c8");
      g.addColorStop(0.5, "#f2f2f2");
      g.addColorStop(1, "#c8c8c8");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = "rgba(255,255,255,0.95)";
      ctx.lineCap = "round";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, size / 2);
      ctx.lineTo(size, size / 2);
      ctx.stroke();
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 7; i += 1) {
        const x = size * (0.06 + i * 0.13);
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(x, size / 2);
          ctx.quadraticCurveTo(x + size * 0.07, size / 2 + side * size * 0.22, x + size * 0.2, size / 2 + side * size * 0.48);
          ctx.stroke();
        }
      }
    },
  });

/** 둥근 빛 번짐 */
const glowTexture = () =>
  paintTexture("seed-glow", {
    size: 128,
    paint(ctx, size) {
      const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.4, "rgba(255,255,255,0.4)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    },
  });

/* ---------------- 모양 ---------------- */

/** 강낭콩 모양: 길이 방향(x) 반지름 1, 아래쪽(배꼽 쪽)이 살짝 오목한 콩팥 모양 */
function kidneyGeometry() {
  const g = new THREE.SphereGeometry(1, 36, 22);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 1) {
    const x = p.getX(i);
    let y = p.getY(i) * 0.62 - 0.3 * x * x + 0.12;
    if (p.getY(i) < 0) y += 0.18 * (1 - x * x);
    p.setXYZ(i, x, y, p.getZ(i) * 0.4);
  }
  g.computeVertexNormals();
  return g;
}

/** 떡잎 한 장: 붙는 끝이 원점, 길이 방향 +x(0~1), 바깥 면이 +y 로 볼록하고 안쪽 면(-y)은 납작하다 */
function cotyledonGeometry() {
  const g = new THREE.SphereGeometry(1, 28, 18);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 1) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const u = (x + 1) / 2;
    p.setXYZ(i, u, y > 0 ? y * 0.24 : y * 0.05, z * 0.36 * (1 - 0.2 * u));
  }
  g.computeVertexNormals();
  return g;
}

/** 잎몸: 붙는 곳이 원점, 잎맥이 +x 로 뻗고 앞면이 +y. heart 면 밑이 넓은 하트 모양, 아니면 끝이 뾰족한 달걀 모양 */
function leafGeometry(heart) {
  return new ParametricGeometry(
    (u, v, target) => {
      const s = v * 2 - 1;
      // 끝점에서 너비가 0이면 그 줄의 법선이 0이 되어 검게 보이므로 아주 조금 남긴다
      const w = Math.max(0.004, heart ? 0.5 * Math.sin(Math.PI * u) ** 0.55 * (1 - 0.45 * u) : 0.4 * Math.sin(Math.PI * u) ** 0.8 * (1 - 0.3 * u));
      const x = heart ? u - 0.08 : u;
      target.set(x, 0.22 * s * s * w - 0.14 * u * u, s * w);
    },
    14,
    8
  );
}

/** 꼬투리: 길이 1, 붙는 끝이 원점에서 +x 로 뻗는다. fill(0~1)만큼 씨 자리가 불룩하다. from~to 는 둘레 각도(앞쪽 반쪽만 만들 때) */
const POD_SEEDS = [0.2, 0.36, 0.52, 0.68, 0.83];
function podGeometry(fill, from = 0, to = Math.PI * 2) {
  return new ParametricGeometry(
    (u, v, target) => {
      const a = to - v * (to - from); // 이 방향으로 돌아야 면이 바깥을 본다
      const bump = POD_SEEDS.reduce((m, s) => Math.max(m, Math.exp(-(((u - s) / 0.075) ** 2))), 0);
      const prof = Math.max(0.03, Math.sin(Math.PI * Math.min(1, u * 1.02)) ** 0.42);
      const w = 0.062 * prof * (1 + 0.1 * fill * bump);
      const t = 0.03 * prof * (0.75 + 0.55 * fill * bump);
      const cy = -0.06 * Math.sin(Math.PI * u) + 0.05 * smooth(0.86, 1, u);
      target.set(u, cy + w * Math.cos(a), t * Math.sin(a));
    },
    40,
    12
  );
}

/** 끝으로 갈수록 가늘어지는 관 (뿌리) */
function taperedTube(points, r0, r1, radial = 6) {
  const curve = new THREE.CatmullRomCurve3(points);
  const segments = Math.max(8, points.length * 4);
  const g = new THREE.TubeGeometry(curve, segments, 1, radial, false);
  const p = g.attributes.position;
  const center = new THREE.Vector3();
  for (let j = 0; j <= segments; j += 1) {
    const u = j / segments;
    curve.getPointAt(u, center);
    const r = THREE.MathUtils.lerp(r0, r1, u);
    for (let i = 0; i <= radial; i += 1) {
      const k = j * (radial + 1) + i;
      p.setXYZ(k, center.x + (p.getX(k) - center.x) * r, center.y + (p.getY(k) - center.y) * r, center.z + (p.getZ(k) - center.z) * r);
    }
  }
  return { geometry: g, segments, radial };
}

/** 매 프레임 꼭짓점을 고쳐 쓰는 관 (떡잎 아래 줄기 + 줄기). 꼭짓점 수가 정해져 있어 새로 만들지 않는다 */
function createDynamicTube(maxPoints, radial, material) {
  const ring = radial + 1;
  const position = new Float32Array(maxPoints * ring * 3);
  const normal = new Float32Array(maxPoints * ring * 3);
  const color = new Float32Array(maxPoints * ring * 3);
  const index = [];
  for (let i = 0; i < maxPoints - 1; i += 1) {
    for (let j = 0; j < radial; j += 1) {
      const a = i * ring + j;
      const b = (i + 1) * ring + j;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(index);
  for (const [name, array] of [["position", position], ["normal", normal], ["color", color]]) {
    geometry.setAttribute(name, new THREE.BufferAttribute(array, 3).setUsage(THREE.DynamicDrawUsage));
  }
  const mesh = new THREE.Mesh(geometry, material);
  const T = new THREE.Vector3();
  const N = new THREE.Vector3();
  const B = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const c = new THREE.Color();

  return {
    mesh,
    /** points[0..n-1] 을 따라 관을 고친다. radius(i, n), paint(i, n, color) */
    update(points, n, radius, paint) {
      mesh.visible = n >= 2;
      if (n < 2) return;
      for (let i = 0; i < n; i += 1) {
        T.subVectors(points[Math.min(n - 1, i + 1)], points[Math.max(0, i - 1)]).normalize();
        if (i === 0) N.set(0, 0, 1);
        N.sub(tmp.copy(T).multiplyScalar(N.dot(T))); // 앞 고리의 방향을 이어받아 관이 꼬이지 않게 한다
        if (N.lengthSq() < 1e-8) N.set(1, 0, 0).sub(tmp.copy(T).multiplyScalar(T.x));
        N.normalize();
        B.crossVectors(T, N);
        const r = radius(i, n);
        paint(i, n, c);
        const p = points[i];
        for (let j = 0; j <= radial; j += 1) {
          const a = (j / radial) * Math.PI * 2;
          const cos = -Math.cos(a);
          const sin = Math.sin(a);
          const nx = cos * N.x + sin * B.x;
          const ny = cos * N.y + sin * B.y;
          const nz = cos * N.z + sin * B.z;
          const k = (i * ring + j) * 3;
          normal[k] = nx;
          normal[k + 1] = ny;
          normal[k + 2] = nz;
          position[k] = p.x + nx * r;
          position[k + 1] = p.y + ny * r;
          position[k + 2] = p.z + nz * r;
          color[k] = c.r;
          color[k + 1] = c.g;
          color[k + 2] = c.b;
        }
      }
      geometry.setDrawRange(0, (n - 1) * radial * 6);
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.normal.needsUpdate = true;
      geometry.attributes.color.needsUpdate = true;
      geometry.computeBoundingSphere(); // 누르기(레이캐스트)가 지금 모양을 따르게
    },
  };
}

/** 뿌리 길: 원뿌리 하나와 곁뿌리·잔뿌리. 모두 유리에 붙은 면(z≈PLANE_Z) 위에서 아래로 휘어 자란다 */
function rootPlan(seed) {
  const random = seededRandom(seed);
  const bottom = -SOIL_H + 0.06;
  const wall = BOX_W - 0.06;
  const roots = [];
  const main = [JOINT.clone()];
  const mainLen = JOINT.y - bottom;
  let x = JOINT.x;
  for (let i = 1; i <= 16; i += 1) {
    x += (random() - 0.5) * 0.045;
    main.push(new THREE.Vector3(x, JOINT.y - (mainLen * i) / 16, PLANE_Z + (random() - 0.5) * 0.02));
  }
  roots.push({ points: main, length: mainLen, r0: 0.017, r1: 0.006, born: BEAN_DAYS.root, rate: 0, main: true });
  const mainCurve = new THREE.CatmullRomCurve3(main);
  /** 원뿌리 끝이 cm 만큼 자라는 날 */
  const reachDay = (cm) => {
    let d = BEAN_DAYS.root;
    while (rootLength(d, ROOT_MAX_CM) < cm && d < 40) d += 0.05;
    return d;
  };

  for (let k = 0; k < 12; k += 1) {
    const depth = 0.05 + k * 0.11 + random() * 0.03;
    const start = mainCurve.getPointAt(Math.min(0.97, depth / mainLen));
    const side = k % 2 ? 1 : -1;
    let angle = 1.25 - k * 0.04 + (random() - 0.5) * 0.2; // 위쪽 곁뿌리일수록 옆으로 뻗는다
    const length = (0.78 - k * 0.04) * (0.8 + random() * 0.4);
    const pts = [start.clone()];
    const step = length / 10;
    const p = start.clone();
    for (let i = 0; i < 10; i += 1) {
      p.x += side * Math.sin(angle) * step;
      p.y -= Math.cos(angle) * step;
      p.z = PLANE_Z + (random() - 0.5) * 0.03;
      if (Math.abs(p.x) > wall) {
        p.x = Math.sign(p.x) * wall;
        angle *= 0.5; // 벽에 닿으면 아래로 꺾인다
      }
      p.y = Math.max(p.y, bottom);
      angle = Math.max(0.15, angle - 0.08 - random() * 0.04); // 중력 쪽으로 천천히 휜다
      pts.push(p.clone());
    }
    const born = Math.max(5.2, reachDay(depth * 10 + 1.5) + 1.2) + random() * 0.6;
    roots.push({ points: pts, length, r0: 0.009, r1: 0.004, born, rate: 0.12 });
    // 잔뿌리
    if (k < 9) {
      const lateral = new THREE.CatmullRomCurve3(pts);
      for (const t of [0.3, 0.62]) {
        const from = lateral.getPointAt(t);
        const s = random() < 0.5 ? -1 : 1;
        const len = 0.07 + random() * 0.12;
        const tip = from.clone().add(new THREE.Vector3(s * len * 0.6, -len * 0.8, (random() - 0.5) * 0.02));
        const mid = from.clone().lerp(tip, 0.5).add(new THREE.Vector3(s * 0.015, 0.01, 0));
        roots.push({ points: [from, mid, tip], length: len, r0: 0.005, r1: 0.0025, born: born + (t * length) / 0.12 + 2.5, rate: 0.05 });
      }
    }
  }
  return roots;
}

/* ---------------- 강낭콩 한 포기 ---------------- */

const Y_AXIS = new THREE.Vector3(0, 1, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const COT_AZ = 0.35; // 떡잎이 벌어지는 방향 (y축 둘레 각도, 0이면 좌우)
const LEAF_FACE = new THREE.Vector3(-0.14, 0.82, 0.56).normalize();
const STEM_DIR = new THREE.Vector3(-0.09, 1, -0.11); // 빛이 오는 왼쪽 앞으로 살짝, 상자 가운데 쪽으로 살짝 기운다
const LEAF_GREEN = new THREE.Color(0x3f9a2c);
const LEAF_OLD = new THREE.Color(0xc8a845);
const POD_GREEN = new THREE.Color(0x5ea83a);
const POD_DRY = new THREE.Color(0xd9b77a);
const COT_PALE = new THREE.Color(0xf3e4b4);
const COT_GREEN = new THREE.Color(0x8fbf48);
const COT_OLD = new THREE.Color(0xd9b84e);
const COT_ETIOLATED = new THREE.Color(0xf4e58e);
const UNDER = new THREE.Color(0xf2ead2); // 흙 속 줄기는 희다
const STEM_GREEN = new THREE.Color(0x76b043);
const STEM_PALE = new THREE.Color(0xf0e39a);
const HOOK_RED = new THREE.Color(0xb8654a);

/** mode: "grow"(물·빛 모두), "dark"(빛 가림), "dry"(물 없음) */
function createBean(mode, shared) {
  const group = new THREE.Group();
  const conditions = mode === "dry" ? { water: false } : mode === "dark" ? { light: false } : {};
  const parts = { coat: null, shoot: null, roots: [], cotyledons: [], leaves: [], flowers: [] };

  // 씨 껍질
  const coat = new THREE.Mesh(shared.kidney, shared.coatMaterial);
  coat.position.copy(SEED);
  coat.scale.setScalar(SEED_LEN * 1.06);
  coat.castShadow = true;
  const hilum = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshStandardMaterial({ color: 0xf6efe0, roughness: 0.6 }));
  hilum.scale.set(0.2, 0.06, 0.14);
  hilum.position.set(0.02, -0.34, 0.12);
  coat.add(hilum);
  coat.userData.body = mode === "dry" ? BODIES.dry : BODIES.seed;
  group.add(coat);
  parts.coat = coat;

  const anchors = {
    seed: SEED.clone(),
    root: new THREE.Vector3(),
    hook: new THREE.Vector3(),
    node: new THREE.Vector3(),
    leaf: new THREE.Vector3(),
    stem: new THREE.Vector3(),
    flower: new THREE.Vector3(),
    pod: new THREE.Vector3(),
    tip: new THREE.Vector3(),
  };
  const result = { group, parts, anchors, conditions, height: 0, cotyledonsUp: false, update: () => {} };
  if (mode === "dry") return result;

  /* 뿌리 */
  const rootMaterial = new THREE.MeshStandardMaterial({ color: 0xf6eedb, roughness: 0.55, emissive: 0x3a3020, emissiveIntensity: 0.35 });
  for (const plan of rootPlan(mode === "dark" ? 77 : 41)) {
    const { geometry, segments, radial } = taperedTube(plan.points, plan.r0, plan.r1, plan.main ? 7 : 5);
    const mesh = new THREE.Mesh(geometry, rootMaterial);
    mesh.userData.body = mode === "dark" ? BODIES.dark : BODIES.root;
    group.add(mesh);
    parts.roots.push({ ...plan, mesh, segments, radial, curve: plan.main ? new THREE.CatmullRomCurve3(plan.points) : null });
  }

  /* 떡잎 아래 줄기 + 줄기 */
  const shootMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
  const shoot = createDynamicTube(80, 9, shootMaterial);
  shoot.mesh.castShadow = true;
  shoot.mesh.userData.body = mode === "dark" ? BODIES.dark : BODIES.stem;
  group.add(shoot.mesh);
  parts.shoot = shoot.mesh;
  const tipBud = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshStandardMaterial({ color: 0x9ccf5a, roughness: 0.5 }));
  group.add(tipBud);
  const spine = Array.from({ length: 80 }, () => new THREE.Vector3());
  let spineCount = 0;
  let stemFrom = 0; // spine 에서 떡잎 위 줄기가 시작하는 번호

  /* 떡잎 두 장 */
  const cotPair = new THREE.Group();
  group.add(cotPair);
  const cotMaterial = new THREE.MeshStandardMaterial({ color: COT_PALE, roughness: 0.45 });
  for (let k = 0; k < 2; k += 1) {
    const cot = new THREE.Mesh(shared.cotyledon, cotMaterial);
    cot.castShadow = true;
    cot.userData.body = mode === "dark" ? BODIES.dark : BODIES.cotyledon;
    cotPair.add(cot);
    const touch = addTouchTarget(cot, 0.55); // 떡잎 길이 1 기준 반지름 (작은 떡잎도 손가락으로 누르기 쉽게)
    touch.position.x = 0.5;
    parts.cotyledons.push({ mesh: cot, touch });
  }

  /* 잎 · 꽃 · 꼬투리 (빛을 받는 포기만) */
  const leafMaterial = new THREE.MeshStandardMaterial({ color: LEAF_GREEN, map: shared.leafMap, roughness: 0.62, side: THREE.DoubleSide, emissive: 0x0e2608, emissiveIntensity: 0.45 });
  const petioleMaterial = new THREE.MeshStandardMaterial({ color: 0x6fae44, roughness: 0.55 });
  const podMaterial = new THREE.MeshStandardMaterial({ color: POD_GREEN, roughness: 0.48 });
  const podInside = new THREE.MeshStandardMaterial({ color: 0xf4f0d6, roughness: 0.7, side: THREE.BackSide });
  const petalMaterial = new THREE.MeshStandardMaterial({ color: 0xfbe4f4, roughness: 0.5, emissive: 0x3a1a34, emissiveIntensity: 0.3 });
  const petalTint = new THREE.MeshStandardMaterial({ color: 0xd98fd8, roughness: 0.5 });
  const calyxMaterial = new THREE.MeshStandardMaterial({ color: 0x6aa63e, roughness: 0.6 });
  const greenSeedMaterial = new THREE.MeshStandardMaterial({ color: 0xa6d672, roughness: 0.4 });

  if (mode === "grow") {
    const petiole = new THREE.CylinderGeometry(1, 1.15, 1, 7).translate(0, 0.5, 0);
    NODES_CM.forEach((cm, k) => {
      const heart = k === 0;
      const big = heart ? 1 : [1, 1, 1.04, 1.04, 0.95, 0.85, 0.7][k];
      const twins = heart ? [COT_AZ + Math.PI / 2, COT_AZ - Math.PI / 2] : [COT_AZ + k * Math.PI + (k % 2 ? 0.35 : -0.35)]; // 첫 본잎은 떡잎과 엇갈리게
      twins.forEach((az) => {
        const unit = new THREE.Group();
        unit.rotation.y = az;
        const stalk = new THREE.Mesh(petiole, petioleMaterial);
        const stalkLength = heart ? 0.24 : 0.62 * big;
        stalk.scale.set(heart ? 0.009 : 0.011, stalkLength, heart ? 0.009 : 0.011);
        stalk.castShadow = true;
        unit.add(stalk);
        const head = new THREE.Group();
        unit.add(head);
        const blades = [];
        const addBlade = (geometry, len, yaw, x) => {
          const holder = new THREE.Group();
          holder.rotation.y = yaw;
          holder.position.x = x;
          const blade = new THREE.Mesh(geometry, leafMaterial);
          blade.scale.setScalar(len);
          blade.castShadow = true;
          blade.userData.body = BODIES.leaf;
          holder.add(blade);
          head.add(holder);
          // 다 자란 잎몸은 잎맥이 바깥을 향한 채 앞면이 햇빛과 보는 사람 쪽(LEAF_FACE)으로 기운다
          const face = LEAF_FACE.clone().applyAxisAngle(Y_AXIS, -(az + yaw));
          const midrib = new THREE.Vector3(Math.cos(0.15), -Math.sin(0.15), 0);
          face.sub(midrib.clone().multiplyScalar(face.dot(midrib))).normalize();
          const mature = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(midrib, face, midrib.clone().cross(face)));
          const young = new THREE.Quaternion().setFromAxisAngle(Z_AXIS, 1.1); // 갓 나온 잎은 접힌 채 위로 서 있다
          blades.push({ holder, blade, len, mature, young });
        };
        if (heart) addBlade(shared.heartLeaf, 0.72, 0, 0);
        else {
          addBlade(shared.leaflet, 1.05 * big, 0, 0.15 * big);
          addBlade(shared.leaflet, 0.9 * big, 1.25, 0.02);
          addBlade(shared.leaflet, 0.9 * big, -1.25, 0.02);
        }
        group.add(unit);
        parts.leaves.push({ k, unit, stalk, stalkLength, head, blades, born: leafBirthDay(k), cm });
      });
    });

    // 꽃과 꼬투리: 가운데 마디 세 곳의 잎겨드랑이에서 꽃대가 앞쪽으로 나와 두 송이씩 핀다
    const pedicel = new THREE.CylinderGeometry(0.006, 0.007, 1, 6).translate(0, 0.5, 0);
    const petalGeometry = new THREE.SphereGeometry(1, 16, 12);
    let n = 0;
    [2, 3, 4].forEach((k, r) => {
      const az = -Math.PI / 2 + (r % 2 ? 0.75 : -0.65); // 앞쪽 왼·오른쪽으로 번갈아
      for (let f = 0; f < 2; f += 1) {
        const i = n;
        n += 1;
        const hero = k === 2 && f === 0; // 맨 앞에서 다 여물면 열려 새 씨를 보여 줄 꼬투리
        const spray = new THREE.Group();
        spray.rotation.y = az + (f ? 0.35 : -0.2);
        const stalk = new THREE.Mesh(pedicel, petioleMaterial);
        const reach = 0.28 + f * 0.1;
        stalk.scale.y = reach;
        stalk.rotation.z = -1.2 - f * 0.25; // 잎겨드랑이에서 바깥쪽으로
        spray.add(stalk);
        const at = new THREE.Vector3(0, reach, 0).applyEuler(stalk.rotation);

        // 꽃: 위로 선 기꽃잎(가장 큰 꽃잎), 양옆 날개꽃잎, 가운데 용골꽃잎, 초록 꽃받침
        const flower = new THREE.Group();
        flower.position.copy(at);
        const banner = new THREE.Mesh(petalGeometry, petalMaterial);
        banner.scale.set(0.012, 0.055, 0.05);
        banner.position.set(0.0, 0.03, 0);
        banner.rotation.z = 0.35;
        const wingL = new THREE.Mesh(petalGeometry, petalTint);
        wingL.scale.set(0.035, 0.022, 0.018);
        wingL.position.set(0.03, -0.005, 0.022);
        const wingR = wingL.clone();
        wingR.position.z = -0.022;
        const keel = new THREE.Mesh(petalGeometry, petalMaterial);
        keel.scale.set(0.03, 0.014, 0.012);
        keel.position.set(0.04, -0.012, 0);
        keel.rotation.z = -0.5;
        const calyx = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.03, 8).rotateZ(Math.PI / 2), calyxMaterial);
        calyx.position.x = -0.01;
        flower.add(banner, wingL, wingR, keel, calyx);
        flower.children.forEach((m) => (m.userData.body = BODIES.flower));
        flower.userData.body = BODIES.flower;
        const flowerTouch = addTouchTarget(flower, 0.08); // 작은 꽃도 손가락으로 누르기 쉽게
        spray.add(flower);

        // 꼬투리: 꽃이 진 자리에서 아래로 늘어진다
        const pod = new THREE.Group();
        pod.position.copy(at);
        const hang = new THREE.Vector3(0.45 + f * 0.25, -1, 0.1).normalize();
        const front = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), -spray.rotation.y); // 화면 앞쪽을 꽃대 좌표로
        const zAxis = front.clone().sub(hang.clone().multiplyScalar(front.dot(hang))).normalize();
        pod.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(hang, zAxis.clone().cross(hang), zAxis));
        const podSize = new THREE.Group();
        pod.add(podSize);
        const record = { k, spray, flower, flowerTouch, pod, podSize, hero, i, valves: null, seeds: [] };
        if (hero) {
          const back = new THREE.Mesh(shared.podBack, podMaterial);
          const frontValve = new THREE.Mesh(shared.podFront, podMaterial);
          const frontInside = new THREE.Mesh(shared.podFront, podInside);
          const hinge = new THREE.Group();
          hinge.position.y = 0.05;
          frontValve.position.y = frontInside.position.y = -0.05;
          hinge.add(frontValve, frontInside);
          const backInside = new THREE.Mesh(shared.podBack, podInside);
          podSize.add(back, backInside, hinge);
          for (const s of POD_SEEDS) {
            const seed = new THREE.Mesh(shared.kidney, greenSeedMaterial);
            seed.position.set(s, -0.06 * Math.sin(Math.PI * s), 0);
            podSize.add(seed);
            record.seeds.push(seed);
          }
          [back, frontValve].forEach((m) => {
            m.castShadow = true;
            m.userData.body = BODIES.pod;
          });
          record.valves = { hinge, front: frontValve, back };
        } else {
          const body = new THREE.Mesh(shared.pod, podMaterial);
          body.morphTargetInfluences = [0];
          body.castShadow = true;
          body.userData.body = BODIES.pod;
          podSize.add(body);
          record.body = body;
        }
        spray.add(pod);
        group.add(spray);
        parts.flowers.push(record);
      }
    });
  }

  /* ---- 날마다 모양 고치기 ---- */
  const tangent = new THREE.Vector3();
  const pairX = new THREE.Vector3();
  const pairY = new THREE.Vector3();
  const pairZ = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  const droopQ = new THREE.Quaternion();
  const tmp = new THREE.Vector3();
  const stemDirN = STEM_DIR.clone().normalize();
  const nodePos = new THREE.Vector3();
  const color = new THREE.Color();
  let wilt = 0;
  let stemLen = 0; // 떡잎 위 줄기 길이 (칸)

  /** 시든 싹은 땅 위 부분이 옆으로 고개를 떨군다 */
  const droop = (p) => {
    if (wilt <= 0 || p.y <= 0) return;
    const h = p.y;
    p.x -= wilt * h * h * 0.55;
    p.y -= wilt * h * h * 0.22;
  };

  const push = (x, y, z) => {
    const last = spine[spineCount - 1];
    if (spineCount > 0 && Math.abs(last.x - x) + Math.abs(last.y - y) + Math.abs(last.z - z) < 1e-4) return;
    spine[spineCount].set(x, y, z);
    spineCount += 1;
  };

  /** 날수 → 떡잎 아래 줄기(하배축) 모양.
     ① 고리(∩)를 만들며 흙을 뚫고 ② 고리째 떡잎을 흙 밖으로 끌어 올린 뒤 ③ 고리를 펴서 떡잎을 세운다 */
  function hypocotyl(day) {
    const rise = smooth(BEAN_DAYS.hook, 6.3, day);
    const pull = smooth(6.3, 7.6, day);
    const straight = smooth(7.6, BEAN_DAYS.open, day);
    const arc = Math.PI * HOOK_R;
    let upLeg = 0.32 * rise + 0.3 * pull;
    const downLeg = 0.32 * rise - 0.28 * pull;
    let theta = Math.PI;
    if (mode === "grow") {
      theta = Math.PI * (1 - straight);
      upLeg += 0.08 * smooth(BEAN_DAYS.open, 13, day);
    } else {
      theta = Math.PI * (1 - 0.3 * straight); // 깜깜하면 고리를 다 펴지 않는다
      upLeg += 0.9 * smooth(7.6, 16, day); // 빛을 찾아 길쭉하게
    }
    spineCount = 0;
    for (let i = 0; i <= 10; i += 1) push(JOINT.x, JOINT.y + (upLeg * i) / 10, PLANE_Z);
    const top = JOINT.y + upLeg;
    if (theta < 1e-3) {
      for (let i = 1; i <= 8; i += 1) push(JOINT.x, top + (arc * i) / 8, PLANE_Z);
      tangent.set(0, 1, 0);
    } else {
      const rr = arc / theta;
      for (let i = 1; i <= 14; i += 1) {
        const phi = (theta * i) / 14;
        push(JOINT.x - rr + rr * Math.cos(phi), top + rr * Math.sin(phi), PLANE_Z);
      }
      tangent.set(-Math.sin(theta), Math.cos(theta), 0);
    }
    anchors.hook.copy(spine[Math.max(0, spineCount - 8)]);
    const end = spine[spineCount - 1];
    const ex = end.x;
    const ey = end.y;
    for (let i = 1; i <= 8; i += 1) push(ex + (tangent.x * downLeg * i) / 8, ey + (tangent.y * downLeg * i) / 8, PLANE_Z);
    // 떡잎 방향: 씨 속에서는 가로(-x), 끌려 올라갈 때는 아래로 매달리고, 고리가 펴지면 줄기 끝을 따라 위로
    const pairAngle = straight > 0 ? theta + Math.PI / 2 : Math.PI + (Math.PI / 2) * pull;
    return { theta, open: smooth(BEAN_DAYS.open - 0.1, BEAN_DAYS.open + 1.1, day), straight, pairAngle };
  }

  result.update = (day) => {
    const food = cotyledonFood(day, conditions);
    const swell = seedSwell(day, conditions);
    wilt = mode === "dark" ? 1.1 * smooth(17, 26, day) : 0;

    // 씨 껍질: 부풀었다가, 떡잎이 빠져나오면 갈라져 벗겨진 채 흙 속에 남아 쪼그라든다
    const left = smooth(6.5, 13, day);
    coat.scale.setScalar(SEED_LEN * swell * 1.06 * (1 - 0.35 * left));
    coat.scale.y *= 1 - 0.5 * left;
    coat.visible = left < 0.98;

    // 뿌리: 원뿌리가 먼저, 곁뿌리·잔뿌리는 나중에. 빛 없는 싹은 양분이 바닥나면 더 자라지 못한다
    const rootDay = mode === "dark" ? Math.min(day, 17) : day;
    for (const root of parts.roots) {
      const shown = root.main ? rootLength(rootDay, ROOT_MAX_CM) / 10 / root.length : clamp01(((rootDay - root.born) * root.rate) / root.length);
      const segs = Math.round(shown * root.segments);
      root.mesh.visible = segs > 0;
      root.mesh.geometry.setDrawRange(0, segs * root.radial * 6);
      if (root.main && segs > 0) root.curve.getPointAt(Math.min(1, shown * 0.55), anchors.root);
    }

    // 떡잎 아래 줄기와 줄기
    const sprouted = day >= BEAN_DAYS.root;
    const { open, straight, pairAngle } = hypocotyl(day);
    for (let i = 0; i < spineCount; i += 1) droop(spine[i]);
    nodePos.copy(spine[spineCount - 1]);
    stemFrom = spineCount;
    stemLen = mode === "grow" ? stemLength(day) / 10 : 0;
    if (stemLen > 0.005) {
      const n = Math.max(2, Math.ceil(stemLen / 0.12));
      for (let i = 1; i <= n; i += 1) {
        const s = (stemLen * i) / n;
        push(nodePos.x + stemDirN.x * s, nodePos.y + stemDirN.y * s + 0.004 * Math.sin(s * 9), nodePos.z + stemDirN.z * s);
      }
    }
    const tip = spine[spineCount - 1];
    anchors.tip.copy(tip);
    anchors.node.copy(nodePos);
    result.cotyledonsUp = nodePos.y > 0.03; // 떡잎이 흙 위로 올라왔는지
    shoot.update(spine, sprouted ? spineCount : 0, stemRadius, stemPaint);
    shoot.mesh.visible = sprouted && day >= BEAN_DAYS.root + 0.3;
    tipBud.visible = shoot.mesh.visible && stemLen > 0.01;
    tipBud.position.copy(tip);
    tipBud.scale.setScalar(0.014);

    // 떡잎: 처음엔 씨 속에 가로로 누웠다가, 고리가 펴지면 위를 보며 벌어진다
    const twist = mode === "grow" ? straight : 0.3 * straight;
    pairX.set(Math.cos(pairAngle), Math.sin(pairAngle), 0);
    if (wilt > 0) pairX.lerp(tmp.set(-0.6, -1, 0).normalize(), wilt * 0.6).normalize();
    const az = -Math.PI / 2 + (Math.PI / 2 + COT_AZ) * twist; // 씨 속에서는 앞뒤로 포개져 있다가, 펴지면 좌우로 벌어진다
    pairY.set(Math.cos(az), 0, -Math.sin(az));
    pairY.sub(tmp.copy(pairX).multiplyScalar(pairY.dot(pairX))).normalize();
    pairZ.crossVectors(pairX, pairY);
    basis.makeBasis(pairX, pairY, pairZ);
    cotPair.quaternion.setFromRotationMatrix(basis);
    cotPair.position.copy(nodePos);
    const drop = mode === "grow" ? smooth(BEAN_DAYS.cotyledonDrop - 1.5, BEAN_DAYS.cotyledonDrop + 1.5, day) : 0;
    const gone = mode === "grow" ? smooth(BEAN_DAYS.cotyledonDrop + 1, BEAN_DAYS.cotyledonDrop + 4, day) : 0;
    const spread = mode === "grow" ? 1.05 * open + 1.3 * drop : 0.06 * open;
    const len = 0.19 * (swell / 1.3) * (0.55 + 0.45 * food) * (1 - gone);
    parts.cotyledons.forEach(({ mesh }, k) => {
      mesh.scale.set(len, len * (0.7 + 0.3 * food), len * (0.75 + 0.25 * food));
      if (k === 0) mesh.rotation.set(0, 0, spread);
      else mesh.rotation.set(Math.PI, 0, spread);
      mesh.visible = len > 0.004 && day >= BEAN_DAYS.root;
    });
    // 빛을 받으면 초록, 양분을 내주면 누렇게, 빛이 없으면 노란 채로
    if (mode === "grow") color.copy(COT_PALE).lerp(COT_GREEN, smooth(7, 11, day)).lerp(COT_OLD, smooth(0.45, 0.05, food) * smooth(10, 14, day));
    else color.copy(COT_PALE).lerp(COT_ETIOLATED, smooth(6, 9, day)).lerp(COT_OLD, wilt * 0.8);
    cotMaterial.color.copy(color);
    parts.cotyledons[0].mesh.updateWorldMatrix(true, false);
    parts.cotyledons[0].mesh.localToWorld(anchors.node.set(0.8, 0.4, 0)); // 이름표는 한쪽 떡잎 끝에

    // 잎: 마디가 끝눈에 있을 때 나와서, 줄기가 자라면 그 자리에 남는다
    const old = smooth(BEAN_DAYS.ripe - 4, BEAN_DAYS.end, day);
    leafMaterial.color.copy(LEAF_GREEN).lerp(LEAF_OLD, old);
    for (const leaf of parts.leaves) {
      const g = smooth(leaf.born, leaf.born + 9, day);
      leaf.unit.visible = day >= leaf.born;
      if (!leaf.unit.visible) continue;
      const at = Math.min(leaf.cm / 10, stemLen);
      leaf.unit.position.set(nodePos.x + stemDirN.x * at, nodePos.y + stemDirN.y * at, nodePos.z + stemDirN.z * at);
      const scale = 0.12 + 0.88 * g;
      leaf.unit.scale.setScalar(scale);
      const lean = THREE.MathUtils.lerp(0.15, leaf.k === 0 ? 1.15 : 0.85, g) + old * 0.5; // 어린 잎은 위로 서 있다가 옆으로 눕는다
      leaf.stalk.rotation.z = -lean;
      leaf.head.position.set(Math.sin(lean) * leaf.stalkLength, Math.cos(lean) * leaf.stalkLength, 0);
      droopQ.setFromAxisAngle(Z_AXIS, -old * 0.9); // 늙은 잎은 축 처진다
      for (const b of leaf.blades) {
        b.blade.quaternion.slerpQuaternions(b.young, b.mature, g).premultiply(droopQ); // 접혀 서 있던 잎몸이 펼쳐진다
        b.blade.scale.set(b.len, b.len, b.len * (0.3 + 0.7 * g));
      }
    }
    if (parts.leaves.length) parts.leaves[0].unit.localToWorld(anchors.leaf.set(0.45, 0.25, 0));
    tmp.copy(stemDirN).multiplyScalar(stemLen * 0.55);
    anchors.stem.copy(nodePos).add(tmp);

    // 꽃 → 꼬투리 → 마른 꼬투리
    for (const f of parts.flowers) {
      const node = Math.min(NODES_CM[f.k] / 10, stemLen);
      f.spray.position.set(nodePos.x + stemDirN.x * node, nodePos.y + stemDirN.y * node, nodePos.z + stemDirN.z * node);
      const t0 = BEAN_DAYS.flower + f.i * 0.7;
      const bud = smooth(t0 - 5, t0 - 1, day);
      const bloom = smooth(t0 - 1, t0 + 1.5, day);
      const wither = smooth(t0 + 5, t0 + 8, day);
      f.spray.visible = bud > 0;
      f.flower.visible = bud > 0 && wither < 1;
      f.flower.scale.setScalar(1.5 * (0.35 + 0.65 * bloom) * (1 - 0.6 * wither)); // 잘 보이게 실제(1~1.5cm)보다 조금 크게
      const start = t0 + 6.5;
      const grow = smooth(start, start + 11, day);
      const fill = smooth(start + 9, start + 24, day);
      const dry = smooth(BEAN_DAYS.ripe - 4, BEAN_DAYS.ripe + 6, day);
      f.pod.visible = grow > 0;
      const podLen = 0.03 + 1.05 * grow * (1 - 0.06 * dry);
      f.podSize.scale.set(podLen, 0.4 + 0.6 * grow, 0.4 + 0.6 * grow);
      if (f.body) f.body.morphTargetInfluences[0] = fill * (1 - 0.3 * dry);
      if (f.hero) {
        const opened = smooth(BEAN_DAYS.ripe + 1, BEAN_DAYS.ripe + 5, day);
        f.valves.hinge.rotation.x = -1.9 * opened;
        f.seeds.forEach((s) => {
          s.scale.setScalar(0.068 * fill + 0.001);
          s.scale.x *= 1.1;
          s.material = dry > 0.5 ? shared.coatMaterial : greenSeedMaterial;
        });
        f.pod.getWorldPosition(anchors.pod);
        tmp.set(0.55 * podLen, -0.05, 0).applyQuaternion(f.pod.quaternion);
        anchors.pod.add(tmp);
      }
      if (f.i === 0) f.flower.getWorldPosition(anchors.flower);
    }
    podMaterial.color.copy(POD_GREEN).lerp(POD_DRY, smooth(BEAN_DAYS.ripe - 4, BEAN_DAYS.ripe + 6, day));

    result.height = Math.max(0, tip.y) * 10;
    result.food = food;
  };

  /** 떡잎 아래 줄기는 굵고, 떡잎 위 줄기는 끝으로 갈수록 가늘어진다. 시간이 지나면 밑동이 굵어진다 */
  function stemRadius(i, n) {
    if (i < stemFrom) return mode === "dark" ? 0.013 : 0.019 + 0.006 * smooth(0.5, 3, stemLen);
    const u = (i - stemFrom + 1) / Math.max(1, n - stemFrom);
    return THREE.MathUtils.lerp(0.019 + 0.006 * smooth(0.5, 3, stemLen), 0.01, u);
  }

  /** 흙 속은 희고, 흙 위로 나오면 초록. 갓 나온 고리는 붉은 기가 돈다 */
  function stemPaint(i, n, c) {
    const p = spine[i];
    const above = smooth(-0.04, 0.06, p.y);
    c.copy(UNDER).lerp(mode === "dark" ? STEM_PALE : STEM_GREEN, above);
    if (mode === "grow" && i < stemFrom) c.lerp(HOOK_RED, above * 0.35 * smooth(0.4, 1.2, p.y + 0.6));
    if (wilt > 0) c.lerp(COT_OLD, wilt * above * 0.6);
  }

  return result;
}

/* ---------------- 상자 · 탁자 · 정원 ---------------- */

/** 앞쪽이 유리인 관찰 상자. 흙 윗면이 원점 높이(y=0) */
function createPlanter(shared, dry) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: shared.wood, color: 0xffffff, roughness: 0.7 });
  const soilColor = dry ? 0xf4e2c6 : 0x947860; // 마른 흙은 허옇다
  const soilMaterial = new THREE.MeshStandardMaterial({ map: shared.soil, color: soilColor, roughness: 0.95 });
  // 흙 덩어리 (앞면이 유리 너머로 보이는 단면)
  const depth = SOIL_FACE + BOX_D;
  const soil = new THREE.Mesh(new THREE.BoxGeometry(BOX_W * 2, SOIL_H, depth), soilMaterial);
  soil.position.set(0, -SOIL_H / 2, SOIL_FACE - depth / 2);
  soil.receiveShadow = true;
  g.add(soil);
  // 흙 윗면: 울퉁불퉁한 흙 알갱이. 그림자를 드리우지 않아 흙 속 단면이 어둡지 않다
  const top = new THREE.PlaneGeometry(BOX_W * 2, BOX_D * 2, 34, 22).rotateX(-Math.PI / 2);
  const p = top.attributes.position;
  const noise = tileNoise(dry ? 331 : 333, 16);
  for (let i = 0; i < p.count; i += 1) p.setY(i, (fbm(noise, p.getX(i) * 6 + 8, p.getZ(i) * 6 + 8, 3) - 0.5) * 0.035);
  top.computeVertexNormals();
  const topSoil = new THREE.Mesh(top, new THREE.MeshStandardMaterial({ map: shared.soil, color: dry ? 0xf6e6cc : 0x7a624c, roughness: 1 }));
  topSoil.receiveShadow = true;
  g.add(topSoil);
  // 나무 틀: 양옆·뒤·바닥, 앞쪽 유리 테두리
  const rim = 0.12;
  const t = 0.06;
  const h = SOIL_H + rim;
  const panel = (w, hh, d, x, y, z) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(w, hh, d, 2, 0.012), wood);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    g.add(m);
    return m;
  };
  panel(t, h + 0.08, BOX_D * 2 + t * 2, -BOX_W - t / 2, -SOIL_H + h / 2 - 0.08, 0);
  panel(t, h + 0.08, BOX_D * 2 + t * 2, BOX_W + t / 2, -SOIL_H + h / 2 - 0.08, 0);
  panel(BOX_W * 2, h, t, 0, -SOIL_H + h / 2, -BOX_D - t / 2).castShadow = true;
  panel(BOX_W * 2 + t * 2, 0.08, BOX_D * 2 + t * 2, 0, -SOIL_H - 0.04, 0);
  panel(BOX_W * 2, 0.05, 0.05, 0, rim - 0.025, BOX_D + 0.03); // 유리 위 테두리
  panel(BOX_W * 2, 0.05, 0.05, 0, -SOIL_H + 0.025, BOX_D + 0.03);
  // 유리: 거의 투명하고, 주변 빛만 살짝 비친다
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(BOX_W * 2, h),
    new THREE.MeshStandardMaterial({ color: 0xe8f6ff, transparent: true, opacity: 0.1, roughness: 0.04, metalness: 0.2, envMapIntensity: 2.2, depthWrite: false })
  );
  glass.position.set(0, -SOIL_H + h / 2, BOX_D + 0.005);
  glass.renderOrder = 3;
  g.add(glass);
  // 유리에 비친 창 빛 (사선 띠)
  const streak = new THREE.Mesh(
    new THREE.PlaneGeometry(0.22, h * 1.25),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, depthWrite: false })
  );
  streak.position.set(BOX_W * 0.45, -SOIL_H + h / 2, BOX_D + 0.01);
  streak.rotation.z = -0.5;
  streak.renderOrder = 4;
  g.add(streak);
  return g;
}

/** 물뿌리개 (상자 옆 장식) */
function createWateringCan() {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x4fb3a6, metalness: 0.55, roughness: 0.32 });
  const body = new THREE.Mesh(
    new THREE.LatheGeometry([[0, 0], [0.62, 0], [0.66, 0.06], [0.62, 1.05], [0.5, 1.2], [0, 1.22]].map(([r, y]) => new THREE.Vector2(r, y)), 40),
    metal
  );
  body.castShadow = body.receiveShadow = true;
  const spoutCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0.45, 0.25, 0), new THREE.Vector3(0.95, 0.75, 0), new THREE.Vector3(1.45, 1.35, 0)]);
  const spout = new THREE.Mesh(new THREE.TubeGeometry(spoutCurve, 20, 0.07, 10), metal);
  const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.09, 0.18, 20), metal);
  rose.position.set(1.5, 1.42, 0);
  rose.rotation.z = -0.7;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.05, 10, 32, Math.PI * 1.1), metal);
  handle.position.set(-0.2, 1.05, 0);
  handle.rotation.z = 0.5;
  [spout, rose, handle].forEach((m) => (m.castShadow = true));
  g.add(body, spout, rose, handle);
  return g;
}

/** 정원 배경: 풀밭과 흐릿한 덤불 */
function createGarden() {
  const g = new THREE.Group();
  const grass = new THREE.Mesh(new THREE.CircleGeometry(160, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x7fae56, roughness: 1 }));
  grass.position.y = -9.5;
  g.add(grass);
  const random = seededRandom(57);
  const spots = [];
  while (spots.length < 46) {
    const a = Math.PI * (0.15 + random() * 0.7);
    const d = 18 + random() * 40;
    spots.push([Math.cos(a) * d * 1.4, -9.5, -Math.sin(a) * d, 2.5 + random() * 3.5, random()]);
  }
  const bush = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshStandardMaterial({ roughness: 0.9 }), spots.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  const c = new THREE.Color();
  spots.forEach(([x, y, z, r, tint], i) => {
    bush.setMatrixAt(i, m.compose(v.set(x, y + r * 0.5, z), q, s.set(r * 1.3, r, r)));
    bush.setColorAt(i, c.setHSL(0.25 + tint * 0.08, 0.45, 0.32 + tint * 0.12));
  });
  g.add(bush);
  return g;
}

/* ---------------- 장면 ---------------- */

/** 날수별 카메라 자리 [날, 중심 x, 중심 y, 거리]: 처음엔 흙 속 씨를 가까이, 자랄수록 물러나 포기 전체를 본다 */
const VIEWS = [
  [0, 0.0, -0.32, 1.3],
  [3.5, 0.03, -0.45, 1.7],
  [6, 0.02, -0.25, 2.1],
  [8.5, 0.0, 0.15, 2.0],
  [12, 0.0, 0.25, 2.6],
  [18, -0.05, 0.1, 5.4],
  [30, -0.1, 0.8, 8.6],
  [45, -0.15, 1.2, 10.4],
  [BEAN_DAYS.end, -0.15, 1.2, 10.4],
];
const VIEW_DIR = new THREE.Vector3(0.2, 0.2, 1).normalize();

function viewAt(day, out) {
  let i = 1;
  while (i < VIEWS.length - 1 && VIEWS[i][0] < day) i += 1;
  const a = VIEWS[i - 1];
  const b = VIEWS[i];
  const t = smooth(a[0], b[0], day);
  out.x = THREE.MathUtils.lerp(a[1], b[1], t);
  out.y = THREE.MathUtils.lerp(a[2], b[2], t);
  out.d = THREE.MathUtils.lerp(a[3], b[3], t);
  return out;
}

export function createScene({ canvas, overlay, complete, signal }) {
  const scene = new THREE.Scene();
  useStudioLight(scene, 0.3);
  scene.fog = new THREE.Fog(0xe8f0dc, 30, 120);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.02, 400);
  const controls = createOrbitControls(camera, canvas, { minDistance: 0.6, maxDistance: 26 });
  controls.maxPolarAngle = Math.PI / 2 + 0.2;

  const sunDir = new THREE.Vector3(-0.55, 0.7, 0.45).normalize(); // 왼쪽 앞 위에서 드는 아침 햇살
  scene.add(createSkyDome({ top: 0x7fb8e8, horizon: 0xf4f1dc, bottom: 0xe8f0dc, exponent: 0.7, sunDir: sunDir.toArray(), sunColor: 0xfff1c8, sunSize: 0.02, sunGlow: 0.8, haze: 0.5 }));
  scene.add(new THREE.HemisphereLight(0xfff6e4, 0x6a5c44, 0.75));
  const sun = new THREE.DirectionalLight(0xfff0d6, 2.5);
  sun.position.copy(sunDir).multiplyScalar(20).add(new THREE.Vector3(-1, 0.5, 0));
  sun.target.position.set(-1, 0.5, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 50 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  const rim = new THREE.DirectionalLight(0xe6ffd0, 0.7); // 뒤에서 잎 가장자리를 밝힌다
  rim.position.set(4, 5, -6);
  scene.add(rim);

  /* ---- 공용 모양·재질 ---- */
  const shared = {
    kidney: kidneyGeometry(),
    cotyledon: cotyledonGeometry(),
    heartLeaf: leafGeometry(true),
    leaflet: leafGeometry(false),
    leafMap: leafTexture(),
    soil: soilTexture(),
    wood: woodTexture(),
    coatMaterial: new THREE.MeshStandardMaterial({ map: seedCoatTexture(), roughness: 0.32, metalness: 0.02 }),
  };
  shared.soil.repeat.set(1, 1);
  shared.pod = podGeometry(0);
  const filled = podGeometry(1);
  shared.pod.morphAttributes.position = [filled.attributes.position];
  shared.pod.morphAttributes.normal = [filled.attributes.normal];
  shared.podFront = podGeometry(1, 0, Math.PI);
  shared.podBack = podGeometry(1, Math.PI, Math.PI * 2);

  /* ---- 탁자와 정원 ---- */
  scene.add(createGarden());
  const table = new THREE.Mesh(new RoundedBoxGeometry(9, 0.16, 4.4, 3, 0.05), new THREE.MeshStandardMaterial({ map: shared.wood, color: 0xd8b48a, roughness: 0.6 }));
  table.position.set(-0.6, TABLE_Y - 0.08, -0.4);
  table.receiveShadow = true;
  scene.add(table);
  for (const [x, z] of [[-4.6, -2.2], [3.4, -2.2], [-4.6, 1.4], [3.4, 1.4]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 7.3, 0.2), new THREE.MeshStandardMaterial({ map: shared.wood, color: 0xb89070, roughness: 0.7 }));
    leg.position.set(x, TABLE_Y - 3.8, z);
    scene.add(leg);
  }
  const can = createWateringCan();
  can.position.set(3.1, TABLE_Y, -1.3);
  can.rotation.y = -0.5;
  scene.add(can);
  const glow = glowTexture();
  const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xfff2c8, transparent: true, opacity: 0.5, depthWrite: false }));
  sunGlow.position.copy(sunDir).multiplyScalar(60);
  sunGlow.scale.setScalar(40);
  scene.add(sunGlow);

  /* ---- 관찰 상자와 강낭콩 ---- */
  const main = createPlanter(shared, false);
  scene.add(main);
  const bean = createBean("grow", shared);
  main.add(bean.group);

  const comparePlanters = { dry: createPlanter(shared, true), dark: createPlanter(shared, false) };
  const compareBeans = { dry: createBean("dry", shared), dark: createBean("dark", shared) };
  for (const key of ["dry", "dark"]) {
    comparePlanters[key].position.x = COMPARE_X;
    comparePlanters[key].visible = false;
    comparePlanters[key].add(compareBeans[key].group);
    scene.add(comparePlanters[key]);
  }
  // 빛 가림 상자: 앞쪽만 열어 속을 보여 준다
  const hood = new THREE.Group();
  const cardboard = new THREE.MeshStandardMaterial({ color: 0x6a4e36, roughness: 0.9 });
  const hoodH = 2.3;
  const hw = BOX_W + 0.1;
  const hd = BOX_D + 0.1;
  for (const [w, h, d, x, y, z] of [
    [hw * 2, 0.04, hd * 2, 0, hoodH, 0],
    [hw * 2, hoodH, 0.04, 0, hoodH / 2, -hd],
    [0.04, hoodH, hd * 2, -hw, hoodH / 2, 0],
    [0.04, hoodH, hd * 2, hw, hoodH / 2, 0],
  ]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), cardboard);
    wall.position.set(x, y, z);
    wall.receiveShadow = true; // 그림자는 드리우지 않는다: 해가 왼쪽에 있어 옆 상자의 식물을 가리기 때문
    hood.add(wall);
  }
  comparePlanters.dark.add(hood);
  // 상자 속을 어둡게: 앞쪽에 옅은 검은 막을 드리운다
  const dim = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, hoodH), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }));
  dim.position.set(0, hoodH / 2, hd);
  hood.add(dim);

  /* ---- 물방울·흙 부스러기 ---- */
  const water = createPuffs(90, { color: 0x8fd4ff, size: 0.02 });
  water.points.renderOrder = 2;
  main.add(water.points);
  const crumbs = createPuffs(40, { color: 0x6a4a30, size: 0.02 });
  main.add(crumbs.points);

  /* ---- 누를 수 있는 것 ---- */
  const pickTargets = [];
  const pickables = (b) => [b.parts.coat, b.parts.shoot, ...b.parts.roots.map((r) => r.mesh), ...b.parts.cotyledons.map((c) => c.touch)].filter(Boolean);
  const mainPickables = [
    ...pickables(bean),
    ...bean.parts.leaves.flatMap((l) => l.blades.map((b) => b.blade)),
    ...bean.parts.flowers.flatMap((f) => [f.flowerTouch, ...(f.body ? [f.body] : [f.valves.front, f.valves.back])]),
  ];
  const compareTargets = { dry: pickables(compareBeans.dry), dark: pickables(compareBeans.dark) };
  // 떡잎·꽃을 누르기 쉽게 붙인 보이지 않는 구는 늘 visible=false 라서, 그 떡잎이 보이는지로 판단한다
  const touchOf = new Map();
  const cotTouchOwner = new Map(); // 떡잎 구 → 그 포기 (떡잎이 흙 위로 올라오기 전에는 누를 수 없다)
  for (const b of [bean, compareBeans.dark]) {
    for (const c of b.parts.cotyledons) {
      touchOf.set(c.touch, c.mesh);
      cotTouchOwner.set(c.touch, b);
    }
  }
  for (const f of bean.parts.flowers) touchOf.set(f.flowerTouch, f.flower);
  const shownInScene = (o) => {
    if (cotTouchOwner.get(o)?.cotyledonsUp === false) return false;
    for (let p = touchOf.get(o) ?? o; p; p = p.parent) if (!p.visible) return false;
    return true;
  };
  /** 지금 보이는 것만 누를 수 있게 한다 (Raycaster 는 숨긴 물체도 맞히기 때문) */
  function refreshTargets() {
    pickTargets.length = 0;
    for (const o of mainPickables) if (shownInScene(o)) pickTargets.push(o);
    if (compare) for (const o of compareTargets[compare]) if (shownInScene(o)) pickTargets.push(o);
  }

  /* ---- 화면 위 글씨 ---- */
  const labels = {
    seed: createLabel(overlay, "씨앗", "low"),
    root: createLabel(overlay, "뿌리", "low"),
    hook: createLabel(overlay, "구부린 줄기", "air"),
    cotyledon: createLabel(overlay, "떡잎", "day"),
    leaf: createLabel(overlay, "본잎", "lift"),
    stem: createLabel(overlay, "줄기", "lift"),
    flower: createLabel(overlay, "꽃", "weight"),
    pod: createLabel(overlay, "꼬투리", "day"),
    soil: createLabel(overlay, "땅속", "season"),
    compare: createLabel(overlay, "", "season"),
  };
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">🫘 강낭콩 관찰 상자</p>
    <div class="hud__actions">
      <button type="button" class="hud__btn" data-act="dry" aria-pressed="false">💧 물 안 주기</button>
      <button type="button" class="hud__btn" data-act="dark" aria-pressed="false">🌑 빛 가리기</button>
    </div>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const hudValue = hud.querySelector(".hud__value");
  const hudSub = hud.querySelector(".hud__sub");
  let compare = null;
  const buttons = [...hud.querySelectorAll("[data-act]")];
  hud.querySelector(".hud__actions").style.flexWrap = "wrap"; // 좁은 화면에서는 글자를 쪼개지 않고 단추를 두 줄로 놓는다
  for (const button of buttons) {
    button.style.fontSize = "14px";
    button.style.whiteSpace = "nowrap";
    button.style.flex = "1 1 auto";
    button.addEventListener(
      "click",
      () => {
        compare = compare === button.dataset.act ? null : button.dataset.act;
        for (const b of buttons) b.setAttribute("aria-pressed", String(b.dataset.act === compare));
        for (const key of ["dry", "dark"]) comparePlanters[key].visible = key === compare;
        if (compare) compareBeans[compare].update(day);
        shown = "";
      },
      { signal }
    );
  }

  /* ---- 카메라: 날수에 맞춰 다가가고 물러난다 (아이가 돌리거나 확대한 만큼은 그대로 둔다) ---- */
  const wantView = { x: 0, y: 0, d: 1 };
  const curView = { x: 0, y: 0, d: 1 };
  let narrow = 1;
  let lift = 0; // 세로 화면에서는 위쪽 정보판에 가리지 않게 식물을 조금 아래로 내려 보인다
  const offset = new THREE.Vector3();
  function desiredView(day) {
    viewAt(day, wantView);
    if (compare) {
      wantView.x = (wantView.x + COMPARE_X) / 2 + 0.05;
      wantView.d = wantView.d < 5 ? Math.max(wantView.d * 1.1, 3.4) : wantView.d * 1.15;
    }
    wantView.d *= narrow;
    wantView.y += lift * wantView.d;
    return wantView;
  }
  function placeCamera(v) {
    controls.target.set(v.x, v.y, PLANE_Z * 0.6);
    camera.position.copy(controls.target).addScaledVector(VIEW_DIR, v.d);
    controls.framedDistance = v.d;
    Object.assign(curView, v);
    controls.update();
  }
  function followView(dt) {
    const k = 1 - Math.exp(-dt * 2.6);
    const nx = curView.x + (wantView.x - curView.x) * k;
    const ny = curView.y + (wantView.y - curView.y) * k;
    const nd = curView.d + (wantView.d - curView.d) * k;
    offset.copy(camera.position).sub(controls.target);
    const ratio = offset.length() / curView.d;
    controls.target.x += nx - curView.x;
    controls.target.y += ny - curView.y;
    offset.setLength(nd * ratio);
    camera.position.copy(controls.target).add(offset);
    curView.x = nx;
    curView.y = ny;
    curView.d = nd;
    controls.framedDistance = nd;
  }

  /* ---- 시간 ---- */
  let day = 0;
  let wateringFor = 1.4; // 처음 심을 때 물을 주는 시간(화면 초)
  let endHold = 0;
  let shown = "";
  const anchor = new THREE.Vector3();
  const soilAt = new THREE.Vector3();
  const dropOrigin = new THREE.Vector3();
  const fmtDay = (d) => (d < 0.5 ? "심은 날" : `${Math.round(d)}일째`);

  function setDay(d) {
    day = d;
    bean.update(d);
    if (compare) compareBeans[compare].update(d);
  }
  setDay(0);
  compareBeans.dry.update(0);
  compareBeans.dark.update(0);

  return {
    scene,
    camera,
    controls,
    pickTargets,

    resize(w, h) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      const wide = THREE.MathUtils.clamp((camera.aspect - 0.85) / 0.75, 0, 1);
      narrow = THREE.MathUtils.lerp(1.8, 1, wide);
      lift = THREE.MathUtils.lerp(0.14, 0, wide);
      placeCamera(desiredView(day));
    },

    update(dt, state) {
      const t = state.paused ? 0 : dt * state.speed;
      if (state.paused) {
        if (state.slider !== day) {
          setDay(state.slider);
          wateringFor = 0; // 막대로 날짜를 옮기면 물 주기는 건너뛴다
          endHold = 0;
        }
      } else if (wateringFor > 0) {
        // 흙에 물을 흠뻑 준다: 물방울이 흙 사이로 스며 내려간다
        wateringFor -= t;
        water.burst(dropOrigin.set(SEED.x + (Math.random() - 0.5) * 1.2, -0.02, PLANE_Z + 0.02), 2, () => [(Math.random() - 0.5) * 0.04, -0.12 - Math.random() * 0.1, 0], 3.5);
      } else if (day >= BEAN_DAYS.end) {
        endHold += t;
        if (endHold > 5) {
          endHold = 0;
          wateringFor = 1.4;
          setDay(0); // 여문 씨를 다시 심는다
        }
      } else {
        const next = Math.min(BEAN_DAYS.end, day + t * daysPerSecond(day));
        // 고리가 흙을 뚫는 순간 흙 부스러기가 튄다
        if (day < BEAN_DAYS.emerge && next >= BEAN_DAYS.emerge) {
          crumbs.burst(soilAt.set(JOINT.x - 0.04, 0.01, PLANE_Z), 24, () => [(Math.random() - 0.5) * 0.25, 0.12 + Math.random() * 0.22, (Math.random() - 0.5) * 0.15], 1.1);
        }
        setDay(next);
      }
      if (!state.paused) state.slider = day;
      water.step(t, 0, 0.2, -SOIL_H);
      crumbs.step(t, 0.9, 0.5, 0.0);

      // 미션
      if (compare === "dry" && day >= 10) complete("compare");
      if (day >= BEAN_DAYS.ripe + 2) complete("seeds");

      desiredView(day);
      followView(dt);
      controls.update();
      refreshTargets();

      /* ---- 정보판 ---- */
      const stage = stageAt(day);
      const foodPct = Math.round(bean.food * 100);
      let sub = stage.sub;
      if (day >= BEAN_DAYS.root && day < BEAN_DAYS.cotyledonDrop + 1) sub = `떡잎 속 양분 ${foodPct}%`;
      if (compare === "dry") sub = day < BEAN_DAYS.root ? "옆 상자에는 물을 주지 않았어요" : "물을 안 준 씨는 그대로예요";
      if (compare === "dark") sub = `빛 가린 씨: ${stageAt(day, { light: false }).title}`;
      const height = Math.round(bean.height);
      const line = `${fmtDay(day)}${height >= 1 ? ` · 키 ${height}cm` : ""} · ${sub}`;
      const key = `${stage.title}|${line}`;
      if (key !== shown) {
        shown = key;
        hudValue.textContent = stage.title;
        hudSub.textContent = line;
        hud.dataset.time = stage.key === "ripe" || stage.key === "end" ? "sunset" : "day";
      }

      /* ---- 이름표 ---- */
      const width = canvas.clientWidth;
      const h = canvas.clientHeight;
      const show = !isZoomedOut(controls, 1.6);
      const roomy = width > 560;
      const a = bean.anchors;
      labels.seed.el.textContent = day < 0.3 ? "강낭콩 씨" : day < BEAN_DAYS.root ? "물을 머금은 씨" : "씨";
      labels.seed.place(anchor.copy(SEED).add(soilAt.set(0, 0.12, 0)), camera, width, h, show && day < BEAN_DAYS.hook);
      labels.root.el.textContent = day < 7 && roomy ? "뿌리가 먼저!" : "뿌리";
      labels.root.place(anchor.copy(a.root).add(soilAt.set(0.12, 0, 0)), camera, width, h, show && day >= BEAN_DAYS.root + 0.4);
      labels.hook.place(anchor.copy(a.hook).add(soilAt.set(0.08, 0.1, 0)), camera, width, h, show && day >= BEAN_DAYS.hook + 1 && day < 7.6);
      labels.cotyledon.place(anchor.copy(a.node).add(soilAt.set(0.06, 0.04, 0)), camera, width, h, show && day >= 7.6 && day < BEAN_DAYS.cotyledonDrop + 1);
      labels.leaf.place(a.leaf, camera, width, h, show && day >= 11 && day < 30);
      liftAbove(labels.leaf, labels.cotyledon);
      labels.stem.place(anchor.copy(a.stem).add(soilAt.set(0.1, 0, 0)), camera, width, h, show && roomy && day >= 30 && day < 38);
      labels.flower.place(anchor.copy(a.flower).add(soilAt.set(0, 0.12, 0)), camera, width, h, show && day >= BEAN_DAYS.flower - 1.5 && day < BEAN_DAYS.pod + 2);
      labels.pod.el.textContent = day >= BEAN_DAYS.ripe + 2 ? "새 씨가 생겼어요!" : "꼬투리";
      labels.pod.place(anchor.copy(a.pod).add(soilAt.set(0.1, -0.12, 0)), camera, width, h, show && day >= BEAN_DAYS.pod + 6);
      labels.soil.place(anchor.set(BOX_W - 0.25, -0.12, BOX_D), camera, width, h, show && roomy && day < 10 && !compare);
      if (compare) {
        labels.compare.el.textContent = compare === "dry" ? "물을 주지 않은 씨" : "빛을 가린 상자";
        const at = compare === "dry" ? anchor.copy(SEED).add(soilAt.set(COMPARE_X, 0.16, 0)) : anchor.set(COMPARE_X, 0.3, BOX_D);
        labels.compare.place(at, camera, width, h, show);
      } else labels.compare.place(anchor, camera, width, h, false);
    },
  };
}
