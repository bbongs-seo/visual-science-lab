import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { createSkyDome, fbm, paintTexture, seededRandom, tileNoise, useStudioLight } from "../../../shared/three/look.js";
import { BEND_MAX, BICEPS, musclePath, onForearm, pullRatio, thickness, TRICEPS } from "../../../shared/skeleton.js";

/* 오른팔을 바깥쪽 옆에서 본 그림. 팔꿈치 관절 가운데가 원점, 위팔은 +y(어깨), 손바닥 쪽이 +x, 엄지 쪽이 +z(보는 사람 쪽) */
const FOREARM = 2.65; // 팔꿈치에서 손목까지
const SHOULDER = new THREE.Vector3(-0.05, 3.12, 0);
const RAD = Math.PI / 180;
const Z = new THREE.Vector3(0, 0, 1);
const UP = new THREE.Vector3(0, 1, 0);

/* ---------------- 눌렀을 때 설명 ---------------- */

const BODIES = {
  humerus: { id: "bone", title: "🦴 위팔뼈", text: "어깨에서 팔꿈치까지 이어진 길고 단단한 뼈예요. 뼈는 몸의 틀을 잡아 주고, 근육이 당기면 막대처럼 움직여요. 뼈 자체는 휘지 않아서, 팔이 굽혀지는 곳은 뼈와 뼈가 만나는 관절이에요." },
  forearm: { id: "bone", title: "🦴 아래팔뼈 (노뼈·자뼈)", text: "팔꿈치에서 손목까지는 뼈 두 개가 나란히 있어요. 엄지 쪽이 노뼈, 새끼손가락 쪽이 자뼈예요. 두 뼈가 서로 엇갈리며 돌 수 있어서 손바닥을 위로도, 아래로도 뒤집을 수 있어요." },
  hand: { id: "bone", title: "✋ 손뼈", text: "손 하나에 뼈가 27개나 있어요! 발 하나에는 26개가 있어서, 두 손과 두 발을 합치면 106개로 몸 전체 뼈 206개의 절반이 넘어요. 작은 뼈가 많아서 손가락을 섬세하게 움직일 수 있어요." },
  scapula: { id: "bone", title: "🦴 어깨뼈", text: "등 위쪽에 있는 넓적한 뼈예요. 위팔뼈의 둥근 머리가 어깨뼈의 오목한 자리에 끼워져 어깨 관절을 이루고, 알통 근육의 위쪽 끝이 여기에 붙어 있어요." },
  joint: { id: "joint", title: "🔩 팔꿈치 관절", text: "뼈와 뼈가 만나는 곳이에요. 위팔뼈 끝의 둥근 부분이 자뼈의 오목한 홈에 끼워져 있어서 문의 경첩처럼 한 방향으로만 굽혀졌다 펴져요. 뼈끝을 덮은 매끈한 연골(물렁뼈)과 미끈한 액체 덕분에 부드럽게 움직여요." },
  biceps: { id: "biceps", title: "💪 알통 근육 (위팔두갈래근)", text: "팔을 굽힐 때 짧아지며 힘줄로 아래팔뼈를 당겨요. 짧아지는 만큼 굵어져서 위팔 앞쪽에 볼록한 '알통'이 생겨요. 팔을 펼 때는 스스로 늘어나지 못하고, 뒤쪽 근육이 당기는 대로 늘어나요." },
  triceps: { id: "triceps", title: "💪 팔 뒤쪽 근육 (위팔세갈래근)", text: "팔을 펼 때 짧아지며 팔꿈치 뒤쪽 뼈끝(팔꿈치머리)을 당겨요. 알통 근육과 반대로 일해서, 둘이 번갈아 당기며 팔을 굽혔다 폈다 해요. 근육은 밀지 못하고 당기기만 하거든요!" },
  tendon: { id: "tendon", title: "🪢 힘줄", text: "근육 끝을 뼈에 단단히 이어 주는 질긴 끈이에요. 거의 늘어나지 않아서, 근육이 짧아지면 힘줄이 그대로 뼈를 끌어당겨요. 발뒤꿈치의 아킬레스힘줄은 우리 몸에서 가장 굵고 튼튼한 힘줄이에요." },
  skin: { id: "skin", title: "🖐️ 피부", text: "피부 밑에서 알통 근육이 짧아지면 위팔 앞쪽이 볼록 솟아요. 내 팔을 천천히 굽히면서 다른 손으로 위팔 앞쪽과 뒤쪽을 만져 보세요. 어느 쪽이 단단해지나요?" },
  cast: { id: "cast", title: "🩹 깁스", text: "뼈가 부러지면 깁스로 가까운 관절까지 감싸 움직이지 못하게 해요. 그동안 뼈는 스스로 다시 붙어요. 관절이 움직이지 못하면 근육이 아무리 당겨도 팔이 굽혀지지 않아요." },
};

/* ---------------- 절차적 질감 ---------------- */

/** 뼈 겉: 상아색 바탕에 아주 옅은 얼룩 */
const boneTexture = () => {
  const noise = tileNoise(23, 32);
  return paintTexture("bones-bone", {
    size: 256,
    pixel(u, v) {
      const n = fbm(noise, u * 12, v * 12, 4);
      const k = 0.93 + 0.07 * n;
      return [250 * k, 242 * k, 222 * k];
    },
  });
};

