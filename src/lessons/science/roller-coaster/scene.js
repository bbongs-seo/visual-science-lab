import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { addTouchTarget, applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { createSkyDome, fbm, paintTexture, seededRandom, tileNoise, useStudioLight } from "../../../shared/three/look.js";
import { energySplit, G, loopTopOk, speedAt, toKmh } from "../../../shared/energy.js";

/* 길이 단위는 m. 레일은 실제 크기로 만들고, 카메라가 차를 따라다녀 작게 보이지 않게 한다 */
const MASS = 1000; // 차와 사람 (kg)
const MU = 0.03; // 바퀴 마찰 + 공기 저항: 1m 달릴 때마다 높이 3cm 만큼의 에너지를 잃는다
const LIFT_V = 5; // 체인 리프트 빠르기 (m/s)
const BASE_Y = 2; // 역과 골짜기의 레일 높이
const STEP = 0.25; // 레일을 그려 나가는 한 걸음
const DS = 0.5; // 레일 표 간격
const STATION = 22; // 역 길이
const LOAD = 13; // 손님을 태우는 자리
const LOOP_RB = 26; // 물방울 고리 아래쪽 반지름: 크게 휘어 아래에서 덜 눌린다
const LOOP_RT = 10; // 고리 꼭대기 반지름
const LOOP_DRIFT = 3.6; // 고리를 돌며 옆으로 비켜 나는 거리: 나가는 레일이 들어오는 레일과 부딪히지 않게
const CAR_GAP = 3.3; // 두 칸 사이
const FAST = 2.5; // 역·체인 구간 빨리 감기
const TRANSFER_V = 12; // 브레이크 뒤 바퀴 모터가 역까지 데려가는 빠르기
const TRANSFER_FAST = 5;
const BRAKE_DECEL = 15;
const RESCUE_AFTER = 12; // 되돌아온 차를 역으로 데려오기까지 (화면 초)
const GAUGE_W = 104;
const LOOK_AHEAD = 18; // 카메라가 차보다 앞서 바라보는 거리

const RAIL_COLOR = 0xe8352b;
const fmt = (n) => Math.round(n).toLocaleString("ko-KR");
const kJ = (h) => (MASS * G * h) / 1000; // 높이로 나타낸 에너지(m) → kJ

/* ---------------- 레일 모양 ---------------- */

/** 거북이처럼 앞으로 걸으며 레일 가운데 선을 그린다. 언덕·내리막은 정해진 반지름의 원호로 이어
   어디서나 휘는 정도를 알 수 있다 (몸무게 느낌 계산). 첫 언덕 높이 H 에 맞춰 체인과 내리막 길이를 정한다 */
function buildTrack(H) {
  const raw = [];
  const marks = {};
  let x = 0;
  let y = BASE_Y;
  let z = 0;
  let pitch = 0;
  let yaw = 0;
  const put = () => raw.push(x, y, z, pitch, yaw);
  const advance = (ds, dPitch, dYaw, dz = 0) => {
    pitch += dPitch / 2; // 가운데 방향으로 걸어 원호가 정확해진다
    yaw += dYaw / 2;
    const c = Math.cos(pitch);
    x += Math.cos(yaw) * c * ds;
    y += Math.sin(pitch) * ds;
    z += -Math.sin(yaw) * c * ds + dz;
    pitch += dPitch / 2;
    yaw += dYaw / 2;
    put();
  };
  const mark = (name) => (marks[name] = raw.length / 5 - 1);
  const straight = (length) => {
    const n = Math.max(1, Math.ceil(length / STEP));
    for (let i = 0; i < n; i += 1) advance(length / n, 0, 0);
  };
  const bend = (to, radius) => {
    const length = Math.abs(to - pitch) * radius;
    const n = Math.max(1, Math.ceil(length / STEP));
    const d = (to - pitch) / n;
    for (let i = 0; i < n; i += 1) advance(length / n, d, 0);
  };
  const turn = (angle, radius) => {
    const n = Math.ceil((Math.abs(angle) * radius) / STEP);
    for (let i = 0; i < n; i += 1) advance((Math.abs(angle) * radius) / n, 0, angle / n);
  };
  const rad = THREE.MathUtils.degToRad;

  put();
  straight(STATION);
  mark("liftStart");
  // 체인 언덕: 45° 로 오른다. 원호 두 개가 오르는 높이를 빼고 남은 만큼 곧게 오른다
  const liftArcs = (16 + 14) * (1 - Math.cos(rad(45)));
  bend(rad(45), 16);
  straight((H - BASE_Y - liftArcs) / Math.sin(rad(45)));
  bend(0, 14);
  mark("crest");
  straight(2);
  // 첫 내리막: 65° 로 떨어진 뒤 큰 원호로 부드럽게 빠져나온다
  const dropArcs = (10 + 32) * (1 - Math.cos(rad(65)));
  bend(-rad(65), 10);
  straight(Math.max(0, H - BASE_Y - dropArcs) / Math.sin(rad(65)));
  bend(0, 32);
  straight(8);
  mark("loopStart");
  // 물방울 고리: 진행 방향 φ 에 따라 반지름이 아래 LOOP_RB 에서 꼭대기 LOOP_RT 로 바뀐다
  const loopN = Math.ceil((Math.PI * 2 * LOOP_RB) / STEP);
  for (let i = 0; i < loopN; i += 1) {
    const phi = ((i + 0.5) / loopN) * Math.PI * 2;
    const rho = LOOP_RT + (LOOP_RB - LOOP_RT) * Math.cos(phi / 2) ** 2;
    advance(rho * ((Math.PI * 2) / loopN), (Math.PI * 2) / loopN, 0, LOOP_DRIFT / loopN);
  }
  pitch = 0;
  mark("loopEnd");
  straight(6);
  // 낙타 등 언덕: 꼭대기를 반지름 50m 로 둥글게 해 기본 높이에서 몸이 살짝 뜬다 (에어타임)
  bend(rad(35), 40);
  straight(5);
  mark("camelUp");
  bend(-rad(35), 50);
  mark("camelDown");
  straight(5);
  bend(0, 40);
  straight(10);
  mark("brakeStart");
  straight(30);
  mark("brakeEnd");
  straight(8);
  turn(Math.PI, 16);
  straight(x); // 출발한 x 까지 돌아온다
  turn(Math.PI, -z / 2); // 역 앞 레일(z = 0)로 들어간다

  // 같은 간격으로 다시 뽑는다: 맨 앞 차 한 점의 위치 s 로 어디든 바로 찾는다
  const count = raw.length / 5;
  const cum = new Float64Array(count + 1);
  for (let i = 1; i <= count; i += 1) {
    const a = (i - 1) * 5;
    const b = (i % count) * 5;
    cum[i] = cum[i - 1] + Math.hypot(raw[b] - raw[a], raw[b + 1] - raw[a + 1], raw[b + 2] - raw[a + 2]);
  }
  const L = cum[count];
  const N = Math.round(L / DS);
  const ds = L / N;
  const P = new Float32Array(N * 3);
  const T = new Float32Array(N * 3);
  const U = new Float32Array(N * 3);
  const shiftX = -raw[marks.loopStart * 5]; // 고리 입구가 x = 0
  let j = 0;
  for (let i = 0; i < N; i += 1) {
    const s = i * ds;
    while (cum[j + 1] < s) j += 1;
    const f = (s - cum[j]) / (cum[j + 1] - cum[j] || 1);
    const a = j * 5;
    const b = ((j + 1) % count) * 5;
    P[i * 3] = raw[a] + (raw[b] - raw[a]) * f + shiftX;
    P[i * 3 + 1] = raw[a + 1] + (raw[b + 1] - raw[a + 1]) * f;
    P[i * 3 + 2] = raw[a + 2] + (raw[b + 2] - raw[a + 2]) * f;
    // 고리를 다 돌면 각도가 2π 에서 0 으로, 한 바퀴 돌아오면 방향이 2π 에서 0 으로 건너뛴다: 가까운 쪽으로 섞는다
    const wrap = (d) => d - Math.round(d / (Math.PI * 2)) * Math.PI * 2;
    const p = raw[a + 3] + wrap(raw[b + 3] - raw[a + 3]) * f;
    const w = raw[a + 4] + wrap(raw[b + 4] - raw[a + 4]) * f;
    T.set([Math.cos(p) * Math.cos(w), Math.sin(p), -Math.cos(p) * Math.sin(w)], i * 3);
    U.set([-Math.sin(p) * Math.cos(w), Math.cos(p), Math.sin(p) * Math.sin(w)], i * 3);
  }
  // 휘는 정도(곡률 벡터): 진행 방향이 바뀌는 빠르기. 몸무게 느낌을 구할 때 쓴다
  const K = new Float32Array(N * 3);
  for (let i = 0; i < N; i += 1) {
    const a = ((i + 1) % N) * 3;
    const b = ((i - 1 + N) % N) * 3;
    for (let k = 0; k < 3; k += 1) K[i * 3 + k] = (T[a + k] - T[b + k]) / (2 * ds);
  }
  const S = Object.fromEntries(Object.entries(marks).map(([name, index]) => [name, cum[index]]));
  S.camelTop = (S.camelUp + S.camelDown) / 2;
  let top = Math.round(S.loopStart / ds);
  for (let i = top; i < S.loopEnd / ds; i += 1) if (P[i * 3 + 1] > P[top * 3 + 1]) top = i;
  S.loopTop = top * ds;
  S.load = LOAD;
  return { H, N, ds, L, P, T, U, K, S };
}

/** 레일 표에서 위치 s 의 값 (앞뒤 표를 섞는다) */
function sampler(track) {
  return (array, s, out) => {
    const u = (((s % track.L) + track.L) % track.L) / track.ds;
    const i = Math.floor(u) % track.N;
    const k = (i + 1) % track.N;
    const f = u - Math.floor(u);
    return out.set(
      array[i * 3] + (array[k * 3] - array[i * 3]) * f,
      array[i * 3 + 1] + (array[k * 3 + 1] - array[i * 3 + 1]) * f,
      array[i * 3 + 2] + (array[k * 3 + 2] - array[i * 3 + 2]) * f
    );
  };
}

/** 레일 한 줄: 가운데 선에서 옆(lat)·위(up)로 비켜 난 관. 표를 따라 원을 이어 붙인다 (고리에서도 뒤집히지 않는다) */
function tubeGeometry(track, lat, up, radius, radial = 8) {
  const { N, P, T, U } = track;
  const position = new Float32Array(N * radial * 3);
  const normal = new Float32Array(N * radial * 3);
  const left = new THREE.Vector3();
  const t = new THREE.Vector3();
  const u = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < N; i += 1) {
    t.fromArray(T, i * 3);
    u.fromArray(U, i * 3);
    left.crossVectors(u, t);
    for (let k = 0; k < radial; k += 1) {
      const a = (k / radial) * Math.PI * 2;
      n.copy(left).multiplyScalar(Math.cos(a)).addScaledVector(u, Math.sin(a));
      const o = (i * radial + k) * 3;
      normal.set([n.x, n.y, n.z], o);
      position[o] = P[i * 3] + left.x * lat + u.x * up + n.x * radius;
      position[o + 1] = P[i * 3 + 1] + left.y * lat + u.y * up + n.y * radius;
      position[o + 2] = P[i * 3 + 2] + left.z * lat + u.z * up + n.z * radius;
    }
  }
  const index = [];
  for (let i = 0; i < N; i += 1) {
    const j = (i + 1) % N;
    for (let k = 0; k < radial; k += 1) {
      const k2 = (k + 1) % radial;
      const a = i * radial + k;
      const b = j * radial + k;
      const c = j * radial + k2;
      const d = i * radial + k2;
      index.push(a, d, b, b, d, c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  geometry.setIndex(index);
  return geometry;
}

/** s0~s1 구간의 납작한 띠 (체인, 눌러 보는 자리). v 는 길이(m) / repeat */
function stripGeometry(track, s0, s1, width, up, repeat = 1) {
  const at = sampler(track);
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const u = new THREE.Vector3();
  const left = new THREE.Vector3();
  const n = Math.ceil((s1 - s0) / track.ds);
  const position = [];
  const uv = [];
  const index = [];
  for (let i = 0; i <= n; i += 1) {
    const s = s0 + ((s1 - s0) * i) / n;
    at(track.P, s, p);
    at(track.T, s, t);
    at(track.U, s, u).normalize();
    left.crossVectors(u, t).normalize();
    for (const side of [-1, 1]) {
      position.push(p.x + left.x * side * width / 2 + u.x * up, p.y + left.y * side * width / 2 + u.y * up, p.z + left.z * side * width / 2 + u.z * up);
      uv.push(side > 0 ? 1 : 0, (s - s0) / repeat);
    }
    if (i < n) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/* ---------------- 질감 ---------------- */

const grassTexture = () => {
  const noise = tileNoise(301, 32);
  const random = seededRandom(303);
  return paintTexture("coaster-grass", {
    size: 256,
    repeat: 140,
    pixel(u, v) {
      const k = fbm(noise, u * 16, v * 16, 4);
      const j = (random() - 0.5) * 18;
      const w = 200 + 55 * k + j; // 땅 색(꼭짓점 색)에 곱해지는 밝은 풀 결
      return [w, w, w * 0.92];
    },
  });
};

/** 체인 고리: 길이 방향으로 되풀이되는 쇠사슬 */
const chainTexture = () =>
  paintTexture("coaster-chain", {
    size: 64,
    paint(ctx, size) {
      ctx.fillStyle = "#2a2d36";
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = "#a9adb8";
      ctx.lineWidth = 7;
      ctx.strokeRect(size * 0.22, size * 0.06, size * 0.56, size * 0.44);
      ctx.strokeStyle = "#7c808c";
      ctx.beginPath();
      ctx.moveTo(size / 2, size * 0.5);
      ctx.lineTo(size / 2, size);
      ctx.stroke();
    },
  });

/** 줄무늬 천막 */
const stripeTexture = (key, a, b, stripes = 8) =>
  paintTexture(key, {
    size: 128,
    paint(ctx, size) {
      for (let i = 0; i < stripes; i += 1) {
        ctx.fillStyle = i % 2 ? b : a;
        ctx.fillRect((i * size) / stripes, 0, size / stripes + 1, size);
      }
    },
  });

/* ---------------- 놀이공원 ---------------- */

/** 땅: 놀이공원은 평평하고, 멀리 둘레에는 숲 언덕이 둘러싸 지평선에 깊이를 준다 */
function createGround() {
  const noise = tileNoise(321, 32);
  const geometry = new THREE.PlaneGeometry(2400, 2400, 160, 160).rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  const c = new THREE.Color();
  const lawn = new THREE.Color(0x7fb95a);
  const meadow = new THREE.Color(0x5f9a45);
  const forest = new THREE.Color(0x3f7044);
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const d = Math.hypot(x / 1.2, z + 60);
    const hill = THREE.MathUtils.smoothstep(d, 330, 620) * (25 + 70 * fbm(noise, x * 0.004 + 3, z * 0.004 + 7, 4));
    position.setY(i, hill);
    c.copy(lawn).lerp(meadow, fbm(noise, x * 0.01, z * 0.01, 3));
    c.lerp(forest, THREE.MathUtils.smoothstep(d, 260, 420));
    c.toArray(colors, i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const ground = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: grassTexture(), vertexColors: true, roughness: 0.95 }));
  ground.receiveShadow = true;
  return ground;
}

/** 두 점 사이에 기둥 하나: 길이 1 짜리 원기둥을 늘리고 돌려 놓는 행렬 */
const legMatrix = (() => {
  const mid = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);
  return (m, a, b, radius) => {
    dir.subVectors(b, a);
    const length = dir.length();
    q.setFromUnitVectors(yAxis, dir.normalize());
    return m.compose(mid.addVectors(a, b).multiplyScalar(0.5), q, scale.set(radius, length, radius));
  };
})();

/** 롤러코스터 차 한 칸: 앞이 +z, 위가 +y. 손님 넷이 두 줄로 앉아 팔을 든다 */
function createCar(color, seed) {
  const car = new THREE.Group();
  const random = seededRandom(seed);
  const paint = new THREE.MeshStandardMaterial({ color, metalness: 0.3, roughness: 0.3 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x23252e, roughness: 0.6, metalness: 0.3 });
  const trim = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
  const body = new THREE.Mesh(new RoundedBoxGeometry(1.8, 0.8, 2.6, 4, 0.24), paint);
  body.position.set(0, 0.8, -0.1);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.9, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), paint);
  nose.rotation.x = Math.PI / 2;
  nose.scale.set(1, 0.75, 0.45);
  nose.position.set(0, 0.8, 1.15);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.12, 2.3), trim);
  stripe.position.set(0, 0.62, -0.1);
  const bogie = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.3, 2.2), dark);
  bogie.position.set(0, 0.28, 0);
  car.add(body, nose, stripe, bogie);
  const wheel = new THREE.CylinderGeometry(0.17, 0.17, 0.16, 12).rotateZ(Math.PI / 2);
  for (const [wx, wz] of [[-0.6, 0.85], [0.6, 0.85], [-0.6, -0.85], [0.6, -0.85]]) {
    const w = new THREE.Mesh(wheel, dark);
    w.position.set(wx, 0.17, wz);
    car.add(w);
  }

  const seatGeometry = new RoundedBoxGeometry(1.5, 0.5, 0.18, 2, 0.06); // 낮은 등받이: 타 보기 화면에서 앞이 잘 보이게
  const torsoGeometry = new THREE.CapsuleGeometry(0.2, 0.32, 4, 10);
  const headGeometry = new THREE.SphereGeometry(0.19, 16, 12);
  const hairGeometry = new THREE.SphereGeometry(0.2, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const armGeometry = new THREE.CapsuleGeometry(0.06, 0.5, 3, 6).translate(0, 0.3, 0);
  const shirts = [0xff5a6e, 0x4a7dff, 0x8a5cff, 0x2fbf71, 0xff9a1f, 0x19b5d8];
  const skins = [0xf1c9a0, 0xc68642, 0xffdbac, 0x8d5524, 0xe0ac69];
  const hairs = [0x2a1a10, 0x111111, 0x6b3a1e, 0xd8a24a];
  const arms = [];
  for (const rowZ of [0.35, -0.75]) {
    const seat = new THREE.Mesh(seatGeometry, dark);
    seat.position.set(0, 1.35, rowZ - 0.32);
    car.add(seat);
    for (const side of [-1, 1]) {
      const pick = (list) => list[Math.floor(random() * list.length)];
      const shirt = new THREE.MeshStandardMaterial({ color: pick(shirts), roughness: 0.7 });
      const skin = new THREE.MeshStandardMaterial({ color: pick(skins), roughness: 0.6 });
      const torso = new THREE.Mesh(torsoGeometry, shirt);
      torso.position.set(side * 0.38, 1.45, rowZ);
      const head = new THREE.Mesh(headGeometry, skin);
      head.position.set(side * 0.38, 1.98, rowZ);
      const hair = new THREE.Mesh(hairGeometry, new THREE.MeshStandardMaterial({ color: pick(hairs), roughness: 0.8 }));
      hair.position.copy(head.position).add(new THREE.Vector3(0, 0.02, -0.03));
      hair.rotation.x = -0.35;
      car.add(torso, head, hair);
      for (const out of [-1, 1]) {
        const arm = new THREE.Mesh(armGeometry, skin);
        arm.position.set(side * 0.38 + out * 0.2, 1.68, rowZ);
        arm.userData.out = out;
        car.add(arm);
        arms.push(arm);
      }
    }
  }
  car.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  car.userData.arms = arms;
  car.userData.body = body;
  return car;
}

