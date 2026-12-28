import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { createPuffs, createSkyDome, fbm, paintTexture, tileNoise, useStudioLight } from "../../../shared/three/look.js";
import {
  CONSCIOUS,
  FEEL,
  judgeTap,
  pathTime,
  randomWait,
  REFLEX,
  secondsText,
  stepAt,
  summarize,
  timesSlower,
} from "../../../shared/nerve.js";

/* 친구는 +z 쪽(화면 앞)을 보고 서 있고, 탁자는 친구의 오른쪽 앞(+x)에 있다 */
const SHOULDER = new THREE.Vector3(0.62, 2.62, 0);
const UPPER = 0.84; // 위팔 길이
const FORE = 0.8; // 아래팔 길이
const POLE = new THREE.Vector3(0.55, -0.45, -0.7).normalize(); // 팔꿈치가 향하는 쪽 (바깥·아래·뒤)
const BEND = POLE.clone().negate(); // 팔이 굽는 안쪽: 위팔 근육(이두근)이 붙는 쪽
const JUNCTION = new THREE.Vector3(0, 2.72, -0.36); // 팔로 가는 신경이 척수에서 갈라지는 곳 (목 아래)
const TABLE_Y = 1.55;
const MUG = new THREE.Vector3(1.86, TABLE_Y, 0.5);
const MUG_SIDE = new THREE.Vector3(1.86, 1.86, 0.5); // 손끝이 닿는 컵 옆면 쪽 (컵 가운데 높이)
const BUZZER = new THREE.Vector3(1.42, TABLE_Y, 1.0);
const LAMP = new THREE.Vector3(2.55, 2.62, 1.45);
const HEAD_Y = 3.55;
const HEAD_TURN = 0.35; // 신호등 쪽으로 고개를 살짝 돌린다

// 손목이 놓이는 자리들
const POSE = {
  rest: new THREE.Vector3(1.24, 1.98, 0.98), // 버튼 위에 손을 얹고 기다린다
  press: new THREE.Vector3(1.24, 1.84, 0.98),
  touch: new THREE.Vector3(1.24, 1.86, 0.5), // 손목을 꺾어 컵 옆에 손바닥이 닿는다
  pulled: new THREE.Vector3(0.98, 2.62, 0.72), // 팔을 굽혀 손을 몸 쪽으로 홱
};

const SENSORY_COLOR = 0xffa23a; // 감각 신경: 주황
const MOTOR_COLOR = 0x3ad8ff; // 운동 신경: 하늘
const BRAIN_COLOR = 0xff6fcf; // 뇌로 올라가는 느낌 신호: 분홍
const SIGHT_COLOR = 0xfff07a; // 눈에서 뇌로: 노랑

const TRAIL = 7;
const TRAIL_DT = 0.0007; // 꼬리 한 칸 사이 (실제 초)
const MOVE_TIME = { reflex: 0.2, conscious: 0.09 }; // 근육이 오므라든 뒤 팔이 움직이는 데 걸리는 실제 시간(초, 어림값)
const REFLEX_TIME = pathTime(REFLEX);
const FEEL_TIME = pathTime(FEEL);
const CONSCIOUS_TIME = pathTime(CONSCIOUS);
const BAR_MAX = 0.5; // 정보판 막대 끝 = 0.5초
const MISS_AFTER = 2; // 초록이 된 뒤 이만큼(초) 지나도 안 누르면 놓친 것으로 본다
const MOTOR_LABEL_SHIFT = new THREE.Vector3(0.55, 0.35, 0);
const SENSORY_LABEL_AT = new THREE.Vector3(1.15, 1.2, 1.0); // 탁자 앞: 손과 버튼을 가리지 않는 자리

const BODIES = {
  brain: { id: "brain", title: "뇌", text: "눈·피부에서 온 신호를 알아차리고 판단해서 명령을 내려요. '뜨겁다'는 느낌도 신호가 뇌에 닿아야 생겨요." },
  spinal: {
    id: "spinal",
    title: "척수",
    text: "등뼈(척추) 속을 지나는 굵은 신경 다발이에요. 뇌와 온몸 사이에서 신호를 이어 주고, 뜨거운 것에 닿았을 때처럼 급할 때는 뇌의 판단을 기다리지 않고 바로 근육에 명령을 내려요. 이것이 척수 반사예요.",
  },
  sensory: { id: "sensory", title: "감각 신경 (주황빛)", text: "피부·눈 같은 감각 기관이 받아들인 자극을 척수와 뇌로 전해요." },
  motor: { id: "motor", title: "운동 신경 (하늘빛)", text: "뇌나 척수가 내린 명령을 근육으로 전해요. 명령을 받은 근육이 오므라들면 몸이 움직여요." },
  eye: { id: "eye", title: "눈 (감각 기관)", text: "빛을 받아들여 신호로 바꿔요. 이 신호는 시각 신경을 따라 뇌 뒤쪽으로 가요." },
  muscle: { id: "muscle", title: "팔 근육", text: "운동 신경의 명령을 받으면 오므라들어 팔을 굽히거나 움직여요." },
  mug: { id: "mug", title: "뜨거운 컵", text: "피부에는 뜨거움·차가움·아픔·누름을 느끼는 감각점이 있어요. 뜨거운 컵에 손이 닿으면 감각 신경이 바로 신호를 보내요." },
  lamp: { id: "lamp", title: "신호등", text: "초록빛으로 바뀐 걸 눈이 보고, 뇌가 '누르자!' 하고 판단해야 손이 움직여요. 그래서 반사보다 오래 걸려요." },
};

const BUBBLE = { think: "초록불! 누르자!", feel: "앗, 뜨거워!" };

/* ---------------- 질감 ---------------- */