/** 근육: 길이 방향으로 가는 근육 섬유 결 (v 가 둘레 방향) */
const fiberTexture = () => {
  const noise = tileNoise(61, 32);
  return paintTexture("bones-fiber", {
    size: 256,
    pixel(u, v) {
      const n = fbm(noise, u * 4, v * 24, 3);
      const k = 0.86 + 0.1 * Math.sin(v * Math.PI * 2 * 22 + n * 5) + 0.06 * n;
      return [255 * k, 255 * k, 255 * k];
    },
  });
};

/** 깁스 붕대: 엇갈린 거즈 결 */
const bandageTexture = () =>
  paintTexture("bones-bandage", {
    size: 128,
    pixel(u, v) {
      const a = Math.abs(Math.sin((u + v) * Math.PI * 10));
      const b = Math.abs(Math.sin((u - v) * Math.PI * 10));
      const k = 0.9 + 0.06 * Math.min(a, b) + 0.04 * Math.sin(v * Math.PI * 2 * 6);
      return [252 * k, 250 * k, 246 * k];
    },
  });

/** 테니스공: 연두색 펠트와 흰 솔기 */
const ballTexture = () => {
  const noise = tileNoise(77, 32);
  return paintTexture("bones-ball", {
    size: 256,
    pixel(u, v) {
      const seam = Math.abs(v - (0.5 + 0.2 * Math.sin(u * Math.PI * 4)));
      const n = fbm(noise, u * 24, v * 24, 3);
      if (seam < 0.014) return [250, 250, 240];
      const k = 0.88 + 0.16 * n;
      return [214 * k, 236 * k, 70 * k];
    },
  });
};