/** 대관람차: 바퀴만 돌고 곤돌라는 늘 아래로 매달린다 */
function createFerrisWheel() {
  const group = new THREE.Group();
  const R = 24;
  const white = new THREE.MeshStandardMaterial({ color: 0xf6f2ea, roughness: 0.5, metalness: 0.2 });
  const wheel = new THREE.Group();
  wheel.position.y = R + 6;
  for (const zz of [-0.9, 0.9]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.32, 8, 96), white);
    rim.position.z = zz;
    wheel.add(rim);
  }
  const spoke = new THREE.CylinderGeometry(0.1, 0.1, R * 2, 5);
  for (let i = 0; i < 12; i += 1) {
    const s = new THREE.Mesh(spoke, white);
    s.rotation.z = (i / 12) * Math.PI;
    wheel.add(s);
  }
  // 둘레 전구: 스스로 빛나는 작은 구
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.32, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff1b0 }), 48);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 48; i += 1) {
    const a = (i / 48) * Math.PI * 2;
    bulbs.setMatrixAt(i, m.makeTranslation(Math.cos(a) * R, Math.sin(a) * R, 1.2));
  }
  wheel.add(bulbs);
  const colors = [0xff5a6e, 0xffc531, 0x2fbf71, 0x4a7dff, 0xff9a1f, 0x8a5cff];
  const gondolas = [];
  const cabin = new RoundedBoxGeometry(2.4, 2.2, 2.4, 2, 0.4);
  for (let i = 0; i < 12; i += 1) {
    const g = new THREE.Mesh(cabin, new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.45 }));
    g.userData.angle = (i / 12) * Math.PI * 2;
    gondolas.push(g);
    group.add(g);
  }
  const leg = new THREE.CylinderGeometry(0.45, 0.6, 1, 8);
  for (const side of [-1, 1]) {
    for (const zz of [-2.4, 2.4]) {
      const l = new THREE.Mesh(leg, white);
      legMatrix(l.matrix, new THREE.Vector3(side * 13, 0, zz), new THREE.Vector3(0, R + 6, zz * 0.4), 1);
      l.matrixAutoUpdate = false;
      group.add(l);
    }
  }
  group.add(wheel);
  return {
    group,
    turn(angle) {
      wheel.rotation.z = angle;
      for (const g of gondolas) {
        const a = g.userData.angle + angle;
        g.position.set(Math.cos(a) * R, R + 6 + Math.sin(a) * R - 1.6, 0);
      }
    },
  };
}