function glowTexture() {
  return paintTexture("rfx-glow", {
    size: 128,
    paint(ctx, size) {
      const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.22, "rgba(255,255,255,0.6)");
      g.addColorStop(0.55, "rgba(255,255,255,0.14)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    },
  });
}

/** 무대 바닥: 부드러운 얼룩 위에 둥근 줄무늬 */
function floorTexture() {
  const noise = tileNoise(29, 16);
  return paintTexture("rfx-floor", {
    size: 256,
    pixel(u, v) {
      const n = fbm(noise, u * 16, v * 16, 4);
      const r = Math.hypot(u - 0.5, v - 0.5);
      const ring = Math.cos(r * 90) > 0.94 ? 10 : 0;
      return [52 + n * 22 + ring, 56 + n * 24 + ring, 104 + n * 30 + ring];
    },
  });
}

/** 탁자 나뭇결 */
function woodTexture() {
  const noise = tileNoise(41, 16);
  return paintTexture("rfx-wood", {
    size: 256,
    pixel(u, v) {
      const n = fbm(noise, u * 4, v * 16, 4);
      const grain = Math.sin((u * 26 + n * 5) * Math.PI) * 0.5 + 0.5;
      return [196 + grain * 30 - n * 30, 140 + grain * 22 - n * 24, 92 + grain * 14 - n * 20];
    },
  });
}

/* ---------------- 생김새 ---------------- */

/** 주름이 있는 뇌 반쪽: 구를 조금씩 오르내려 굽이를 만든다 */
function brainHalfGeometry() {
  const geometry = new THREE.SphereGeometry(0.33, 64, 40);
  const p = new THREE.Vector3();
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    p.fromBufferAttribute(pos, i);
    const n = p.clone().normalize();
    const fold = Math.sin(p.x * 34 + Math.sin(p.z * 26) * 1.6) * Math.sin(p.y * 30 + Math.cos(p.z * 20) * 1.6);
    p.addScaledVector(n, 0.018 * fold);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function tube(curve, radius, material, segments = 48) {
  return new THREE.Mesh(new THREE.TubeGeometry(curve, segments, radius, 10), material);
}

const line = (a, b) => new THREE.LineCurve3(a, b);
const curve = (...points) => new THREE.CatmullRomCurve3(points, false, "centripetal");
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function createScene({ canvas, overlay, complete, signal, resume }) {
  const scene = new THREE.Scene();
  useStudioLight(scene, 0.55);
  scene.add(createSkyDome({ top: 0x141838, horizon: 0x343a7c, bottom: 0x191c40, exponent: 0.7 }));
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 400);
  const controls = createOrbitControls(camera, canvas, { minDistance: 5, maxDistance: 24 });
  const framing = {
    direction: new THREE.Vector3(0.3, 0.16, 1).normalize(),
    wideTargetX: 1.6,
    narrowTargetX: 1.1,
    wideDistance: 7.9,
    narrowDistance: 12.4,
    targetY: 2.3,
    narrowTargetY: 2.2,
  };

  scene.add(new THREE.HemisphereLight(0xdfe4ff, 0x3a2f5a, 0.9));
  const key = new THREE.DirectionalLight(0xfff1e2, 2.1);
  key.position.set(5, 9, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 6, bottom: -2, near: 2, far: 25 });
  key.shadow.bias = -0.0006;
  key.shadow.radius = 4;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fb4ff, 1.5); // 뒤에서 오는 푸른 빛이 투명한 몸 테두리를 살린다
  rim.position.set(-4, 4, -7);
  scene.add(rim);

  const pickTargets = [];
  const pickable = (mesh, body) => {
    mesh.userData.body = body;
    pickTargets.push(mesh);
    return mesh;
  };
  const touchMesh = (geometry, body, parent) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
    mesh.visible = false;
    parent.add(pickable(mesh, body));
    return mesh;
  };

  /* ---- 무대 바닥 ---- */
  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(3.7, 3.85, 0.16, 72),
    new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.8 })
  );
  floor.position.set(0.9, -0.08, 0.5);
  floor.receiveShadow = true;
  scene.add(floor);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.72, 0.025, 8, 120), new THREE.MeshBasicMaterial({ color: 0x7fa8ff, transparent: true, opacity: 0.55 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0.9, 0.005, 0.5);
  scene.add(ring);

  /* ---- 투명한 몸 ---- */
  const skin = new THREE.MeshPhysicalMaterial({
    color: 0xffc6a6,
    emissive: 0x3a1a0e,
    transparent: true,
    opacity: 0.42,
    roughness: 0.28,
    clearcoat: 1,
    clearcoatRoughness: 0.25,
    sheen: 1,
    sheenColor: 0xfff0e6,
    depthWrite: false,
  });
  const figure = new THREE.Group();
  scene.add(figure);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.66, 0.72, 8, 32), skin);
  torso.scale.z = 0.78;
  torso.position.y = 2.02;
  figure.add(torso);
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 0.92, 6, 20), skin);
    leg.position.set(side * 0.3, 0.72, 0);
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.27, 24, 14), skin);
    foot.scale.set(1, 0.5, 1.35);
    foot.position.set(side * 0.3, 0.12, 0.1);
    figure.add(leg, foot);
  }
  const shoulderBall = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 14), skin);
  shoulderBall.position.copy(SHOULDER);
  // 반대쪽 팔은 편하게 내려 두었다
  const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 1.35, 6, 20), skin);
  leftArm.position.set(-0.82, 1.95, 0.05);
  leftArm.rotation.z = -0.16;
  const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 14), skin);
  leftHand.position.set(-0.94, 1.12, 0.06);
  figure.add(shoulderBall, leftArm, leftHand);

  // 머리: 고개를 신호등 쪽으로 살짝 돌렸다. 눈·뇌·시각 신경이 머리와 함께 돈다
  const head = new THREE.Group();
  head.position.y = HEAD_Y;
  head.rotation.y = HEAD_TURN;
  figure.add(head);
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.8, 48, 32), skin));
  const eyeWhite = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, emissive: 0xfff4c0, emissiveIntensity: 0 });
  const pupilMaterial = new THREE.MeshStandardMaterial({ color: 0x22264a, roughness: 0.15 });
  const eyes = [-1, 1].map((side) => {
    const eye = new THREE.Group();
    eye.position.set(side * 0.27, -0.08, 0.68);
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.135, 24, 16), eyeWhite);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.075, 20, 12), pupilMaterial);
    pupil.position.set(0.03, 0, 0.09); // 신호등 쪽을 본다
    const sparkle = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    sparkle.position.set(0.06, 0.04, 0.155);
    eye.add(white, pupil, sparkle);
    head.add(eye);
    return eye;
  });
  pickable(eyes[1].children[0], BODIES.eye);
  pickable(eyes[0].children[0], BODIES.eye);
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.026, 8, 24, Math.PI * 0.8), new THREE.MeshStandardMaterial({ color: 0xc8506a, roughness: 0.4 }));
  smile.position.set(0.02, -0.3, 0.72);
  smile.rotation.set(-0.25, 0, Math.PI + Math.PI * 0.1);
  head.add(smile);
  const blush = new THREE.MeshBasicMaterial({ color: 0xff8fa6, transparent: true, opacity: 0.45, depthWrite: false });
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.CircleGeometry(0.09, 20), blush);
    cheek.position.set(side * 0.44, -0.22, 0.6);
    cheek.rotation.y = side * 0.6;
    head.add(cheek);
  }

  /* ---- 뇌 ---- */
  const brainMaterial = new THREE.MeshStandardMaterial({ color: 0xf6a6c8, emissive: 0xff4fa0, emissiveIntensity: 0.22, roughness: 0.42 });
  const brain = new THREE.Group();
  brain.position.set(0, 0.24, -0.1);
  head.add(brain);
  const half = brainHalfGeometry();
  for (const side of [-1, 1]) {
    const lobe = new THREE.Mesh(half, brainMaterial);
    lobe.scale.set(0.86, 0.82, 1.18);
    lobe.position.x = side * 0.155;
    lobe.castShadow = true;
    brain.add(pickable(lobe, BODIES.brain));
  }
  const cerebellum = new THREE.Mesh(new THREE.SphereGeometry(0.16, 32, 20), brainMaterial);
  cerebellum.scale.set(1.5, 0.75, 1);
  cerebellum.position.set(0, -0.24, -0.26);
  brain.add(pickable(cerebellum, BODIES.brain));

  /* ---- 신경 ---- */
  const nerveMaterial = (color, base) => {
    const material = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: base, roughness: 0.35 });
    material.userData = { base, lit: 0 };
    return material;
  };
  const cordMaterial = nerveMaterial(0xe9dcff, 0.55);
  const sensoryMaterial = nerveMaterial(SENSORY_COLOR, 0.55);
  const motorMaterial = nerveMaterial(MOTOR_COLOR, 0.55);
  const sightMaterial = nerveMaterial(SIGHT_COLOR, 0.45);
  const dimMaterial = new THREE.MeshStandardMaterial({ color: 0xb9a8ff, emissive: 0x8a74ff, emissiveIntensity: 0.35, roughness: 0.4, transparent: true, opacity: 0.7 });
  const litMaterials = [cordMaterial, sensoryMaterial, motorMaterial, sightMaterial];

  // 척수: 뇌줄기에서 목 아래 갈림목까지(위), 갈림목에서 허리까지(아래)
  const cordTop = curve(V(0, 3.3, -0.14), V(0, 3.0, -0.3), JUNCTION.clone());
  const cordLow = curve(JUNCTION.clone(), V(0, 2.2, -0.43), V(0, 1.6, -0.41), V(0, 1.22, -0.33));
  for (const c of [cordTop, cordLow]) {
    const mesh = tube(c, 0.068, cordMaterial);
    figure.add(pickable(mesh, BODIES.spinal));
  }
  // 아이 손가락으로 누르기 쉽게 척수를 둘러싼 보이지 않는 막대
  const cordTouch = touchMesh(new THREE.CapsuleGeometry(0.4, 1.45, 4, 12), BODIES.spinal, figure);
  cordTouch.position.set(0, 2.05, -0.4);
  const junctionBall = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 14), cordMaterial);
  junctionBall.position.copy(JUNCTION);
  figure.add(pickable(junctionBall, BODIES.spinal));

  // 몸통 속 신경: 척수 갈림목 → 어깨 (감각 신경은 들어오고, 운동 신경은 나간다)
  const torsoSensory = curve(SHOULDER.clone().add(V(0.02, 0.05, 0.03)), V(0.34, 2.82, -0.16), JUNCTION.clone().add(V(0.03, 0.04, 0)));
  const torsoMotor = curve(JUNCTION.clone().add(V(0.03, -0.05, 0)), V(0.34, 2.6, -0.2), SHOULDER.clone().add(V(0.02, -0.05, -0.02)));
  figure.add(pickable(tube(torsoSensory, 0.034, sensoryMaterial), BODIES.sensory));
  figure.add(pickable(tube(torsoMotor, 0.034, motorMaterial), BODIES.motor));

  // 다른 곳으로 가는 신경 (흐리게): 반대쪽 팔, 두 다리
  const decor = [
    curve(JUNCTION.clone(), V(-0.4, 2.72, -0.2), V(-0.78, 2.4, 0), V(-0.88, 1.6, 0.05), V(-0.94, 1.12, 0.08)),
    ...[-1, 1].map((side) => curve(V(0, 1.22, -0.33), V(side * 0.2, 1.05, -0.15), V(side * 0.3, 0.6, 0), V(side * 0.3, 0.14, 0.2))),
  ];
  for (const c of decor) figure.add(tube(c, 0.026, dimMaterial, 40));

  /* ---- 움직이는 팔: 위팔 · 아래팔 · 손 (뼈대마다 그 안의 신경이 함께 움직인다) ---- */
  const upper = new THREE.Group();
  const fore = new THREE.Group();
  const hand = new THREE.Group();
  figure.add(upper, fore, hand);
  const upperSkin = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, UPPER - 0.1, 6, 20), skin);
  upperSkin.position.y = UPPER / 2;
  const elbowBall = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), skin);
  const foreSkin = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, FORE - 0.08, 6, 20), skin);
  foreSkin.position.y = FORE / 2;
  upper.add(upperSkin);
  fore.add(elbowBall, foreSkin);
  // 손: 손가락을 모은 벙어리장갑 모양과 엄지
  const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), skin);
  palm.scale.set(0.17, 0.22, 0.1);
  palm.position.y = 0.17;
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.12, 4, 10), skin);
  thumb.position.set(0.15, 0.12, 0.04);
  thumb.rotation.z = -0.6;
  hand.add(palm, thumb);

  // 위팔 근육(이두근): 팔이 굽는 안쪽(+z)에 붙어 있다
  const muscleMaterial = new THREE.MeshStandardMaterial({ color: 0xff7b8c, emissive: 0xff3050, emissiveIntensity: 0.1, roughness: 0.45, transparent: true, opacity: 0.85 });
  const muscle = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), muscleMaterial);
  muscle.position.set(0, UPPER * 0.5, 0.085);
  muscle.scale.set(0.1, 0.27, 0.085);
  upper.add(pickable(muscle, BODIES.muscle));

  // 팔 속 신경: 감각 신경(+x 쪽)은 손끝까지, 운동 신경(-x 쪽)은 위팔 근육까지
  const handSensory = curve(V(0.02, 0.33, 0.03), V(0.03, 0.18, 0.03), V(0.05, 0, 0.02));
  const foreSensory = line(V(0.05, FORE, 0.02), V(0.05, 0, 0.02));
  const upperSensory = line(V(0.05, UPPER, 0.02), V(0.05, 0, 0.02));
  const upperMotor = curve(V(-0.05, 0, 0.02), V(-0.05, UPPER * 0.28, 0.04), V(-0.02, UPPER * 0.45, 0.075));
  hand.add(pickable(tube(handSensory, 0.03, sensoryMaterial, 16), BODIES.sensory));
  for (const [dx, tip] of [[-0.09, 0.3], [0.09, 0.3]]) hand.add(tube(curve(V(0.03, 0.18, 0.03), V(dx, tip, 0.03)), 0.016, sensoryMaterial, 8));
  fore.add(pickable(tube(foreSensory, 0.032, sensoryMaterial, 12), BODIES.sensory));
  upper.add(pickable(tube(upperSensory, 0.032, sensoryMaterial, 12), BODIES.sensory));
  upper.add(pickable(tube(upperMotor, 0.032, motorMaterial, 16), BODIES.motor));
  // 관절에서 신경이 끊겨 보이지 않게 잇는 작은 마디
  const knot = new THREE.SphereGeometry(0.045, 12, 8);
  for (const [bone, x] of [[fore, 0.05], [hand, 0.05]]) {
    const k = new THREE.Mesh(knot, sensoryMaterial);
    k.position.set(x, 0, 0.02);
    bone.add(k);
  }
  const shoulderKnots = [sensoryMaterial, motorMaterial].map((material) => {
    const k = new THREE.Mesh(knot, material);
    upper.add(k);
    return k;
  });
  shoulderKnots[0].position.set(0.05, 0, 0.02);
  shoulderKnots[1].position.set(-0.05, 0, 0.02);
  // 피부 감각점: 손바닥 끝에서 뜨거움을 받아들인다
  const receptor = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffd08a }));
  receptor.position.set(0.02, 0.33, 0.03);
  hand.add(receptor);

  /* ---- 머리 속 신경 (머리 좌표) ---- */
  // 시각 신경: 오른쪽 눈(화면 앞쪽) 뒤에서 뇌 뒤쪽(시각을 맡는 곳)으로
  const optic = curve(V(0.27, -0.08, 0.56), V(0.2, -0.02, 0.3), V(0.08, 0.1, -0.05), V(0.06, 0.18, -0.36));
  head.add(pickable(tube(optic, 0.03, sightMaterial, 24), BODIES.eye));
  head.add(tube(curve(V(-0.27, -0.08, 0.56), V(-0.2, -0.02, 0.3), V(-0.06, 0.1, -0.05), V(-0.04, 0.18, -0.36)), 0.024, sightMaterial, 24));
  // 뇌 속 길: 뒤쪽(보기) → 위쪽(판단·명령), 위쪽 → 뇌줄기 (머리를 돌린 만큼 뇌줄기 끝을 척수 위 끝에 맞춘다)
  head.updateMatrixWorld(true);
  const stem = head.worldToLocal(V(0, 3.3, -0.14));
  const brainThink = curve(V(0.06, 0.18, -0.36), V(0.12, 0.42, -0.24), V(0.12, 0.55, 0.02));
  const brainDown = curve(V(0.12, 0.55, 0.02), V(0.06, 0.25, -0.06), stem);

  /* ---- 탁자 · 뜨거운 컵 · 버튼 · 신호등 ---- */
  const wood = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.55 });
  const table = new THREE.Mesh(new RoundedBoxGeometry(1.9, 0.12, 2.3, 3, 0.05), wood);
  table.position.set(1.95, TABLE_Y - 0.06, 0.75);
  table.castShadow = table.receiveShadow = true;
  scene.add(table);
  for (const [x, z] of [[1.15, -0.25], [2.75, -0.25], [1.15, 1.75], [2.75, 1.75]]) {
    const legMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, TABLE_Y - 0.12, 12), wood);
    legMesh.position.set(x, (TABLE_Y - 0.12) / 2, z);
    legMesh.castShadow = true;
    scene.add(legMesh);
  }

  const mug = new THREE.Group();
  mug.position.copy(MUG);
  scene.add(mug);
  const mugProfile = [[0, 0], [0.2, 0], [0.235, 0.02], [0.25, 0.1], [0.26, 0.44], [0.27, 0.46], [0.245, 0.46], [0.235, 0.12], [0, 0.11]].map(([x, y]) => new THREE.Vector2(x, y));
  const mugMaterial = new THREE.MeshPhysicalMaterial({ color: 0xf2f0f6, roughness: 0.25, clearcoat: 1, emissive: 0xff5a1a, emissiveIntensity: 0.12 });
  const mugBody = new THREE.Mesh(new THREE.LatheGeometry(mugProfile, 40), mugMaterial);
  mugBody.castShadow = true;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.262, 0.257, 0.1, 40, 1, true), new THREE.MeshStandardMaterial({ color: 0xff6a3a, roughness: 0.35 }));
  band.position.y = 0.28;
  const cocoa = new THREE.Mesh(new THREE.CircleGeometry(0.236, 32), new THREE.MeshStandardMaterial({ color: 0x5a2e18, roughness: 0.2 }));
  cocoa.rotation.x = -Math.PI / 2;
  cocoa.position.y = 0.4;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.032, 10, 20, Math.PI * 1.2), mugMaterial);
  handle.position.set(0.27, 0.25, 0);
  handle.rotation.z = -Math.PI * 0.6;
  mug.add(mugBody, band, cocoa, handle);
  const mugTouch = touchMesh(new THREE.CylinderGeometry(0.36, 0.36, 0.7, 16), BODIES.mug, mug);
  mugTouch.position.y = 0.3;
  const heatGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff7a2a, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }));
  heatGlow.position.set(0, 0.28, 0);
  heatGlow.scale.setScalar(1.2);
  mug.add(heatGlow);
  const steam = createPuffs(70, { color: 0xffffff, size: 0.16 });
  steam.points.material.uniforms.color.value.set(0xfff4ec);
  scene.add(steam.points);
  const steamFrom = MUG.clone().add(V(0, 0.42, 0));
  let steamClock = 0;

  const buzzer = new THREE.Group();
  buzzer.position.copy(BUZZER);
  scene.add(buzzer);
  const buzzerBase = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.29, 0.1, 32), new THREE.MeshStandardMaterial({ color: 0x3a3f5e, roughness: 0.4, metalness: 0.2 }));
  buzzerBase.position.y = 0.05;
  buzzerBase.castShadow = true;
  const buttonMaterial = new THREE.MeshPhysicalMaterial({ color: 0xffb020, emissive: 0xff8a00, emissiveIntensity: 0.1, roughness: 0.25, clearcoat: 1 });
  const button = new THREE.Mesh(new THREE.SphereGeometry(0.19, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), buttonMaterial);
  button.scale.y = 0.55;
  button.position.y = 0.1;
  buzzer.add(buzzerBase, button);

  const lamp = new THREE.Group();
  lamp.position.copy(LAMP);
  scene.add(lamp);
  const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, LAMP.y - TABLE_Y, 12), new THREE.MeshStandardMaterial({ color: 0x4a4f72, roughness: 0.4, metalness: 0.3 }));
  lampPole.position.y = -(LAMP.y - TABLE_Y) / 2;
  lampPole.castShadow = true;
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.05, 20), lampPole.material);
  lampBase.position.y = -(LAMP.y - TABLE_Y) + 0.025;
  const housing = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.5, 0.26, 3, 0.1), new THREE.MeshStandardMaterial({ color: 0x24283f, roughness: 0.35 }));
  housing.castShadow = true;
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.17, 32), new THREE.MeshStandardMaterial({ color: 0x401018, emissive: 0xff3348, emissiveIntensity: 0.6, roughness: 0.2 }));
  lens.position.z = 0.135;
  const lampFace = new THREE.Group(); // 렌즈가 친구 눈을 향한다
  lampFace.add(housing, lens);
  lamp.add(lampPole, lampBase, lampFace);
  lampFace.lookAt(V(0.9, HEAD_Y - 0.3, 4)); // 친구 눈과 보는 사람 사이를 향해 둘 다 불빛을 볼 수 있게
  const lampGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff3348, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
  lampGlow.scale.setScalar(0.9);
  lens.add(lampGlow);
  lampGlow.position.z = 0.05;
  const lampTouch = touchMesh(new THREE.SphereGeometry(0.42, 12, 8), BODIES.lamp, lamp);
  lampTouch.position.y = -0.1;
  const RED = new THREE.Color(0xff3348);
  const GREEN = new THREE.Color(0x35f08a);

  /* ---- 신호 빛 ---- */
  const glowMap = glowTexture();
  const sprite = (color, size, opacity = 1) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color, transparent: true, opacity, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.scale.setScalar(size);
    s.renderOrder = 10;
    s.visible = false;
    scene.add(s);
    return s;
  };
  /** 신호 하나: 밝은 머리와 꼬리 */
  const makePulse = () => ({
    head: sprite(0xffffff, 0.42),
    core: sprite(0xffffff, 0.16),
    tail: Array.from({ length: TRAIL }, (_, k) => sprite(0xffffff, 0.3 * (1 - k / (TRAIL + 1)), 0.75 * (1 - k / TRAIL))),
  });
  const pulses = [makePulse(), makePulse()];
  // 신호가 머무는 곳에서 번지는 빛: 감각점, 눈, 척수 갈림목, 뇌
  const spots = {
    skin: { sprite: sprite(0xffb050, 0.7), lit: 0 },
    eye: { sprite: sprite(0xfff07a, 0.7), lit: 0 },
    relay: { sprite: sprite(0xd6c4ff, 0.9), lit: 0 },
    brain: { sprite: sprite(0xff8ad8, 1.25), lit: 0 },
  };

  // 단계마다 신호가 지나는 신경 (뼈대, 그 뼈대 좌표의 길, 거꾸로 가는지)
  const leg = (frame, path, material, reverse = false) => ({ frame, path, material, reverse, length: path.getLength() });
  const LEGS = {
    sensory: [leg(hand, handSensory, sensoryMaterial), leg(fore, foreSensory, sensoryMaterial), leg(upper, upperSensory, sensoryMaterial), leg(figure, torsoSensory, sensoryMaterial)],
    motor: [leg(figure, torsoMotor, motorMaterial), leg(upper, upperMotor, motorMaterial)],
    up: [leg(figure, cordTop, cordMaterial, true), leg(head, brainDown, cordMaterial, true)],
    optic: [leg(head, optic, sightMaterial)],
    think: [leg(head, brainThink, null)],
    down: [leg(head, brainDown, cordMaterial), leg(figure, cordTop, cordMaterial)],
  };
  for (const list of Object.values(LEGS)) list.total = list.reduce((sum, l) => sum + l.length, 0);
  const SPOT_OF = { skin: "skin", eye: "eye", relay: "relay", feel: "brain", think: "brain" };
  const spotList = Object.entries(spots);

  const tmp = new THREE.Vector3();
  /** 길(path)에서 t초 뒤 신호가 있는 곳을 out 에 넣고 그 단계를 돌려준다. 시작 전·끝난 뒤는 null */
  function signalAt(path, t, out) {
    const { index, progress } = stepAt(path, t);
    if (index < 0 || index >= path.length) return null;
    const step = path[index];
    const legs = LEGS[step.id];
    if (legs) {
      let s = progress * legs.total;
      for (const l of legs) {
        if (s <= l.length || l === legs.at(-1)) {
          const u = Math.min(1, s / l.length);
          l.path.getPointAt(l.reverse ? 1 - u : u, out);
          l.frame.localToWorld(out);
          if (l.material) l.material.userData.lit = 1;
          return step;
        }
        s -= l.length;
      }
    }
    // 한 자리에서 시간을 쓰는 단계: 그 자리에 머문다
    if (step.id === "skin") receptor.getWorldPosition(out);
    else if (step.id === "eye") eyes[1].getWorldPosition(out);
    else if (step.id === "relay") out.copy(JUNCTION);
    else if (step.id === "feel") brain.getWorldPosition(out);
    else muscle.getWorldPosition(out);
    return step;
  }

  function placePulse(pulse, path, t, color, hideBefore = 0) {
    const step = signalAt(path, t, tmp);
    const show = step !== null && stepAt(path, t).index >= hideBefore && step.kind !== "muscle" && step.kind !== "organ";
    pulse.head.visible = pulse.core.visible = show;
    if (show) {
      pulse.head.position.copy(tmp);
      pulse.core.position.copy(tmp);
      pulse.head.material.color.setHex(color);
      pulse.head.scale.setScalar(step.kind === "brain" ? 0.5 : 0.42);
    }
    for (let k = 0; k < TRAIL; k += 1) {
      const s = pulse.tail[k];
      const tailStep = show ? signalAt(path, t - (k + 1) * TRAIL_DT, s.position) : null;
      s.visible = tailStep !== null && tailStep.kind !== "organ" && stepAt(path, t - (k + 1) * TRAIL_DT).index >= hideBefore;
      if (s.visible) s.material.color.setHex(color);
    }
    return step;
  }
  const hidePulse = (pulse) => {
    pulse.head.visible = pulse.core.visible = false;
    for (const s of pulse.tail) s.visible = false;
  };

  /* ---- 팔 움직이기 (두 마디 팔을 손목 자리에 맞춰 굽힌다) ---- */
  const dir = new THREE.Vector3();
  const perp = new THREE.Vector3();
  const elbow = new THREE.Vector3();
  const wrist = new THREE.Vector3();
  const xAxis = new THREE.Vector3();
  const yAxis = new THREE.Vector3();
  const zAxis = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  function setBone(bone, from, to) {
    yAxis.copy(to).sub(from).normalize();
    xAxis.crossVectors(yAxis, BEND).normalize();
    zAxis.crossVectors(xAxis, yAxis);
    basis.makeBasis(xAxis, yAxis, zAxis);
    bone.quaternion.setFromRotationMatrix(basis);
    bone.position.copy(from);
  }
  /** aim(0~1): 손목을 꺾어 손끝이 컵을 향하게 하는 정도 */
  function solveArm(target, aim = 0) {
    dir.copy(target).sub(SHOULDER);
    const d = THREE.MathUtils.clamp(dir.length(), UPPER - FORE + 0.02, UPPER + FORE - 0.002);
    dir.normalize();
    const cosA = (UPPER * UPPER + d * d - FORE * FORE) / (2 * UPPER * d);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    perp.copy(POLE).addScaledVector(dir, -POLE.dot(dir)).normalize();
    elbow.copy(SHOULDER).addScaledVector(dir, UPPER * cosA).addScaledVector(perp, UPPER * sinA);
    wrist.copy(SHOULDER).addScaledVector(dir, d);
    setBone(upper, SHOULDER, elbow);
    setBone(fore, elbow, wrist);
    dir.copy(wrist).sub(elbow).normalize();
    perp.copy(MUG_SIDE).sub(wrist).normalize();
    setBone(hand, wrist, dir.lerp(perp, aim).normalize().add(wrist));
  }
  const handAt = POSE.rest.clone();
  const handFrom = new THREE.Vector3();
  solveArm(handAt);

  /* ---- 화면 위 글씨 ---- */
  const labels = {
    brain: createLabel(overlay, "뇌", "shadow"),
    spinal: createLabel(overlay, "척수", "season"),
    sensory: createLabel(overlay, "감각 신경", "warm"),
    motor: createLabel(overlay, "운동 신경", "air"),
    bubble: createLabel(overlay, "", "pin"),
  };
  const sensoryLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([SENSORY_LABEL_AT, SENSORY_LABEL_AT]),
    new THREE.LineBasicMaterial({ color: SENSORY_COLOR, transparent: true, opacity: 0.8, depthTest: false })
  );
  sensoryLine.renderOrder = 10;
  sensoryLine.frustumCulled = false;
  scene.add(sensoryLine);

  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  const bar = (icon, name, color, cls) => `
    <span style="white-space:nowrap">${icon} ${name}</span>
    <span style="height:8px;border-radius:4px;background:rgba(255,255,255,0.12);overflow:hidden"><i class="${cls}" style="display:block;height:100%;width:0;background:${color};border-radius:4px;transition:width 0.4s ease"></i></span>
    <b class="${cls}-text" style="font-weight:700;min-width:3.3em;text-align:right">—</b>`;
  hud.innerHTML = `
    <h2 class="hud__value">반응 속도 실험판</h2>
    <div class="hud__actions" style="margin:6px 0">
      <button type="button" class="hud__btn" data-act="reflex" style="min-height:42px;padding:4px 2px;font-size:14px;white-space:nowrap">🔥 뜨거운 컵</button>
      <button type="button" class="hud__btn" data-act="conscious" style="min-height:42px;padding:4px 2px;font-size:14px;white-space:nowrap">💡 보고 누르기</button>
    </div>
    <p class="hud__sub rfx-step" style="min-height:2.7em;line-height:1.35"></p>
    <p class="hud__place">반응에 걸리는 시간 (어림값)</p>
    <div class="rfx-bars" style="display:grid;grid-template-columns:auto 1fr auto;gap:4px 6px;align-items:center;margin:6px 0 2px;font-size:12.5px;color:var(--ink-soft)">
      ${bar("🔥", "척수 반사", "#ffa23a", "rfx-bar-reflex")}
      ${bar("💡", "보고 누르기", "#3ad8ff", "rfx-bar-conscious")}
      ${bar("🙋", "내 기록", "#ff6fcf", "rfx-bar-me")}
    </div>
    <button type="button" class="hud__btn rfx-pad" style="display:block;width:100%;min-height:60px;line-height:1.25;touch-action:manipulation;user-select:none;-webkit-user-select:none;transition:background-color 0.08s, border-color 0.08s"></button>
    <p class="hud__sub rfx-result" style="margin-top:6px !important;line-height:1.35"></p>`;
  overlay.append(hud);
  const $ = (s) => hud.querySelector(s);
  const stepText = $(".rfx-step");
  const pad = $(".rfx-pad");
  const result = $(".rfx-result");
  const setBar = (cls, seconds) => {
    $(`.${cls}`).style.width = `${Math.min(100, (seconds / BAR_MAX) * 100).toFixed(0)}%`;
    $(`.${cls}-text`).textContent = secondsText(seconds);
  };
  setBar("rfx-bar-reflex", REFLEX_TIME);
  setBar("rfx-bar-conscious", CONSCIOUS_TIME);

  /* ---- 반응 속도 재기: 빨강에서 초록으로 바뀌면 최대한 빨리 누른다 ---- */
  const PAD = {
    idle: ["rgba(70, 40, 4, 0.85)", "rgba(255, 214, 102, 0.8)", "#ffe9a8"],
    wait: ["#9a1f36", "#ff7088", "#ffe3e8"],
    go: ["#14a453", "#a4ffc8", "#ffffff"],
    early: ["#b8600e", "#ffc27a", "#ffffff"],
    result: ["rgba(8, 44, 70, 0.92)", "#7fd8ff", "#e6f7ff"],
  };
  const game = { state: "idle", goAt: null, shownAt: 0, timer: 0, times: [] };
  const small = (text) => `<small style="display:block;font-size:12px;opacity:0.9">${text}</small>`;
  function setPad(state, html) {
    game.state = state;
    const [bg, border, color] = PAD[state];
    pad.style.background = bg;
    pad.style.borderColor = border;
    pad.style.color = color;
    pad.innerHTML = html;
  }
  function arm() {
    window.clearTimeout(game.timer);
    game.goAt = null;
    setPad("wait", `기다려요…${small("초록이 되면 바로 눌러요")}`);
    game.timer = window.setTimeout(() => {
      game.goAt = performance.now();
      setPad("go", `지금! 눌러요!`);
      // 자리를 비웠다면 기록하지 않고 처음으로 (몇십 초짜리 기록이 평균을 망치지 않게)
      game.timer = window.setTimeout(() => setPad("idle", `앗, 놓쳤어요!${small("눌러서 다시 해요")}`), MISS_AFTER * 1000);
    }, randomWait(Math.random()) * 1000);
  }
  function press() {
    const now = performance.now();
    if (game.state === "early") return; // '너무 빨라요' 안내를 읽는 동안은 무시한다
    if (game.state === "result" && now - game.shownAt < 700) return; // 두 번 톡톡 눌러도 방금 나온 기록이 지워지지 않게
    if (game.state === "idle" || game.state === "result") {
      if (game.times.length >= 3) game.times = [];
      result.textContent = "";
      arm();
      return;
    }
    window.clearTimeout(game.timer);
    const judged = judgeTap(game.goAt, now);
    if (judged.early) {
      // 바뀌기 전에(또는 바뀌자마자 0.1초 안에) 누르면 세지 않고 다시 기다린다
      setPad("early", `너무 빨라요!${small("초록이 된 다음에 눌러요")}`);
      game.timer = window.setTimeout(arm, 1300);
      return;
    }
    game.shownAt = now;
    game.times.push(judged.seconds);
    setBar("rfx-bar-me", judged.seconds);
    const n = game.times.length;
    if (n >= 3) {
      const { average, best } = summarize(game.times);
      setBar("rfx-bar-me", average);
      setPad("result", `평균 ${secondsText(average)}${small("다시 재려면 누르세요")}`);
      result.textContent = `가장 빠른 기록 ${secondsText(best)} · 척수 반사의 약 ${timesSlower(average)}배예요. 뇌가 보고 판단하느라 걸리는 시간이에요.`;
      complete("measure");
    } else {
      setPad("result", `${secondsText(judged.seconds)}!${small(`한 번 더 (${n}/3)`)}`);
      result.textContent = `척수 반사(약 ${secondsText(REFLEX_TIME)})의 약 ${timesSlower(judged.seconds)}배 걸렸어요.`;
    }
  }
  setPad("idle", `⏱ 반응 속도 재기${small("3번 재서 평균을 내요")}`);
  pad.addEventListener(
    "pointerdown",
    (event) => {
      if (event.button !== 0) return;
      event.preventDefault(); // 길게 누를 때 글자 선택·확대가 끼어들지 않게
      press();
    },
    { signal }
  );
  pad.addEventListener(
    "keydown",
    (event) => {
      if ((event.key === "Enter" || event.key === " ") && !event.repeat) {
        event.preventDefault();
        press();
      }
    },
    { signal }
  );
  signal.addEventListener("abort", () => window.clearTimeout(game.timer));

  /* ---- 신호 보여 주기 ---- */
  let demo = null; // { kind, phase, clock(실제 초), t(신호 시간, 초), from }
  const startDemo = (kind) => {
    resume(); // 멈춘 채로 누르면 신호가 출발하지 않는다
    handFrom.copy(handAt);
    const start = kind === "reflex" ? POSE.touch : POSE.rest;
    demo = { kind, phase: "reach", clock: 0, t: 0, reach: Math.min(1, handFrom.distanceTo(start) * 1.4), start, felt: false };
  };
  $('[data-act="reflex"]').addEventListener("click", () => startDemo("reflex"), { signal });
  $('[data-act="conscious"]').addEventListener("click", () => startDemo("conscious"), { signal });

  const ease = (x) => 1 - (1 - x) ** 3;
  const size = { width: 0, height: 0 };
  const anchor = new THREE.Vector3();
  let lampGreen = 0;
  let aim = 0;
  let pressed = 0;
  let blinkClock = 0;
  let shownStep = "";
  let shownBubble = "";

  /** 신호가 달리는 동안 정보판에 쓰는 지금 단계 */
  function describe(kind, t) {
    if (kind === "reflex") {
      if (t < REFLEX_TIME) return REFLEX[stepAt(REFLEX, t).index].name;
      if (t < FEEL_TIME) return "손이 벌써 움직여요! 느낌 신호는 아직 뇌로 가는 중";
      return "이제야 뇌가 '뜨거워!' 하고 느껴요";
    }
    if (t < CONSCIOUS_TIME) return CONSCIOUS[stepAt(CONSCIOUS, t).index].name;
    return "버튼을 눌렀어요";
  }
  const SUMMARY = {
    reflex: `🔥 손 떼기 ${secondsText(REFLEX_TIME)} → '뜨거워!' ${secondsText(FEEL_TIME)}. 손이 먼저!`,
    conscious: `💡 보고 누르기까지 ${secondsText(CONSCIOUS_TIME)}. 대부분 뇌가 판단하는 시간!`,
  };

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
      const slow = state.slider; // 신호를 몇 배 느리게 보여 주는지
      for (const m of litMaterials) m.userData.lit = Math.max(0, m.userData.lit - t * 1.2);
      for (const [, s] of spotList) s.lit = Math.max(0, s.lit - t * 1.6);

      // 김: 뜨거운 컵에서 늘 조금씩 피어오른다
      steamClock += t;
      if (steamClock > 0.16) {
        steamClock = 0;
        steam.burst(steamFrom, 1, () => [(Math.random() - 0.5) * 0.08, 0.28 + Math.random() * 0.15, (Math.random() - 0.5) * 0.08], 2.6, 1.3);
      }
      steam.step(t, -0.05, 0.4);
      heatGlow.material.opacity = 0.32 + 0.08 * Math.sin(blinkClock * 3.3);

      // 눈 깜빡임
      blinkClock += t;
      const blink = blinkClock % 4.2 > 4.05 ? 0.15 : 1;
      for (const eye of eyes) eye.scale.y = blink;

      let step = "";
      let bubble = "";
      hidePulse(pulses[0]);
      hidePulse(pulses[1]);
      let muscleOn = 0;
      let aimTarget = 0;
      let pressTarget = 0;

      if (demo) {
        demo.clock += t;
        if (demo.phase === "reach") {
          // 신호를 보내기 전 준비 자세로 (보통 빠르기)
          const k = demo.reach > 0 ? Math.min(1, demo.clock / demo.reach) : 1;
          handAt.lerpVectors(handFrom, demo.start, ease(k));
          if (demo.kind === "reflex") aimTarget = ease(k);
          step = demo.kind === "reflex" ? "손을 뻗다가…" : "빨간불: 버튼 위에 손을 얹고 기다려요";
          if (k >= 1) Object.assign(demo, { phase: "signal", clock: 0, t: 0 });
        } else if (demo.phase === "signal") {
          demo.t += t / slow; // 신호 시간은 막대의 배수만큼 느리게 흐른다
          const time = demo.t;
          if (demo.kind === "reflex") {
            const s = placePulse(pulses[0], REFLEX, time, stepAt(REFLEX, time).index >= 3 ? MOTOR_COLOR : SENSORY_COLOR);
            const f = placePulse(pulses[1], FEEL, time, BRAIN_COLOR, 2); // 감각 신경까지는 반사 신호와 같은 길
            if (s && SPOT_OF[s.id]) spots[SPOT_OF[s.id]].lit = 1;
            if (f && SPOT_OF[f.id]) spots[SPOT_OF[f.id]].lit = 1;
            if (s?.kind === "muscle") muscleOn = 1;
            const move = (time - REFLEX_TIME) / MOVE_TIME.reflex;
            aimTarget = 1 - ease(THREE.MathUtils.clamp(move, 0, 1));
            if (move > 0) {
              muscleOn = Math.max(muscleOn, 1 - Math.min(1, move) * 0.4);
              handAt.lerpVectors(POSE.touch, POSE.pulled, ease(Math.min(1, move)));
            }
            if (time >= FEEL_TIME) {
              bubble = BUBBLE.feel;
              if (!demo.felt) {
                demo.felt = true;
                complete("reflex");
              }
            }
            step = describe("reflex", time);
            if (time > Math.max(REFLEX_TIME + MOVE_TIME.reflex, FEEL_TIME) + 0.01) Object.assign(demo, { phase: "hold", clock: 0 });
          } else {
            lampGreen = 1;
            const s = placePulse(pulses[0], CONSCIOUS, time, stepAt(CONSCIOUS, time).index >= 3 ? MOTOR_COLOR : SIGHT_COLOR);
            if (s && SPOT_OF[s.id]) spots[SPOT_OF[s.id]].lit = 1;
            if (s?.id === "think") bubble = BUBBLE.think;
            if (s?.kind === "muscle") muscleOn = 1;
            const move = (time - CONSCIOUS_TIME) / MOVE_TIME.conscious;
            if (move > 0) {
              muscleOn = Math.max(muscleOn, 0.6);
              handAt.lerpVectors(POSE.rest, POSE.press, ease(Math.min(1, move)));
              pressTarget = Math.min(1, move * 1.5);
            }
            step = describe("conscious", time);
            if (time > CONSCIOUS_TIME + MOVE_TIME.conscious + 0.01) Object.assign(demo, { phase: "hold", clock: 0 });
          }
        } else if (demo.phase === "hold") {
          // 결과를 잠깐 보여 준다 (보통 빠르기)
          if (demo.kind === "reflex") bubble = BUBBLE.feel;
          else {
            lampGreen = 1;
            pressTarget = 1;
          }
          if (demo.clock > 2.2) {
            handFrom.copy(handAt);
            Object.assign(demo, { phase: "return", clock: 0 });
          }
        } else {
          const k = Math.min(1, demo.clock / 1.1);
          handAt.lerpVectors(handFrom, POSE.rest, ease(k));
          if (k >= 1) demo = null;
        }
      }
      if (!demo || demo.kind !== "conscious" || demo.phase === "reach") lampGreen = 0;

      aim += (aimTarget - aim) * Math.min(1, t * 10);
      solveArm(handAt, aim);
      figure.updateMatrixWorld(true);

      // 근육: 명령을 받으면 빛나며 두꺼워진다
      muscleMaterial.emissiveIntensity = 0.1 + 1.6 * muscleOn;
      muscle.scale.set(0.1 * (1 + 0.35 * muscleOn), 0.27 * (1 - 0.1 * muscleOn), 0.085 * (1 + 0.45 * muscleOn));
      // 신경: 신호가 지나간 자리가 잠시 환하다
      for (const m of litMaterials) m.emissiveIntensity = m.userData.base + 2.2 * m.userData.lit;
      brainMaterial.emissiveIntensity = 0.22 + 0.9 * spots.brain.lit;
      eyeWhite.emissiveIntensity = 0.6 * spots.eye.lit;
      receptor.material.color.setHex(spots.skin.lit > 0.05 ? 0xffffff : 0xffd08a);
      for (const [id, s] of spotList) {
        s.sprite.visible = s.lit > 0.02;
        s.sprite.material.opacity = s.lit * (id === "brain" ? 0.55 : 0.9);
        if (id === "skin") receptor.getWorldPosition(s.sprite.position);
        else if (id === "eye") eyes[1].getWorldPosition(s.sprite.position);
        else if (id === "relay") s.sprite.position.copy(JUNCTION);
        else brain.getWorldPosition(s.sprite.position);
      }
      // 신호등과 버튼
      lens.material.emissive.copy(lampGreen ? GREEN : RED);
      lampGlow.material.color.copy(lens.material.emissive);
      lampGlow.material.opacity = lampGreen ? 0.85 : 0.3;
      pressed += (pressTarget - pressed) * Math.min(1, t * 14);
      button.position.y = 0.1 - 0.05 * pressed;
      buttonMaterial.emissiveIntensity = 0.1 + 0.9 * pressed;
      controls.update();

      /* ---- 정보판 ---- */
      const roomy = size.width > 560;
      let stepLine = `막대: 실제보다 ${slow}배 느리게 보여 줘요`;
      if (demo?.phase === "reach") stepLine = step;
      else if (demo?.phase === "signal") stepLine = `⏱ ${secondsText(demo.t)} · ${step}`;
      else if (demo) stepLine = SUMMARY[demo.kind];
      if (stepLine !== shownStep) stepText.textContent = shownStep = stepLine;

      /* ---- 이름표 ---- */
      const { width, height } = size;
      const show = !isZoomedOut(controls, 1.4);
      labels.brain.place(anchor.set(-0.15, 4.5, 0), camera, width, height, show);
      labels.spinal.place(anchor.set(-0.42, 1.75, -0.4), camera, width, height, show);
      // 신경 이름표는 팔과 손을 가리지 않게 빈자리에 둔다. 감각 신경은 아래팔까지 선으로 잇는다
      labels.sensory.place(SENSORY_LABEL_AT, camera, width, height, show && roomy);
      sensoryLine.visible = show && roomy;
      fore.localToWorld(anchor.set(0, FORE * 0.55, 0));
      sensoryLine.geometry.attributes.position.setXYZ(0, anchor.x, anchor.y, anchor.z);
      sensoryLine.geometry.attributes.position.needsUpdate = true;
      upper.localToWorld(anchor.set(0, UPPER * 0.5, 0)).add(MOTOR_LABEL_SHIFT);
      labels.motor.place(anchor, camera, width, height, show && roomy);
      if (bubble !== shownBubble) {
        shownBubble = bubble;
        if (bubble) labels.bubble.el.textContent = bubble;
      }
      labels.bubble.place(anchor.set(-1.05, 3.85, 0.2), camera, width, height, bubble !== "");
    },
  };
}