const glowTexture = () =>
  paintTexture("bones-glow", {
    size: 128,
    paint(ctx, size) {
      const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.4, "rgba(255,255,255,0.35)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    },
  });

/* ---------------- 매 프레임 모양이 바뀌는 관 (근육·피부) ---------------- */

const SIDES = 28;
const COS = Float32Array.from({ length: SIDES + 1 }, (_, j) => Math.cos((j / SIDES) * Math.PI * 2));
const SIN = Float32Array.from({ length: SIDES + 1 }, (_, j) => Math.sin((j / SIDES) * Math.PI * 2));

/** 곡선을 따라가는 관. 굵기는 radius(i, s, total, cos) 로 고리마다·둘레 방향마다 정한다.
   팔이 xy 평면에서만 굽혀지므로 고리의 기준 방향을 z 축으로 잡으면 비틀림 없이 안정적이다 */
function flexTube(rings, material, squash = 1) {
  const count = rings * (SIDES + 1);
  const position = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const normal = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const color = new THREE.BufferAttribute(new Float32Array(count * 3).fill(1), 3).setUsage(THREE.DynamicDrawUsage);
  const uv = new Float32Array(count * 2);
  const index = [];
  for (let i = 0; i < rings; i += 1) {
    for (let j = 0; j <= SIDES; j += 1) {
      const k = i * (SIDES + 1) + j;
      uv[k * 2] = i / (rings - 1);
      uv[k * 2 + 1] = j / SIDES;
      if (i < rings - 1 && j < SIDES) {
        const b = k + SIDES + 1;
        index.push(k, k + 1, b, b, k + 1, b + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute("position", position);
  geometry.setAttribute("normal", normal);
  geometry.setAttribute("color", color);
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  // 모양이 계속 바뀌므로 넉넉한 공을 미리 정해 둔다 (누르기 판정이 이 공으로 먼저 거른다)
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(1, 0.5, 0), 7);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;

  const center = new Float32Array(rings * 3);
  const frame = new Float32Array(rings * 4); // 고리마다 [앞쪽 x, y, 접선 x, y]
  const lengths = new Float32Array(rings);
  const radii = new Float32Array(count);
  const p = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const tint = new THREE.Color();

  return {
    mesh,
    update(curve, radius, paint) {
      for (let i = 0; i < rings; i += 1) {
        curve.getPoint(i / (rings - 1), p);
        p.toArray(center, i * 3);
        lengths[i] = i === 0 ? 0 : lengths[i - 1] + Math.hypot(p.x - center[i * 3 - 3], p.y - center[i * 3 - 2], p.z - center[i * 3 - 1]);
      }
      const total = lengths[rings - 1];
      for (let i = 0; i < rings; i += 1) {
        curve.getTangent(i / (rings - 1), tangent);
        side.crossVectors(Z, tangent).normalize(); // 관의 앞쪽(손바닥 쪽)
        frame[i * 4] = side.x;
        frame[i * 4 + 1] = side.y;
        frame[i * 4 + 2] = tangent.x;
        frame[i * 4 + 3] = tangent.y;
        if (paint) paint(lengths[i], total, tint);
        for (let j = 0; j <= SIDES; j += 1) {
          const k = i * (SIDES + 1) + j;
          const r = (radii[k] = radius(i, lengths[i], total, COS[j]));
          position.setXYZ(k, center[i * 3] + side.x * r * COS[j], center[i * 3 + 1] + side.y * r * COS[j], center[i * 3 + 2] + r * SIN[j] * squash);
          if (paint) color.setXYZ(k, tint.r, tint.g, tint.b);
        }
      }
      // 법선: 굵기가 길이를 따라 변하면(어깨 끝, 알통) 그만큼 접선 쪽으로 기운다
      for (let i = 0; i < rings; i += 1) {
        const a = Math.max(0, i - 1);
        const b = Math.min(rings - 1, i + 1);
        const ds = lengths[b] - lengths[a] || 1;
        const sx = frame[i * 4];
        const sy = frame[i * 4 + 1];
        const tx = frame[i * 4 + 2];
        const ty = frame[i * 4 + 3];
        for (let j = 0; j <= SIDES; j += 1) {
          const slope = (radii[b * (SIDES + 1) + j] - radii[a * (SIDES + 1) + j]) / ds;
          const nx = sx * COS[j] - slope * tx;
          const ny = sy * COS[j] - slope * ty;
          const nz = SIN[j] / squash;
          const n = Math.hypot(nx, ny, nz);
          normal.setXYZ(i * (SIDES + 1) + j, nx / n, ny / n, nz / n);
        }
      }
      position.needsUpdate = true;
      normal.needsUpdate = true;
      if (paint) color.needsUpdate = true;
    },
  };
}

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** 표 [[t, 값], ...] 사이를 곧게 잇는다 */
const table = (rows, t) => {
  for (let i = 1; i < rows.length; i += 1) {
    if (t <= rows[i][0]) return rows[i - 1][1] + ((rows[i][1] - rows[i - 1][1]) * (t - rows[i - 1][0])) / (rows[i][0] - rows[i - 1][0]);
  }
  return rows.at(-1)[1];
};

/** 위에서 아래(-y)로 뻗은 뼈 한 마디: 위쪽 끝이 원점 */
const segment = (radius, length) => new THREE.CapsuleGeometry(radius, length, 4, 12).translate(0, -length / 2, 0);

/** 세로 축을 따라 깎은 뼈 (점: [반지름, 높이], 아래에서 위로) */
const lathe = (profile) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 28);

export function createScene({ canvas, overlay, complete, signal }) {
  const scene = new THREE.Scene();
  useStudioLight(scene, 0.6);
  scene.add(createSkyDome({ top: 0xd8efe9, horizon: 0xfff3e6, bottom: 0xf2e4ee, exponent: 0.75 }));
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 400);
  const controls = createOrbitControls(camera, canvas, { minDistance: 5, maxDistance: 30 });
  controls.minAzimuthAngle = -1.2; // 몸 뒤쪽(실루엣 뒷면)으로는 돌아가지 않게
  controls.maxAzimuthAngle = 1.2;
  const framing = {
    direction: new THREE.Vector3(0.32, 0.1, 1).normalize(),
    wideTargetX: 1.5,
    narrowTargetX: 1.25,
    wideDistance: 17,
    narrowDistance: 17,
    targetY: -0.3,
    narrowTargetY: 0.2, // 좁은 화면에서는 팔을 위쪽 정보판 아래로 내린다
  };

  scene.add(new THREE.HemisphereLight(0xfff8f0, 0xb8a6c8, 0.8));
  const key = new THREE.DirectionalLight(0xfff2e2, 2.1);
  key.position.set(-4, 7, 9);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 2, far: 30 });
  key.shadow.bias = -0.0006;
  key.shadow.radius = 4;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xbfe4ff, 1.4); // 뒤에서 비추는 빛이 뼈와 근육 테두리를 살린다
  rim.position.set(5, 2, -7);
  scene.add(rim);

  // 몸 실루엣: 옆에서 본 어린이 몸통. 팔이 몸에 붙어 있다는 느낌만 은은하게
  const torso = new THREE.Shape();
  torso.moveTo(-1.55, -5.5);
  torso.lineTo(-1.6, 2.6);
  torso.bezierCurveTo(-1.62, 3.8, -1.0, 4.35, -0.55, 4.45);
  torso.lineTo(-0.5, 6.2);
  torso.lineTo(0.55, 6.2);
  torso.lineTo(0.6, 4.4);
  torso.bezierCurveTo(1.1, 4.2, 1.35, 3.6, 1.35, 2.6);
  torso.bezierCurveTo(1.45, 0.5, 1.25, -2.5, 1.2, -5.5);
  const silhouette = new THREE.Mesh(new THREE.ShapeGeometry(torso, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.32, depthWrite: false }));
  silhouette.position.set(-0.1, 0, -1.6);
  const outline = new THREE.Line(new THREE.BufferGeometry().setFromPoints(torso.getPoints(40)), new THREE.LineBasicMaterial({ color: 0xd2b4c8, transparent: true, opacity: 0.8 }));
  outline.position.set(-0.1, 0, -1.58);
  scene.add(silhouette, outline);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffd8c0, transparent: true, opacity: 0.55, depthWrite: false }));
  glow.position.set(0.5, 0.8, -1.4);
  glow.scale.setScalar(9);
  scene.add(glow);

  const pickTargets = [];
  const touch = (geometry, body, parent, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
    mesh.visible = false;
    mesh.userData.body = body;
    mesh.position.set(x, y, z);
    parent.add(mesh);
    pickTargets.push(mesh);
    return mesh;
  };
  const solid = (mesh) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  /* ---- 재질 ---- */
  const bone = new THREE.MeshPhysicalMaterial({ map: boneTexture(), roughness: 0.48, clearcoat: 0.35, clearcoatRoughness: 0.4, sheen: 0.4, sheenColor: 0xfff4dc });
  const cartilage = new THREE.MeshPhysicalMaterial({ color: 0xc4e8ff, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.08, emissive: 0x2a6a9a, emissiveIntensity: 0.12 });
  const muscleMaterial = (color) =>
    new THREE.MeshPhysicalMaterial({ map: fiberTexture(), vertexColors: true, roughness: 0.38, clearcoat: 0.55, clearcoatRoughness: 0.3, sheen: 0.5, sheenColor: color, emissive: 0xff3a2a, emissiveIntensity: 0 });
  // 피부: 투명할 때는 가장자리만 은은히 빛나는 유리처럼, 덮으면 불투명한 살빛
  const SKIN_GLASS = 0.2;
  const rimUniform = { value: 0.7 };
  const skin = new THREE.MeshPhysicalMaterial({ color: 0xf8b08c, roughness: 0.5, sheen: 1, sheenColor: 0xffe2d0, transparent: true, opacity: SKIN_GLASS, depthWrite: false });
  skin.onBeforeCompile = (shader) => {
    shader.uniforms.rim = rimUniform;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float rim;")
      .replace(
        "#include <opaque_fragment>",
        "diffuseColor.a = clamp(diffuseColor.a + rim * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.2), 0.0, 1.0);\n#include <opaque_fragment>"
      );
  };
  const skinParts = [];
  const skinPart = (mesh) => {
    mesh.userData.body = BODIES.skin;
    mesh.renderOrder = 5;
    skinParts.push(mesh);
    return mesh;
  };

  /* ---- 어깨뼈와 위팔뼈 ---- */
  // 옆에서 보면 어깨뼈는 등 쪽 날개와, 위팔뼈 머리 위로 지붕처럼 휘어 나온 끝(봉우리)만 보인다
  const scapulaShape = new THREE.Shape();
  scapulaShape.moveTo(-0.72, 2.45);
  scapulaShape.bezierCurveTo(-1.0, 2.9, -1.12, 3.5, -0.98, 3.9);
  scapulaShape.bezierCurveTo(-0.78, 4.25, -0.2, 4.28, 0.22, 3.98);
  scapulaShape.bezierCurveTo(0.36, 3.86, 0.3, 3.7, 0.16, 3.74);
  scapulaShape.bezierCurveTo(-0.15, 3.86, -0.5, 3.82, -0.62, 3.5);
  scapulaShape.bezierCurveTo(-0.7, 3.1, -0.58, 2.8, -0.72, 2.45);
  const scapula = solid(new THREE.Mesh(new THREE.ExtrudeGeometry(scapulaShape, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 3 }), bone));
  scapula.position.z = -0.48;
  scapula.userData.body = BODIES.scapula;
  pickTargets.push(scapula);
  scene.add(scapula);

  const humerus = new THREE.Group();
  humerus.add(
    solid(new THREE.Mesh(lathe([[0.001, 0.14], [0.2, 0.2], [0.3, 0.36], [0.24, 0.58], [0.16, 0.9], [0.14, 1.6], [0.15, 2.25], [0.2, 2.65], [0.24, 2.86], [0.001, 2.98]]), bone))
  );
  const head = solid(new THREE.Mesh(new THREE.SphereGeometry(0.34, 28, 20), bone));
  head.position.copy(SHOULDER);
  humerus.add(head);
  // 팔꿈치 쪽 끝: 양옆으로 툭 튀어나온 뼈와, 연골로 덮인 둥근 실패 모양(아래팔뼈가 이것을 감싸고 돈다)
  for (const z of [-0.36, 0.36]) {
    const knob = solid(new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), bone));
    knob.position.set(-0.02, 0.16, z);
    humerus.add(knob);
  }
  const spool = solid(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.62, 32).rotateX(Math.PI / 2), cartilage));
  humerus.add(spool);
  scene.add(humerus);
  for (const part of humerus.children) if (part !== spool) part.userData.body = BODIES.humerus;
  pickTargets.push(...humerus.children.filter((part) => part !== spool));
  touch(new THREE.CylinderGeometry(0.3, 0.3, 2.3, 12), BODIES.humerus, scene, 0, 1.7, 0); // 가는 뼈를 손가락으로 누르기 쉽게

  /* ---- 아래팔: 팔꿈치(원점)를 축으로 돈다 ---- */
  const forearm = new THREE.Group();
  scene.add(forearm);
  const ulna = new THREE.Group();
  ulna.position.set(-0.03, 0, -0.14);
  ulna.add(solid(new THREE.Mesh(lathe([[0.001, -2.68], [0.07, -2.64], [0.075, -2.4], [0.08, -1.6], [0.1, -0.9], [0.13, -0.45], [0.15, -0.3], [0.001, -0.24]]), bone)));
  // 자뼈 위쪽의 오목한 홈: 실패 모양 위팔뼈 끝을 뒤에서 감싼다 (경첩)
  const notch = solid(new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.085, 12, 32, 3.9), bone));
  notch.rotation.z = 100 * RAD;
  ulna.add(notch);
  const olecranon = solid(new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), bone));
  olecranon.position.set(-0.11, 0.34, 0);
  ulna.add(olecranon);
  const radius = new THREE.Group();
  radius.position.set(0.06, 0, 0.17);
  radius.add(solid(new THREE.Mesh(lathe([[0.001, -2.72], [0.15, -2.66], [0.14, -2.4], [0.09, -1.6], [0.07, -0.75], [0.075, -0.45], [0.001, -0.4]]), bone)));
  const radialHead = solid(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.13, 24), bone));
  radialHead.position.y = -0.33;
  radius.add(radialHead);
  const tuberosity = solid(new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), bone));
  tuberosity.position.set(0.1, -0.55, 0);
  radius.add(tuberosity);
  forearm.add(ulna, radius);
  for (const group of [ulna, radius]) for (const part of group.children) part.userData.body = BODIES.forearm;
  pickTargets.push(...ulna.children, ...radius.children);
  touch(new THREE.CylinderGeometry(0.34, 0.3, 2.2, 12), BODIES.forearm, forearm, 0, -1.55, 0);
  touch(new THREE.SphereGeometry(0.42, 16, 12), BODIES.joint, scene);

  /* ---- 손: 손목뼈 8 + 손바닥뼈 5 + 손가락뼈 14 = 27개 ---- */
  const hand = new THREE.Group();
  hand.position.y = -FOREARM - 0.06;
  forearm.add(hand);
  const handBones = [];
  const carpal = new THREE.SphereGeometry(0.075, 12, 10).scale(1, 0.85, 1);
  for (const y of [-0.06, -0.21]) {
    for (const z of [-0.2, -0.07, 0.07, 0.2]) {
      const m = new THREE.Mesh(carpal, bone);
      m.position.set(0, y, z);
      handBones.push(m);
    }
  }
  const fingerSkin = [];
  const joints = []; // 손가락 마디: 공을 쥐면 손바닥 쪽(+x)으로 굽는다
  const addFinger = (base, lengths, open, grip, tilt = null) => {
    let parent = new THREE.Group();
    parent.position.copy(base);
    if (tilt) parent.rotation.copy(tilt);
    hand.add(parent);
    lengths.forEach((length, k) => {
      const pivot = new THREE.Group();
      pivot.position.y = k === 0 ? 0 : -lengths[k - 1] - 0.03;
      parent.add(pivot);
      const m = new THREE.Mesh(segment(k === 0 ? 0.045 : 0.04, length), bone);
      m.castShadow = true;
      pivot.add(m);
      handBones.push(m);
      const s = skinPart(new THREE.Mesh(segment(0.12, length + 0.02), skin));
      pivot.add(s);
      fingerSkin.push(s);
      if (k > 0) joints.push({ pivot, open: open[k], grip: grip[k] });
      parent = pivot;
    });
  };
  const fingers = [
    { z: 0.2, k: 0.95 },
    { z: 0.07, k: 1 },
    { z: -0.07, k: 0.95 },
    { z: -0.19, k: 0.8 },
  ];
  for (const { z, k } of fingers) {
    // 손바닥뼈는 굽지 않는다 (첫 마디). 그 아래 손가락뼈 세 마디가 굽는다
    addFinger(new THREE.Vector3(0.02, -0.3, z * 0.9), [0.6 * k, 0.36 * k, 0.23 * k, 0.17 * k], [0, 0.2, 0.18, 0.12], [0, 0.75, 1.05, 0.8]);
  }
  addFinger(new THREE.Vector3(0.06, -0.22, 0.26), [0.38, 0.3, 0.22], [0, 0.15, 0.1], [0, 0.45, 0.5], new THREE.Euler(-0.55, 0, 0.55));
  hand.add(...handBones.filter((m) => !m.parent));
  for (const m of handBones) m.userData.body = BODIES.hand;
  pickTargets.push(...handBones);
  touch(new THREE.BoxGeometry(0.7, 1.7, 0.8), BODIES.hand, hand, 0.1, -0.85, 0);
  const palm = skinPart(new THREE.Mesh(new RoundedBoxGeometry(0.3, 1.0, 0.64, 3, 0.13), skin));
  palm.position.set(0.02, -0.5, 0.01);
  hand.add(palm);

  // 공: 손바닥 앞쪽에 쥔다
  const ball = solid(new THREE.Mesh(new THREE.SphereGeometry(0.42, 40, 28), new THREE.MeshPhysicalMaterial({ map: ballTexture(), roughness: 0.85, sheen: 1, sheenColor: 0xf4ffb0 })));
  ball.position.set(0.5, -0.78, 0.02);
  ball.scale.setScalar(0.001);
  ball.visible = false;
  hand.add(ball);

  /* ---- 근육과 힘줄 ---- */
  const tendonHit = new THREE.SphereGeometry(0.26, 12, 8);
  const muscles = [
    { def: BICEPS, body: BODIES.biceps, belly: 0.3, tendon: 0.065, color: 0xe2384e, z: 0.04 },
    { def: TRICEPS, body: BODIES.triceps, belly: 0.31, tendon: 0.085, color: 0xd8344a, z: -0.02 },
  ].map((m) => {
    const material = muscleMaterial(m.color);
    const tube = flexTube(44, material, 0.82);
    solid(tube.mesh);
    tube.mesh.userData.body = m.body;
    pickTargets.push(tube.mesh);
    scene.add(tube.mesh);
    const count = musclePath(m.def, 0).length;
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: count }, () => new THREE.Vector3()), false, "centripetal");
    // 근육이 당기는 쪽을 보여 주는 화살표 (힘줄 앞에 떠 있다)
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.32, 16), new THREE.MeshBasicMaterial({ color: 0xffc83a, transparent: true, opacity: 0, depthWrite: false }));
    arrow.renderOrder = 6;
    scene.add(arrow);
    // 가는 힘줄을 누르기 쉽게 아래쪽 힘줄을 따라 보이지 않는 공 세 개를 붙인다
    const hits = [0.8, 0.88, 0.96].map((t) => ({ t, mesh: touch(tendonHit, BODIES.tendon, scene) }));
    return { ...m, material, tube, curve, arrow, hits, act: 0, thick: 1, belly0: new THREE.Color(m.color) };
  });
  const TENDON = new THREE.Color(0xf6eedf);

  /* ---- 피부 ---- */
  const skinTube = flexTube(56, skin, 0.92);
  skinPart(skinTube.mesh);
  scene.add(skinTube.mesh);
  const skinCurve = new THREE.CatmullRomCurve3(Array.from({ length: 7 }, () => new THREE.Vector3()), false, "centripetal");
  // 굵기 (t: 어깨 꼭대기 0 → 팔꿈치 0.5 → 손목 1). 꼭대기에서 0 에 가깝게 시작해 둥근 어깨가 된다
  const SKIN_R = [[0, 0.04], [0.015, 0.4], [0.04, 0.66], [0.08, 0.8], [0.17, 0.8], [0.33, 0.74], [0.44, 0.62], [0.5, 0.56], [0.6, 0.54], [0.72, 0.5], [0.86, 0.42], [1, 0.36]];
  let skinSolid = false;

  /* ---- 깁스 ---- */
  const castMaterial = new THREE.MeshStandardMaterial({ map: bandageTexture(), roughness: 0.92 });
  const castParts = [
    new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.62, 1.2, 32), castMaterial),
    new THREE.Mesh(new THREE.SphereGeometry(0.64, 32, 20), castMaterial),
    new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.6, 1.2, 32), castMaterial),
  ];
  castParts[0].position.set(0.04, 0.72, 0);
  scene.add(castParts[0], castParts[1]);
  castParts[2].position.set(0.02, -0.72, 0);
  forearm.add(castParts[2]);
  for (const part of castParts) {
    solid(part).visible = false;
    part.userData.body = BODIES.cast;
  }
  let castOn = false;
  let castAngle = 0;
  let castSync = false;

  /* ---- 화면 위 글씨 ---- */
  const labels = {
    biceps: createLabel(overlay, "알통 근육", "weight"),
    triceps: createLabel(overlay, "팔 뒤쪽 근육", "weight"),
    humerus: createLabel(overlay, "위팔뼈", "low"),
    forearm: createLabel(overlay, "아래팔뼈", "low"),
    hand: createLabel(overlay, "손뼈 27개", "low"),
    joint: createLabel(overlay, "관절", "high"),
    tendon: createLabel(overlay, "힘줄", "pole"),
  };
  const btn = "min-height:42px;padding:4px 2px;font-size:14px;white-space:nowrap;flex:1 1 0";
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place"></p>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>
    <div class="hud__actions" style="flex-wrap:wrap;margin-bottom:0">
      <button type="button" class="hud__btn" data-act="ball" aria-pressed="false" aria-label="공 쥐기" style="${btn}">🎾 공</button>
      <button type="button" class="hud__btn" data-act="cast" aria-pressed="false" aria-label="깁스 하기" style="${btn}">🩹 깁스</button>
      <button type="button" class="hud__btn" data-act="skin" aria-pressed="false" aria-label="피부 덮기" style="${btn}">🖐️ 피부</button>
    </div>`;
  overlay.append(hud);
  const $ = (s) => hud.querySelector(s);
  const hudPlace = $(".hud__place");
  const hudValue = $(".hud__value");
  const hudSub = $(".hud__sub");
  // 글자는 어느 화면에서나 같게 두고(미션 글과 맞춘다), 켜졌는지는 색과 aria-pressed 로 보여 준다
  const press = (button, on) => {
    button.setAttribute("aria-pressed", String(on));
    button.style.background = on ? "rgba(255, 186, 60, 0.5)" : "";
    button.style.color = on ? "#fff6d8" : "";
  };

  let holding = false;
  $('[data-act="ball"]').addEventListener(
    "click",
    (event) => {
      holding = !holding;
      press(event.currentTarget, holding);
    },
    { signal }
  );
  $('[data-act="cast"]').addEventListener(
    "click",
    (event) => {
      castOn = !castOn;
      castAngle = angle;
      castSync = castOn; // 다음 프레임에 막대를 지금 팔 각도에 맞춘다 (움직이던 중에 감아도 미션이 저절로 되지 않게)
      for (const part of castParts) part.visible = castOn;
      // 보이지 않는 깁스가 손가락을 가로채지 않게: 감았을 때만 누를 수 있다 (가장 앞에 있어 먼저 맞는다)
      if (castOn) pickTargets.push(...castParts);
      else pickTargets.splice(pickTargets.indexOf(castParts[0]), castParts.length);
      press(event.currentTarget, castOn);
    },
    { signal }
  );
  $('[data-act="skin"]').addEventListener(
    "click",
    (event) => {
      skinSolid = !skinSolid;
      skin.opacity = skinSolid ? 1 : SKIN_GLASS;
      skin.depthWrite = skinSolid;
      // 몸통 피부는 그리지 않으므로, 피부를 덮으면 몸통 속 어깨뼈는 숨기고 누를 수도 없게 한다
      scapula.visible = !skinSolid;
      if (skinSolid) pickTargets.splice(pickTargets.indexOf(scapula), 1);
      else pickTargets.unshift(scapula);
      rimUniform.value = skinSolid ? 0 : 0.7;
      // 피부를 덮으면 속이 가려지므로 피부만 누를 수 있게 앞에 둔다 (피부가 더 가까워 먼저 맞는다)
      if (skinSolid) pickTargets.push(...skinParts);
      else pickTargets.splice(pickTargets.indexOf(skinParts[0]), skinParts.length);
      press(event.currentTarget, skinSolid);
    },
    { signal }
  );

  /* ---- 매 프레임 쓰는 것들 (새로 만들지 않는다) ---- */
  const anchor = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const size = { width: 0, height: 0 };
  let angle = 40;
  let shapedAngle = NaN;
  let grip = 0;
  let ballScale = 0;
  let shown = "";
  const muscleText = { biceps: "", triceps: "" };

  const setPoint = (v, [x, y], z) => v.set(x, y, z);
  function shape() {
    for (const m of muscles) {
      const path = musclePath(m.def, angle);
      path.forEach((p, k) => setPoint(m.curve.points[k], p, m.z));
      m.thick = thickness(m.def, angle);
      const [tp, td] = m.def.tendons;
      const belly = m.belly;
      const tendon = m.tendon;
      const thick = m.thick;
      m.tube.update(
        m.curve,
        (i, s, total) => {
          const u = (s - tp) / (total - tp - td);
          if (u <= 0 || u >= 1) return tendon * (s < 0.05 || total - s < 0.05 ? 0.8 : 1);
          return tendon + (belly * thick - tendon) * Math.pow(Math.sin(Math.PI * u), 0.75);
        },
        (s, total, out) => out.copy(TENDON).lerp(m.belly0, smooth(tp - 0.1, tp + 0.15, s) * (1 - smooth(total - td - 0.15, total - td + 0.1, s)))
      );
      // 아래쪽 힘줄을 따라 누르는 자리, 뼈에 붙는 끝 가까이에 화살표
      for (const hit of m.hits) m.curve.getPoint(hit.t, hit.mesh.position);
      m.curve.getPoint(0.86, m.arrow.position);
      m.arrow.position.z += 0.32;
      m.curve.getTangent(0.86, tangent).negate(); // 당기는 쪽 = 근육 배 쪽
      m.arrow.quaternion.setFromUnitVectors(UP, tangent);
    }

    // 피부: 어깨 → 위팔 → 팔꿈치 → 아래팔 → 손목을 잇는 곡선
    const P = skinCurve.points;
    P[0].set(-0.06, 4.05, 0);
    P[1].set(0.02, 2.4, 0);
    P[2].set(0.02, 1.2, 0);
    P[3].set(0.02, 0, 0);
    setPoint(P[4], onForearm([0.03, -1.0], angle), 0);
    setPoint(P[5], onForearm([0.02, -1.9], angle), 0);
    setPoint(P[6], onForearm([0, -FOREARM - 0.3], angle), 0);
    const bulge = 0.06 + 0.9 * (muscles[0].thick - 1); // 알통 근육이 굵어진 만큼 위팔 앞쪽이 솟는다
    skinTube.update(skinCurve, (i, s, total, c) => {
      const t = i / 55;
      let r = table(SKIN_R, t);
      if (t > 0.1 && t < 0.44) r += (c > 0 ? bulge : 0.06) * Math.sin((Math.PI * (t - 0.1)) / 0.34) * c * c; // 앞은 알통, 뒤는 팔 뒤쪽 근육
      return r;
    });
  }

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
      const t = state.paused ? 0 : dt;
      // 깁스를 하면 관절이 묶여 막대를 밀어도 팔이 움직이지 않고, 막대도 고무줄처럼 되돌아온다
      let trying = 0;
      if (castSync) {
        state.slider = castAngle;
        castSync = false;
      }
      if (castOn) {
        trying = state.slider - castAngle;
        if (Math.abs(trying) > 1.5) complete("cast"); // 화살표 키로 1°씩 밀어도 이룰 수 있게
        state.slider += (castAngle - state.slider) * Math.min(1, dt * 10);
      }
      const target = castOn ? castAngle : state.slider;
      const before = angle;
      angle += (target - angle) * (state.paused ? 1 : Math.min(1, t * 5)); // 멈춰 있으면 막대 각도로 바로 간다
      if (Math.abs(target - angle) < 0.05) angle = target;
      const speed = t > 0 ? (angle - before) / t : 0; // °/초, + 면 굽히는 중

      // 근육이 힘을 쓰는 정도: 굽히는 중이면 알통 근육, 펴는 중이면 뒤쪽 근육. 공을 버틸 때도 알통 근육이 일한다
      const ratio = pullRatio(angle);
      const hold = holding ? ratio / 7 : 0.12 * Math.sin(angle * RAD);
      const wantB = Math.max(Math.min(1, speed / 50), hold * 0.8, trying > 4 ? 1 : 0);
      const wantT = Math.max(holding ? 0 : Math.min(1, -speed / 50), trying < -4 ? 1 : 0); // 공을 내릴 때는 무게가 팔을 펴고 알통 근육이 버틴다
      const [biceps, triceps] = muscles;
      biceps.act += (wantB - biceps.act) * Math.min(1, dt * 6);
      triceps.act += (wantT - triceps.act) * Math.min(1, dt * 6);

      if (angle !== shapedAngle) {
        shapedAngle = angle;
        forearm.rotation.z = angle * RAD;
        shape();
      }
      const pulse = 0.85 + 0.15 * Math.sin(performance.now() / 160);
      for (const m of muscles) {
        m.material.emissiveIntensity = 0.55 * m.act;
        m.arrow.material.opacity = !skinSolid && m.act > 0.3 ? Math.min(1, (m.act - 0.3) * 2.5) : 0;
        m.arrow.scale.setScalar(0.9 + 0.2 * pulse * m.act);
      }

      // 손가락과 공
      grip += ((holding ? 1 : 0) - grip) * Math.min(1, dt * 6);
      for (const j of joints) j.pivot.rotation.z = j.open + (j.grip - j.open) * grip;
      ballScale += ((holding ? 1 : 0) - ballScale) * Math.min(1, dt * 8);
      ball.visible = ballScale > 0.01;
      ball.scale.setScalar(Math.max(0.001, ballScale));
      if (holding && Math.round(ratio) >= 7 && Math.abs(target - angle) < 1) complete("lift");
      controls.update();

      /* ---- 정보판 ---- */
      const roomy = size.width > 560;
      const shownAngle = Math.round(angle);
      let doing;
      if (castOn && Math.abs(trying) > 4) doing = "🩹 관절이 묶여 안 움직여요!";
      else if (biceps.act > 0.45 && speed > 2) doing = "💪 알통 근육이 당겨요";
      else if (triceps.act > 0.45 && speed < -2) doing = "💪 뒤쪽 근육이 당겨요";
      else if (holding && shownAngle > 5) doing = "💪 알통 근육이 버텨요";
      else doing = roomy ? "막대로 팔을 굽혀 보세요" : "막대로 굽혀 보세요";
      const effort = Math.round(ratio);
      const sub = holding
        ? effort === 0
          ? "팔을 펴면 알통 근육이 거의 쉬어요"
          : roomy
            ? `알통 근육이 당기는 힘: 공 무게의 약 ${effort}배`
            : `당기는 힘: 공 무게의 약 ${effort}배`
        : castOn
          ? "🩹 깁스가 팔꿈치를 감쌌어요"
          : roomy
            ? "🎾 공을 쥐면 근육이 얼마나 힘든지 보여요"
            : "";
      const key = `${shownAngle}|${doing}|${sub}|${roomy}`;
      if (key !== shown) {
        shown = key;
        hudPlace.textContent = shownAngle < 3 ? "팔을 쭉 폈어요" : `팔꿈치 ${shownAngle}° 굽힘`;
        hudPlace.hidden = !roomy; // 좁은 화면에서는 막대 옆 숫자로 충분하다: 정보판을 줄여 팔을 덜 가린다
        hudValue.textContent = doing;
        hudSub.textContent = sub;
        hudSub.hidden = sub === "";
        hud.dataset.time = biceps.act > 0.5 || triceps.act > 0.5 ? "sunset" : "day";
        hud.style.width = roomy ? "250px" : "206px";
      }

      /* ---- 이름표 ---- */
      const { width, height } = size;
      const show = !isZoomedOut(controls, 1.4);
      const inside = !skinSolid; // 피부를 덮으면 속 이름표는 숨긴다
      for (const [name, m] of [["biceps", biceps], ["triceps", triceps]]) {
        const pulling = m.act > 0.45 && (name === "biceps" ? speed > 2 || (holding && shownAngle > 5) : speed < -2);
        const base = name === "biceps" ? "알통 근육" : "팔 뒤쪽 근육";
        const text = pulling ? `${base} 💪` : base;
        if (muscleText[name] !== text) labels[name].el.textContent = muscleText[name] = text;
        // 좁은 화면에서는 오른쪽 위 정보판에 가리지 않게 알통 근육 이름표를 아래로 내린다
        m.curve.getPoint(name === "biceps" && !roomy ? 0.62 : 0.36, anchor);
        anchor.x += name === "biceps" ? 0.95 : roomy ? -1.0 : -0.65;
        anchor.y += name === "biceps" ? (roomy ? 0.45 : -0.1) : 0.2;
        labels[name].place(anchor, camera, width, height, show && (inside || name === "biceps"));
      }
      labels.humerus.place(anchor.set(-0.05, 3.62, 0.4), camera, width, height, show && inside, -26);
      labels.forearm.place(anchor.set(...onForearm([-0.8, -1.55], angle), 0), camera, width, height, show && inside);
      labels.hand.place(anchor.set(...onForearm([-0.62, -FOREARM - 0.75], angle), 0), camera, width, height, show && inside && roomy);
      labels.joint.place(anchor.set(-0.95, -0.45, 0.3), camera, width, height, show && inside && !castOn);
      biceps.curve.getPoint(0.88, anchor);
      anchor.x += 0.6;
      anchor.y += 0.15;
      labels.tendon.place(anchor, camera, width, height, show && inside && roomy);
    },
  };
}