/** 줄무늬 천막 (놀이공원 매점) */
function createTent(a, b, key) {
  const tent = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ map: stripeTexture(key, a, b, 12), roughness: 0.7 });
  const roof = new THREE.Mesh(new THREE.ConeGeometry(5, 4, 12, 1, true), cloth);
  roof.position.y = 6;
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 4, 12, 1, true), new THREE.MeshStandardMaterial({ color: 0xfff4e0, roughness: 0.8, side: THREE.DoubleSide }));
  wall.position.y = 2;
  const flag = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.2, 4), new THREE.MeshStandardMaterial({ color: a }));
  flag.position.y = 8.6;
  tent.add(roof, wall, flag);
  tent.traverse((o) => o.isMesh && (o.castShadow = true));
  return tent;
}

/** 손님이 타는 역: 지붕 아래 승강장 */
function createStation() {
  const station = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.BoxGeometry(STATION + 4, 2.2, 4), new THREE.MeshStandardMaterial({ color: 0xd9cdb8, roughness: 0.85 }));
  deck.position.set(0, 1.1, -3);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(STATION + 6, 0.4, 9.5), new THREE.MeshStandardMaterial({ map: stripeTexture("coaster-roof", "#ff5a4e", "#fff4e6", 16), roughness: 0.6 }));
  roof.position.set(0, 7.2, -1.6);
  station.add(deck, roof);
  const post = new THREE.CylinderGeometry(0.18, 0.18, 7, 8);
  const white = new THREE.MeshStandardMaterial({ color: 0xf6f2ea, roughness: 0.5 });
  for (const px of [-STATION / 2 - 2, 0, STATION / 2 + 2]) {
    for (const pz of [-5.6, 2.6]) {
      const p = new THREE.Mesh(post, white);
      p.position.set(px, 3.5, pz);
      station.add(p);
    }
  }
  station.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true));
  return station;
}

/* ---------------- 정보판 ---------------- */

const GAUGE_SVG = `
  <svg class="gauge" viewBox="0 0 200 92" role="img" aria-label="위치 에너지, 운동 에너지, 열과 소리로 바뀐 에너지와 그 합">
    <rect width="200" height="92" fill="#0d1436"/>
    <text x="8" y="13" font-size="9.5" fill="#9aa6d6">에너지 (차와 사람 1,000kg)</text>
    <text x="8" y="29" font-size="10.5" fill="#bfe0ff">위치</text>
    <rect x="46" y="20" width="${GAUGE_W}" height="11" rx="5.5" fill="#1e2a5c"/>
    <rect class="cst-g-pe" x="46" y="20" width="0" height="11" rx="5.5" fill="#4aa8ff"/>
    <text class="cst-t-pe" x="194" y="29" text-anchor="end" font-size="10" fill="#bfe0ff"></text>
    <text x="8" y="45" font-size="10.5" fill="#ffe2a8">운동</text>
    <rect x="46" y="36" width="${GAUGE_W}" height="11" rx="5.5" fill="#1e2a5c"/>
    <rect class="cst-g-ke" x="46" y="36" width="0" height="11" rx="5.5" fill="#ffb020"/>
    <text class="cst-t-ke" x="194" y="45" text-anchor="end" font-size="10" fill="#ffe2a8"></text>
    <text x="8" y="61" font-size="10" fill="#ffc6d2">열·소리</text>
    <rect x="46" y="52" width="${GAUGE_W}" height="11" rx="5.5" fill="#1e2a5c"/>
    <rect class="cst-g-heat" x="46" y="52" width="0" height="11" rx="5.5" fill="#ff6b8b"/>
    <text class="cst-t-heat" x="194" y="61" text-anchor="end" font-size="10" fill="#ffc6d2"></text>
    <line x1="8" y1="70" x2="192" y2="70" stroke="#fff" stroke-opacity="0.14"/>
    <text x="8" y="84" font-size="10.5" fill="#e8ecff">합계</text>
    <rect x="46" y="75" width="${GAUGE_W}" height="11" rx="2" fill="#1e2a5c"/>
    <rect class="cst-s-pe" x="46" y="75" width="0" height="11" fill="#4aa8ff"/>
    <rect class="cst-s-ke" x="46" y="75" width="0" height="11" fill="#ffb020"/>
    <rect class="cst-s-heat" x="46" y="75" width="0" height="11" fill="#ff6b8b"/>
    <text class="cst-t-sum" x="194" y="84" text-anchor="end" font-size="10" fill="#e8ecff"></text>
  </svg>`;

/* ---------------- 장면 ---------------- */

export function createScene({ canvas, overlay, complete, signal }) {
  const scene = new THREE.Scene();
  useStudioLight(scene, 0.4);
  scene.fog = new THREE.Fog(0xc6def2, 260, 1100);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.3, 2000);
  const controls = createOrbitControls(camera, canvas, { minDistance: 14, maxDistance: 240 });
  controls.maxPolarAngle = Math.PI / 2 - 0.05; // 땅 밑으로 들어가지 않게
  const framing = {
    direction: new THREE.Vector3(0.45, 0.07, 1).normalize(), // 낮게 올려다봐 레일이 하늘을 배경으로 높이 솟아 보인다
    wideTargetX: 0,
    narrowTargetX: 0,
    wideDistance: 66,
    narrowDistance: 104,
    targetY: 0,
    narrowTargetY: 11, // 좁은 화면에서는 위쪽 정보판 아래로 차를 내려 보이게 한다
  };

  // 맑은 오후 하늘: 해는 카메라 왼쪽 뒤에서 비춰 레일 앞면이 밝다
  const lightDir = new THREE.Vector3(-0.45, 0.72, 0.52).normalize();
  scene.add(
    createSkyDome({ top: 0x2a68d0, horizon: 0xd4ebff, bottom: 0xcfe4f6, exponent: 0.5, sunDir: [-0.6, 0.35, -0.72], sunColor: 0xfff2d0, sunSize: 0.01, sunGlow: 0.7, haze: 0.35 })
  );
  scene.add(new THREE.HemisphereLight(0xe6f3ff, 0x5f8a45, 1.1));
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 400 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);

  /* ---- 땅 ---- */
  scene.add(createGround());

  // 레일이 차지하는 땅: 가장 높은 언덕일 때 가장 넓다. 나무·천막은 이 밖에 둔다
  const widest = buildTrack(60);
  let minX = Infinity;
  let maxX = -Infinity;
  for (let i = 0; i < widest.N; i += 1) {
    minX = Math.min(minX, widest.P[i * 3]);
    maxX = Math.max(maxX, widest.P[i * 3]);
  }
  const midX = (minX + maxX) / 2;
  const pond = new THREE.Mesh(
    new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x4e9ad0, roughness: 0.12, metalness: 0.1, envMapIntensity: 1.3 })
  );
  pond.scale.set(70, 1, 8);
  pond.position.set(midX + 30, 0.04, -13);
  pond.receiveShadow = true;
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe6d6b8, roughness: 0.9 }));
  plaza.scale.set(30, 1, 13);
  plaza.position.y = 0.03;
  plaza.receiveShadow = true;
  scene.add(pond, plaza);

  // 나무: 레일 둘레 바깥으로 무리 지어 심는다
  {
    const random = seededRandom(311);
    const noise = tileNoise(313, 32);
    const spots = [];
    while (spots.length < 170) {
      const x = minX - 120 + random() * (maxX - minX + 240);
      const z = -190 + random() * 240;
      if (x > minX - 22 && x < maxX + 22 && z > -52 && z < 18) continue;
      if (z > 18 && z < 110 && x > minX - 60 && x < maxX + 60) continue; // 카메라와 레일 사이는 비워 둔다
      if (Math.hypot(x - (midX + 40), z + 112) < 34) continue; // 대관람차 자리
      if (fbm(noise, x * 0.02 + 9, z * 0.02 + 3, 3) < 0.42) continue;
      spots.push({ x, z, s: 2.6 + random() * 2.2, tint: random(), turn: random() * 6 });
    }
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.28, 1.6, 6).translate(0, 0.8, 0), new THREE.MeshStandardMaterial({ color: 0x6a4a2e, roughness: 0.9 }), spots.length);
    const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1).translate(0, 2.1, 0), new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true }), spots.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const c = new THREE.Color();
    spots.forEach((t, i) => {
      m.compose(new THREE.Vector3(t.x, 0, t.z), q.setFromEuler(new THREE.Euler(0, t.turn, 0)), new THREE.Vector3(t.s, t.s, t.s));
      trunks.setMatrixAt(i, m);
      crowns.setMatrixAt(i, m);
      crowns.setColorAt(i, c.setHSL(0.25 + t.tint * 0.08, 0.5, 0.3 + t.tint * 0.12));
    });
    trunks.castShadow = crowns.castShadow = true;
    scene.add(trunks, crowns);
  }

  const ferris = createFerrisWheel();
  ferris.group.position.set(midX + 40, 0, -112);
  scene.add(ferris.group);
  for (const [tx, tz, a, b, key] of [[midX - 40, -78, "#ff5a6e", "#fff4e6", "coaster-tent-a"], [midX - 18, -86, "#3d8bff", "#fff4e6", "coaster-tent-b"], [midX + 90, -70, "#ffc531", "#ff5a4e", "coaster-tent-c"]]) {
    const tent = createTent(a, b, key);
    tent.position.set(tx, 0, tz);
    scene.add(tent);
  }

  /* ---- 레일 (첫 언덕 높이가 바뀌면 다시 만든다) ---- */
  const railMaterial = new THREE.MeshStandardMaterial({ color: RAIL_COLOR, metalness: 0.35, roughness: 0.32 });
  const spineMaterial = new THREE.MeshStandardMaterial({ color: 0xc92a22, metalness: 0.3, roughness: 0.4 });
  const rails = [new THREE.Mesh(undefined, railMaterial), new THREE.Mesh(undefined, railMaterial), new THREE.Mesh(undefined, spineMaterial)];
  rails.forEach((r) => (r.castShadow = r.receiveShadow = true));
  const tieGeometry = mergeGeometries([new THREE.BoxGeometry(1.5, 0.12, 0.22), new THREE.BoxGeometry(0.14, 0.55, 0.16).translate(0, -0.32, 0)]);
  const ties = new THREE.InstancedMesh(tieGeometry, new THREE.MeshStandardMaterial({ color: 0x3a3f4a, roughness: 0.6, metalness: 0.4 }), 900);
  ties.castShadow = true;
  const supports = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 10), new THREE.MeshStandardMaterial({ color: 0xf3efe6, roughness: 0.55, metalness: 0.15 }), 700);
  supports.castShadow = supports.receiveShadow = true;
  const fins = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.4, 0.9), new THREE.MeshStandardMaterial({ color: 0x9aa3ad, metalness: 0.75, roughness: 0.3 }), 40);
  const chainTex = chainTexture();
  const chain = new THREE.Mesh(undefined, new THREE.MeshStandardMaterial({ map: chainTex, roughness: 0.5, metalness: 0.6, side: THREE.DoubleSide }));
  // 처음 높이를 나타내는 점선: 마찰이 없으면 차는 언제든 이 높이까지 올라갈 수 있다
  const dashes = new THREE.InstancedMesh(new THREE.BoxGeometry(2.2, 0.28, 0.28), new THREE.MeshBasicMaterial({ color: 0xfff08a, transparent: true, opacity: 0.85 }), 120);
  const station = createStation();
  scene.add(...rails, ties, supports, fins, chain, dashes, station);

  // 눌러 보는 자리 (가는 체인·브레이크도 누르기 쉽게 넓은 보이지 않는 띠)
  const hitMaterial = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const liftHit = new THREE.Mesh(undefined, hitMaterial);
  liftHit.visible = false;
  liftHit.userData.body = {
    id: "chain",
    title: "⛓️ 체인 리프트",
    text: "롤러코스터가 달릴 에너지를 넣어 주는 곳은 여기뿐이에요. 체인이 차를 꼭대기까지 끌어올리며 위치 에너지를 채워 줘요. 그 뒤로는 엔진 없이 이 에너지만으로 끝까지 달려요.",
  };
  const brakeHit = new THREE.Mesh(undefined, hitMaterial);
  brakeHit.visible = false;
  brakeHit.userData.body = {
    id: "brake",
    title: "🛑 브레이크",
    text: "차 밑의 브레이크가 레일 가운데 쇠 판을 양쪽에서 꽉 집어 속도를 줄여요. 일부러 마찰을 써서 남은 운동 에너지를 열로 바꾸는 거예요.",
  };
  scene.add(liftHit, brakeHit);

  const cars = [createCar(0xffc531, 7), createCar(0x24c1b4, 19)];
  scene.add(...cars);
  const carBody = cars[0].userData.body;
  carBody.userData.body = {
    id: "car",
    title: "🎢 롤러코스터 차",
    text: "이 차에는 엔진이 없어요! 첫 언덕 꼭대기에서 받은 위치 에너지가 운동 에너지로 바뀌며 달려요. 무거워도 가벼워도 같은 높이에서 내려오면 빠르기는 같아요.",
  };
  const pickTargets = [addTouchTarget(carBody, 3.2), liftHit, brakeHit];

  let track = null;
  let at = null;
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const u = new THREE.Vector3();
  const left = new THREE.Vector3();
  const m = new THREE.Matrix4();

  /** 첫 언덕 높이 H 로 레일·기둥·체인·점선을 다시 만든다 */
  function build(H) {
    track = buildTrack(H);
    at = sampler(track);
    const { S } = track;
    rails[0].geometry.dispose();
    rails[1].geometry.dispose();
    rails[2].geometry.dispose();
    rails[0].geometry = tubeGeometry(track, 0.62, 0, 0.1);
    rails[1].geometry = tubeGeometry(track, -0.62, 0, 0.1);
    rails[2].geometry = tubeGeometry(track, 0, -0.62, 0.28, 10);

    let n = 0;
    for (let s = 0; s < track.L && n < ties.instanceMatrix.count; s += 1.5) {
      frame(s);
      ties.setMatrixAt(n, m.makeBasis(left, u, t).setPosition(p));
      n += 1;
    }
    ties.count = n;
    ties.instanceMatrix.needsUpdate = true;

    // 기둥: 6m 마다 레일 밑에서 땅까지. 높으면 A 자로 벌려 세운다. 역·고리 안쪽은 건너뛴다
    n = 0;
    const top = new THREE.Vector3();
    const foot = new THREE.Vector3();
    const side = new THREE.Vector3();
    const addLeg = (a, b, r) => {
      if (n < supports.instanceMatrix.count) supports.setMatrixAt(n++, legMatrix(m, a, b, r));
    };
    const addSupport = (s) => {
      frame(s);
      top.copy(p).addScaledVector(u, -0.85);
      const h = top.y;
      if (h < 0.4) return;
      if (h < 12) {
        addLeg(foot.set(top.x, 0, top.z), top, 0.3);
        return;
      }
      side.set(left.x, 0, left.z).normalize().multiplyScalar(h * 0.14);
      addLeg(foot.copy(top).add(side).setY(0), top, 0.32);
      addLeg(foot.copy(top).sub(side).setY(0), top, 0.32);
      for (let k = 1; k * 10 < h - 3; k += 1) {
        const f = (k * 10) / h; // 같은 높이에서 두 다리를 잇는 가로대
        const a = top.clone().lerp(foot.copy(top).add(side).setY(0), f);
        const b = top.clone().lerp(foot.copy(top).sub(side).setY(0), f);
        addLeg(a, b, 0.16);
      }
    };
    for (let s = STATION + 4; s < track.L - 4; s += 8) {
      if (s > S.loopStart - 2 && s < S.loopEnd + 2) continue;
      if (at(track.U, s, u).y < 0.35) continue; // 가파른 내리막 중간은 위·아래 기둥으로 버틴다
      addSupport(s);
    }
    // 고리는 양옆 세로 부분을 받친다
    const loopLength = S.loopEnd - S.loopStart;
    addSupport(S.loopStart + loopLength * 0.08);
    addSupport(S.loopEnd - loopLength * 0.08);
    for (const f of [0.3, 0.7]) {
      frame(S.loopStart + loopLength * f);
      top.copy(p).addScaledVector(left, (f < 0.5 ? 1 : -1) * 1.4); // 고리 밑을 지나는 레일이 없는 쪽으로 비켜 세운다
      addLeg(foot.set(top.x, 0, top.z), top, 0.42);
    }
    supports.count = n;
    supports.instanceMatrix.needsUpdate = true;

    n = 0;
    for (let s = S.brakeStart + 1; s < S.brakeEnd - 1 && n < 40; s += 1.2) {
      frame(s);
      fins.setMatrixAt(n++, m.makeBasis(left, u, t).setPosition(p.addScaledVector(u, 0.22)));
    }
    fins.count = n;
    fins.instanceMatrix.needsUpdate = true;

    chain.geometry.dispose();
    chain.geometry = stripGeometry(track, S.liftStart, S.crest, 0.34, 0.1, 0.5);
    liftHit.geometry.dispose();
    liftHit.geometry = stripGeometry(track, S.liftStart + 6, S.crest, 5, 0.5);
    brakeHit.geometry.dispose();
    brakeHit.geometry = stripGeometry(track, S.brakeStart, S.brakeEnd, 5, 0.5);

    n = 0;
    frame(S.crest);
    const z0 = p.z;
    for (let x = p.x + 3; x < at(track.P, S.camelTop, top).x + 30 && n < 120; x += 4.4) {
      dashes.setMatrixAt(n++, m.makeTranslation(x, H, z0 + LOOP_DRIFT / 2));
    }
    dashes.count = n;
    dashes.instanceMatrix.needsUpdate = true;

    frame(STATION / 2);
    station.position.set(p.x, 0, p.z);
    plaza.position.set(p.x, 0.03, p.z - 4);
  }

  /** 레일 위치 s 의 위치 p, 진행 방향 t, 위 u, 왼쪽 left (서로 수직) */
  function frame(s) {
    at(track.P, s, p);
    at(track.T, s, t).normalize();
    at(track.U, s, u);
    left.crossVectors(u, t).normalize();
    u.crossVectors(t, left);
  }

  /* ---- 이름표 · 정보판 ---- */
  const labels = {
    lift: createLabel(overlay, "⛓️ 체인 리프트", "low"),
    height: createLabel(overlay, "", "day"),
    loop: createLabel(overlay, "", "pin"),
    brake: createLabel(overlay, "브레이크", "low"),
  };
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">🎢 롤러코스터</p>
    <div class="hud__actions">
      <button type="button" class="hud__btn" data-act="ride" aria-pressed="false" style="min-height:38px;padding:4px 2px;font-size:14px;white-space:nowrap">🎢 타 보기</button>
      <button type="button" class="hud__btn" data-act="friction" aria-pressed="false" style="min-height:38px;padding:4px 2px;font-size:14px;white-space:nowrap">마찰 끄기</button>
    </div>
    ${GAUGE_SVG}
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const $ = (s) => hud.querySelector(s);
  const hudValue = $(".hud__value");
  const hudSub = $(".hud__sub");
  const rideButton = $('[data-act="ride"]');
  const frictionButton = $('[data-act="friction"]');
  const gauge = ["pe", "ke", "heat"].map((k) => ({ bar: $(`.cst-g-${k}`), sum: $(`.cst-s-${k}`), text: $(`.cst-t-${k}`) }));
  const sumText = $(".cst-t-sum");

  /* ---- 달리기 상태 ---- */
  const ride = {
    s: LOAD,
    v: 0,
    phase: "load", // arrive → load → depart → lift → free → brake → transfer, 되돌아오면 free → caught
    wait: 1,
    E: 0, // 꼭대기에서 놓일 때 가진 에너지 (높이 m 로)
    lost: 0, // 마찰로 열·소리가 된 에너지 (높이 m 로)
    failing: false,
    failTime: 0,
    topSpeed: 0,
    topOk: true,
    maxV: 0,
  };
  let friction = true;
  let riding = false;
  let felt = 1;
  let wheelAngle = 0;
  let armsUp = 0;
  let size = { w: 1, h: 1 };
  let builtH = null;
  let rebuildWait = 0;
  let hudTimer = 0;
  let shown = "";
  const follow = new THREE.Vector3();
  const followGoal = new THREE.Vector3();
  const rideUp = new THREE.Vector3(0, 1, 0);
  const look = new THREE.Vector3();
  const anchor = new THREE.Vector3();

  function restart() {
    Object.assign(ride, { s: LOAD, v: 0, phase: "load", wait: 1, E: 0, lost: 0, failing: false, failTime: 0, maxV: 0 });
  }

  const releaseHeight = () => track.H + (LIFT_V * LIFT_V) / (2 * G);

  /** 꼭대기를 지난 뒤: 기울기(중력)와 마찰로 빠르기를 바꾸고, 빠르기 크기는 남은 에너지로 맞춘다 */
  function freeRide(dt) {
    const { S } = track;
    const n = Math.max(1, Math.ceil(dt * 240));
    const h = dt / n;
    for (let i = 0; i < n; i += 1) {
      const before = ride.s;
      at(track.T, ride.s, t);
      const slope = t.y / t.length();
      ride.v += (-G * slope - (friction ? Math.sign(ride.v) * MU * G : 0)) * h;
      const ds = ride.v * h;
      ride.s += ds;
      if (friction) ride.lost += MU * Math.abs(ds);
      const y = at(track.P, ride.s, p).y;
      // 위치 에너지 + 운동 에너지 + 열 = 처음 에너지가 되도록 빠르기를 맞춘다 (반올림 오차가 쌓이지 않게)
      const v = speedAt(ride.E, y, ride.lost);
      if (v > 0.6 && Math.abs(ride.v) > 0.6) ride.v = Math.sign(ride.v) * v;

      if (before < S.loopTop && ride.s >= S.loopTop) {
        ride.topSpeed = ride.v;
        ride.topOk = loopTopOk(ride.v, LOOP_RT);
      }
      if (ride.v < 0 && !ride.failing && ride.s > S.crest + 3) {
        ride.failing = true;
        complete("rollback");
      }
      if (ride.failing && ride.s <= S.crest + 0.5) {
        // 체인 언덕의 되돌림 방지 톱니가 차를 붙잡는다
        ride.s = S.crest + 0.5;
        ride.v = 0;
        ride.phase = "caught";
        ride.wait = 3;
        if (!friction) complete("frictionless");
        return;
      }
      if (ride.s >= S.brakeStart) {
        ride.phase = "brake";
        complete("loop");
        return;
      }
    }
  }

  function step(dt) {
    const { S } = track;
    const fast = dt * FAST;
    switch (ride.phase) {
      case "arrive":
        ride.v = Math.min(TRANSFER_V, 1.5 + (LOAD - ride.s) * 1.5);
        ride.s = Math.min(LOAD, ride.s + ride.v * fast);
        if (ride.s >= LOAD) Object.assign(ride, { phase: "load", wait: 1, v: 0 });
        break;
      case "load":
        ride.v = 0;
        ride.wait -= fast;
        if (ride.wait <= 0) ride.phase = "depart";
        break;
      case "depart":
        ride.v = 3;
        ride.s += ride.v * fast;
        if (ride.s >= S.liftStart) ride.phase = "lift";
        break;
      case "lift":
        ride.v = LIFT_V;
        ride.s += ride.v * fast;
        chainTex.offset.y = (chainTex.offset.y - (LIFT_V * fast) / 0.5) % 1;
        if (ride.s >= S.crest) {
          ride.s = S.crest;
          Object.assign(ride, { phase: "free", E: releaseHeight(), lost: 0, failing: false, failTime: 0, maxV: LIFT_V, topOk: true });
        }
        break;
      case "free":
        freeRide(dt);
        if (ride.failing) {
          ride.failTime += dt;
          if (ride.failTime > RESCUE_AFTER) restart();
        }
        break;
      case "caught":
        ride.wait -= dt;
        if (ride.wait <= 0) restart();
        break;
      case "brake": {
        const before = ride.v;
        ride.v = Math.max(TRANSFER_V, ride.v - BRAKE_DECEL * dt);
        ride.lost += (before * before - ride.v * ride.v) / (2 * G); // 브레이크 마찰이 운동 에너지를 열로
        ride.s += ride.v * dt;
        if (ride.s >= S.brakeEnd) ride.phase = "transfer";
        break;
      }
      case "transfer":
        ride.v = TRANSFER_V;
        ride.s += ride.v * dt * TRANSFER_FAST;
        if (ride.s >= track.L) Object.assign(ride, { s: ride.s - track.L, phase: "arrive" });
        break;
      default:
    }
    ride.maxV = Math.max(ride.maxV, Math.abs(ride.v));
  }

  function placeCars() {
    cars.forEach((car, i) => {
      frame(ride.s - i * CAR_GAP);
      car.position.copy(p);
      car.quaternion.setFromRotationMatrix(m.makeBasis(left, u, t));
    });
  }

  /** 처음 화면: 차를 앞 오른쪽 위에서 내려다본다 (카메라 초기화 버튼도 이걸 부른다) */
  function frameTo(w, h) {
    applyResponsiveFraming(camera, controls, w, h, framing);
    controls.target.add(follow);
    camera.position.add(follow);
    controls.cursor.copy(follow);
    controls.update();
  }

  function setRiding(on) {
    riding = on;
    controls.enabled = !on;
    rideButton.setAttribute("aria-pressed", String(on));
    rideButton.textContent = on ? "👀 밖에서" : "🎢 타 보기";
    camera.fov = on ? 72 : 42;
    camera.updateProjectionMatrix();
    if (!on) {
      camera.up.set(0, 1, 0);
      frameTo(size.w, size.h);
    }
  }
  rideButton.addEventListener("click", () => setRiding(!riding), { signal });
  frictionButton.addEventListener(
    "click",
    () => {
      friction = !friction;
      frictionButton.setAttribute("aria-pressed", String(!friction));
      frictionButton.textContent = friction ? "마찰 끄기" : "마찰 켜기";
      shown = "";
    },
    { signal }
  );

  function statusText() {
    const { S } = track;
    const y = at(track.P, ride.s, p).y;
    const kmh = Math.round(toKmh(Math.abs(ride.v)));
    const nText = `몸무게 ${felt.toFixed(1)}배`;
    switch (ride.phase) {
      case "arrive":
      case "load":
        return ["역에서 출발 준비", "안전바를 내렸어요"];
      case "depart":
      case "lift":
        return [`⏩ 높이 ${Math.round(y)}m`, "체인이 끌어올려요 · 모터가 위치 에너지를 채워요"];
      case "caught":
        return friction
          ? ["되돌아왔어요", "체인 언덕의 톱니가 붙잡았어요"]
          : ["처음 높이까지 다시 올라왔어요!", "마찰이 없으면 역학적 에너지가 그대로예요"];
      case "brake":
        return [`최고 시속 ${Math.round(toKmh(ride.maxV))}km`, "브레이크가 마찰로 운동 에너지를 열로 바꿔요"];
      case "transfer":
        return [`최고 시속 ${Math.round(toKmh(ride.maxV))}km`, "⏩ 바퀴 모터가 역으로 데려가요"];
      default:
    }
    const value = `시속 ${kmh}km · 높이 ${Math.round(y)}m`;
    if (ride.failing) {
      return [value, friction ? "↩ 고리를 못 넘고 되돌아와요 · 마찰을 끄면?" : "↩ 되돌아와요 · 처음 높이까지 오를까요?"];
    }
    if (Math.abs(ride.s - S.loopTop) < 10) {
      return [value, ride.topOk && felt >= 0 ? `고리 꼭대기 · 거꾸로인데 ${nText}` : "고리 꼭대기 · 몸이 떠서 안전바에 매달려요!"];
    }
    if (felt > 2) return [value, `몸이 의자에 꾹 눌려요 · ${nText}`];
    if (felt < 0) return [value, "몸이 붕 떠요! 안전바가 붙잡아 줘요"];
    if (felt < 0.4) return [value, `몸이 붕 떠요! · ${nText}`];
    return [value, nText];
  }

  function updateHud() {
    const y = at(track.P, ride.s, p).y;
    let pe = y;
    let ke = (ride.v * ride.v) / (2 * G);
    let heat = 0;
    let total = releaseHeight();
    if (ride.phase === "free" || ride.phase === "caught" || ride.phase === "brake") {
      const e = energySplit(MASS, ride.E, y, (MASS * G * ride.lost));
      pe = e.potential / (MASS * G);
      ke = e.kinetic / (MASS * G);
      heat = ride.lost;
      total = ride.E;
    } else if (ride.phase === "transfer") {
      heat = Math.max(ride.E - y - ke, 0);
      total = ride.E;
    }
    const scale = GAUGE_W / total;
    let x = 46;
    [pe, ke, heat].forEach((value, i) => {
      const w = Math.min(value * scale, GAUGE_W);
      gauge[i].bar.setAttribute("width", w.toFixed(1));
      gauge[i].sum.setAttribute("x", x.toFixed(1));
      gauge[i].sum.setAttribute("width", w.toFixed(1));
      x += w;
    });
    const [value, sub] = statusText();
    const key = `${Math.round(kJ(pe))}|${Math.round(kJ(ke))}|${Math.round(kJ(heat))}|${value}|${sub}`;
    if (key === shown) return;
    shown = key;
    gauge[0].text.textContent = `${fmt(kJ(pe))}kJ`;
    gauge[1].text.textContent = `${fmt(kJ(ke))}kJ`;
    gauge[2].text.textContent = `${fmt(kJ(heat))}kJ`;
    sumText.textContent = `${fmt(kJ(pe + ke + heat))}kJ`;
    hudValue.textContent = value;
    hudSub.textContent = sub;
    hud.dataset.time = ride.failing ? "sunset" : "day";
  }

  build(50);
  builtH = 50;
  frame(LOAD + LOOK_AHEAD);
  follow.set(p.x, p.y * 0.55 + 9, p.z);
  placeCars();

  return {
    scene,
    camera,
    controls,
    pickTargets,

    resize(w, h) {
      size = { w, h };
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      if (!riding) frameTo(w, h);
    },

    update(dt, state) {
      const tt = state.paused ? 0 : dt * state.speed;

      // 첫 언덕 높이가 바뀌면 레일을 다시 만들고 역에서 새로 출발한다 (막대를 끄는 동안은 0.1초에 한 번만)
      rebuildWait -= dt;
      if (state.slider !== builtH && rebuildWait <= 0) {
        build(state.slider);
        builtH = state.slider;
        rebuildWait = 0.1;
        restart();
        shown = "";
      }
      if (tt > 0) step(tt);
      placeCars();

      // 몸무게 느낌: 의자가 몸을 미는 힘 ÷ 원래 몸무게. 휘는 길에서 원을 그리게 하는 힘이 더해진다
      frame(ride.s);
      at(track.K, ride.s, look);
      const n = (ride.v * ride.v * look.dot(u) + G * u.y) / G;
      felt += (n - felt) * Math.min(1, dt * 8);

      // 손님은 꼭대기를 지나면 두 팔을 번쩍 든다
      const wantArms = ride.phase === "free" || ride.phase === "brake" ? 1 : 0;
      armsUp += (wantArms - armsUp) * Math.min(1, dt * 4);
      for (const car of cars) {
        for (const arm of car.userData.arms) arm.rotation.set(THREE.MathUtils.lerp(2, -0.2, armsUp), 0, -arm.userData.out * (0.1 + 0.4 * armsUp));
      }

      wheelAngle += tt * 0.07;
      ferris.turn(wheelAngle);

      /* ---- 카메라 ---- */
      if (riding) {
        // 맨 앞 칸 앞줄 두 손님 사이 눈높이에서 레일 앞쪽을 본다. 고리에서는 하늘과 땅이 함께 돈다
        frame(ride.s + 0.5);
        camera.position.copy(p).addScaledVector(u, 2.2);
        rideUp.lerp(u, Math.min(1, dt * 10)).normalize();
        camera.up.copy(rideUp);
        frame(ride.s + 14);
        camera.lookAt(look.copy(p).addScaledVector(u, 1.2));
      }
      // 밖에서 볼 때 카메라가 차를 따라간다 (아이가 돌려 놓은 방향은 그대로). 타 보는 동안에도 따라가 두어 돌아올 때 튀지 않는다
      frame(ride.s + LOOK_AHEAD * Math.sign(ride.v || 1)); // 차보다 조금 앞을 보아 다가올 언덕·고리가 화면에 들어온다
      followGoal.set(p.x, p.y * 0.55 + 9, p.z);
      const before = anchor.copy(follow);
      follow.lerp(followGoal, 1 - Math.exp(-dt * 2.2));
      if (!riding) {
        const d = before.subVectors(follow, before);
        controls.target.add(d);
        camera.position.add(d);
        controls.cursor.copy(follow);
        controls.update();
      }
      sun.position.copy(follow).addScaledVector(lightDir, 200);
      sun.target.position.copy(follow);

      hudTimer -= dt;
      if (hudTimer <= 0) {
        hudTimer = 1 / 20;
        updateHud();
      }

      /* ---- 이름표 ---- */
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const show = !riding && !isZoomedOut(controls, 1.8);
      const roomy = width > 560;
      const { S } = track;
      frame((S.liftStart + S.crest) / 2);
      labels.lift.place(anchor.copy(p).add(look.set(0, -7, 0)), camera, width, height, show && ride.phase !== "free"); // 레일 아래에 달아 오르는 차를 가리지 않는다
      frame(S.crest);
      labels.height.el.textContent = `처음 높이 ${track.H}m`;
      labels.height.place(anchor.set(p.x - 6, track.H + 3.4, p.z), camera, width, height, show);
      frame(S.loopTop);
      labels.loop.el.textContent = `고리 꼭대기 ${Math.round(p.y)}m`;
      labels.loop.place(anchor.copy(p).add(look.set(0, 4.5, 0)), camera, width, height, show);
      frame((S.brakeStart + S.brakeEnd) / 2);
      labels.brake.place(anchor.copy(p).add(look.set(0, 3, 0)), camera, width, height, show && roomy);
    },
  };
}
