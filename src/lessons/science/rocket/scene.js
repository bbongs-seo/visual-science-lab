import * as THREE from "three";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { createStars } from "../../../shared/three/space.js";
import { canLift, KARMAN_KM, rocketStep } from "../../../shared/cosmos.js";

const TIME_SCALE = 8; // 화면 1초 = 실제 8초
const M_PER_UNIT = 300; // 높이 300m = 화면 1칸
const STAGE_AT = [0.62, 0.28]; // 연료가 이만큼 남으면 1단, 2단을 떼어 낸다
const SMOKE = 220;
const DAY_SKY = new THREE.Color(0x7ab8ee);
const SPACE_SKY = new THREE.Color(0x02030a);

const paint = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, ...extra });

/** 3단 로켓: 아래부터 1단, 2단, 3단(사람이 타는 곳). 각 단의 바닥 높이를 함께 돌려준다 */
function createRocket() {
  const rocket = new THREE.Group();
  const stage = (bottom, height, radius, color) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 32), paint(color));
    body.position.y = bottom + height / 2;
    g.add(body);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.01, radius * 1.01, 0.08, 32), paint(0x2a2f45));
    band.position.y = bottom + height - 0.04;
    g.add(band);
    rocket.add(g);
    return { group: g, bottom };
  };
  const first = stage(0, 2.2, 0.36, 0xf4f6fb);
  for (let i = 0; i < 4; i += 1) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.6, 0.35), paint(0xff5470));
    const a = (i / 4) * Math.PI * 2;
    fin.position.set(Math.cos(a) * 0.45, 0.3, Math.sin(a) * 0.45);
    fin.rotation.y = -a;
    first.group.add(fin);
  }
  const second = stage(2.2, 1.4, 0.3, 0xe8ecf4);
  const third = stage(3.6, 0.9, 0.26, 0xf4f6fb);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.7, 32), paint(0xff5470));
  nose.position.y = 4.85;
  third.group.add(nose);
  const porthole = new THREE.Mesh(new THREE.CircleGeometry(0.08, 24), paint(0x3a5ad8, { metalness: 0.5 }));
  porthole.position.set(0, 4.1, 0.262);
  third.group.add(porthole);
  return { rocket, stages: [first, second, third] };
}

export function createScene({ canvas, overlay, complete }) {
  const scene = new THREE.Scene();
  scene.background = DAY_SKY.clone();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 3000);
  const controls = createOrbitControls(camera, canvas, { minDistance: 5, maxDistance: 40 });
  controls.maxTargetRadius = Infinity; // 로켓을 따라 아주 높이 올라간다
  const framing = {
    direction: new THREE.Vector3(0.35, 0.1, 1).normalize(),
    wideTargetX: 0,
    narrowTargetX: 0,
    wideDistance: 12,
    narrowDistance: 17,
    targetY: 2.8,
    narrowTargetY: 3.6,
  };

  const stars = createStars(41, 1500);
  scene.add(stars);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x4a5a3a, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 1.4);
  key.position.set(-6, 10, 8);
  scene.add(key);

  /* ---- 땅, 발사대, 구름 ---- */
  const ground = new THREE.Mesh(new THREE.CircleGeometry(400, 64), paint(0x5f9a45, { roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, 0.3, 32), paint(0x8a90a0));
  pad.position.y = -0.15;
  const tower = new THREE.Mesh(new THREE.BoxGeometry(0.25, 5.4, 0.25), paint(0xff9a52));
  tower.position.set(-1.1, 2.7, -0.3);
  scene.add(ground, pad, tower);
  const cloudMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x9aa4b4, roughness: 1, transparent: true, opacity: 0.9 });
  for (const [x, y, z, s] of [[-6, 9, -6, 2.4], [5, 12, -4, 3], [-3, 15, 3, 2], [7, 7, 2, 1.8], [-8, 18, -2, 2.6]]) {
    const cloud = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), cloudMaterial);
    cloud.position.set(x, y, z);
    cloud.scale.set(s * 1.8, s * 0.6, s);
    scene.add(cloud);
  }
  // 우주가 시작되는 높이(100km)를 둥근 점선 고리로
  const karmanY = (KARMAN_KM * 1000) / M_PER_UNIT;
  const karman = new THREE.Mesh(new THREE.RingGeometry(7.9, 8, 96), new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.7, side: THREE.DoubleSide }));
  karman.rotation.x = -Math.PI / 2;
  karman.position.y = karmanY;
  scene.add(karman);

  /* ---- 로켓 ---- */
  const { rocket, stages } = createRocket();
  scene.add(rocket);
  const rocketTouch = new THREE.Mesh(new THREE.BoxGeometry(1.2, 5.4, 1.2), new THREE.MeshBasicMaterial());
  rocketTouch.visible = false;
  rocketTouch.position.y = 2.7;
  rocketTouch.userData.body = {
    id: "rocket",
    title: "🚀 3단 로켓",
    text: "아래 1단과 2단은 큰 연료통이에요. 연료를 다 쓰면 떼어 내서 가벼워지고, 맨 위 3단만 우주까지 올라가요.",
  };
  rocket.add(rocketTouch);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.6, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  flame.rotation.x = Math.PI; // 꼭짓점이 아래로
  rocket.add(flame);

  // 작용·반작용 화살표: 가스는 아래로, 로켓은 위로
  const gasArrow = new THREE.ArrowHelper(new THREE.Vector3(0, -1, 0), new THREE.Vector3(1.2, 0.6, 0), 1.5, 0xff5470, 0.4, 0.28);
  const pushArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(1.2, 2.4, 0), 1.5, 0x5ad6ff, 0.4, 0.28);
  rocket.add(gasArrow, pushArrow);

  // 연기와 불꽃 알갱이
  const smokePos = new Float32Array(SMOKE * 3);
  const smokeVel = new Float32Array(SMOKE * 3);
  const smokeLife = new Float32Array(SMOKE).fill(-1);
  const smokeGeometry = new THREE.BufferGeometry();
  smokeGeometry.setAttribute("position", new THREE.BufferAttribute(smokePos, 3));
  const smoke = new THREE.Points(smokeGeometry, new THREE.PointsMaterial({ color: 0xe8e4dc, size: 0.4, transparent: true, opacity: 0.6, depthWrite: false }));
  smoke.frustumCulled = false;
  scene.add(smoke);
  let nextSmoke = 0;

  const dropped = []; // 떨어져 나간 단: { group, vy, life }

  const labels = {
    gas: createLabel(overlay, "가스를 아래로 밀어요", "shadow"),
    push: createLabel(overlay, "로켓이 위로 밀려요", "air"),
    plane: createLabel(overlay, "비행기가 나는 높이 (11km)", "low"),
    karman: createLabel(overlay, "우주의 시작 (100km)", "day"),
  };
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">🚀 로켓 계기판</p>
    <svg class="gauge" viewBox="0 0 200 30" role="img" aria-label="남은 연료">
      <rect width="200" height="30" fill="#0d1436"/>
      <text x="8" y="19" font-size="10" fill="#bfe8ff">연료</text>
      <rect x="38" y="10" width="154" height="10" rx="5" fill="#1e2a5c"/>
      <rect class="fuel" x="38" y="10" height="10" rx="5" fill="#4cf0c0"/>
    </svg>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const fuelBar = hud.querySelector(".fuel");
  const hudValue = hud.querySelector(".hud__value");
  const hudSub = hud.querySelector(".hud__sub");

  const follow = new THREE.Vector3();
  const anchor = new THREE.Vector3();
  let followed = 0; // 처음 화면에서 카메라를 위로 옮긴 거리
  let flight;
  let note = "";
  let time = 0;

  function reset() {
    flight = { height: 0, speed: 0, fuel: 1, stage: 0, hold: 0, state: "ready" };
    stages.forEach((s) => {
      s.group.position.set(0, 0, 0); // 떨어뜨리며 옮기고 돌린 것을 되돌려 다시 붙인다
      s.group.rotation.set(0, 0, 0);
      rocket.add(s.group);
    });
    rocket.position.set(0, 0, 0);
  }
  reset();

  function drop(index) {
    const s = stages[index];
    rocket.remove(s.group);
    s.group.position.copy(rocket.position);
    scene.add(s.group);
    dropped.push({ group: s.group, vy: flight.speed / M_PER_UNIT, life: 4, index });
  }

  return {
    scene,
    camera,
    controls,
    pickTargets: [rocketTouch],

    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      applyResponsiveFraming(camera, controls, width, height, framing);
      followed = 0; // 다음 프레임에 로켓 높이만큼 다시 옮긴다
    },

    update(dt, state) {
      const thrust = state.slider / 100;
      const t = state.paused ? 0 : dt * state.speed;
      time += t;
      const lowest = stages[flight.stage].bottom;

      if (t > 0) {
        if (flight.state === "ready" || flight.state === "flying") {
          const before = flight.height;
          Object.assign(flight, rocketStep(flight, thrust, t * TIME_SCALE));
          if (flight.height > 0) flight.state = "flying";
          if (before < 10 && flight.height >= 10) complete("lift");
          if (flight.stage < 2 && flight.fuel <= STAGE_AT[flight.stage]) {
            drop(flight.stage);
            flight.stage += 1;
            complete("stage");
          }
          if (flight.height >= KARMAN_KM * 1000) {
            flight.state = "space";
            complete("space");
          } else if (flight.state === "flying" && flight.speed < 0 && flight.fuel <= 0) flight.state = "falling";
        } else if ((flight.hold += t) > 3.5) {
          dropped.splice(0).forEach((d) => d.group.removeFromParent());
          reset();
        }
      }
      rocket.position.y = flight.height / M_PER_UNIT;

      // 떨어져 나간 단은 천천히 돌며 떨어진다
      for (const d of dropped) {
        d.vy -= 9.81 * t * 0.4;
        d.group.position.y += d.vy * t * 4;
        d.group.rotation.z += t * (d.index ? -0.8 : 0.6);
        d.group.position.x += t * (d.index ? 0.6 : -0.6);
      }

      // 불꽃·연기·화살표: 분사 세기만큼
      const firing = flight.fuel > 0 && thrust > 0 && (flight.state === "ready" || flight.state === "flying");
      flame.visible = firing;
      flame.position.y = lowest - 0.8 * (0.5 + thrust);
      flame.scale.set(0.6 + thrust * 0.6, 0.5 + thrust + Math.sin(time * 40) * 0.08, 0.6 + thrust * 0.6);
      gasArrow.visible = pushArrow.visible = firing;
      gasArrow.position.y = lowest - 0.2;
      gasArrow.setLength(0.6 + thrust * 1.6, 0.4, 0.28);
      pushArrow.setLength(0.6 + thrust * 1.6, 0.4, 0.28);
      if (firing && t > 0) {
        const count = Math.ceil(t * 140 * thrust);
        for (let n = 0; n < count; n += 1) {
          const i = nextSmoke;
          nextSmoke = (nextSmoke + 1) % SMOKE;
          smokePos.set([(Math.random() - 0.5) * 0.4, rocket.position.y + lowest - 0.3, (Math.random() - 0.5) * 0.4], i * 3);
          smokeVel.set([(Math.random() - 0.5) * 2.4, -3 - Math.random() * 3, (Math.random() - 0.5) * 2.4], i * 3);
          smokeLife[i] = 1.6;
        }
      }
      for (let i = 0; i < SMOKE; i += 1) {
        if (smokeLife[i] <= 0) {
          smokePos[i * 3 + 1] = -999;
          continue;
        }
        smokeLife[i] -= t;
        for (let k = 0; k < 3; k += 1) smokePos[i * 3 + k] += smokeVel[i * 3 + k] * t;
        if (smokePos[i * 3 + 1] < 0.1) {
          smokePos[i * 3 + 1] = 0.1; // 땅에 닿으면 옆으로 퍼진다
          smokeVel[i * 3] *= 1.6;
          smokeVel[i * 3 + 2] *= 1.6;
          smokeVel[i * 3 + 1] = 0;
        }
      }
      smokeGeometry.attributes.position.needsUpdate = true;

      // 하늘: 높이 올라갈수록 파란 하늘이 까매지고 별이 보인다
      const thin = THREE.MathUtils.clamp(flight.height / 60000, 0, 1);
      scene.background.copy(DAY_SKY).lerp(SPACE_SKY, thin);
      stars.visible = thin > 0.4;

      // 화면은 남아 있는 로켓(가장 아래 단 기준)을 따라 올라간다. 돌려 본 각도와 확대는 그대로
      const desired = rocket.position.y + lowest;
      follow.set(0, desired - followed, 0);
      followed = desired;
      controls.target.add(follow);
      camera.position.add(follow);
      stars.position.y = controls.target.y;
      controls.update();

      // 계기판
      fuelBar.setAttribute("width", (154 * flight.fuel).toFixed(1));
      const km = flight.height / 1000;
      hudValue.textContent = `높이 ${km < 10 ? km.toFixed(1) : Math.round(km)}km · 시속 ${Math.round(Math.max(flight.speed, 0) * 3.6).toLocaleString("ko-KR")}km`;
      const next =
        flight.state === "space"
          ? "우주에 도착했어요! 하늘이 까맣게 보여요"
          : flight.state === "falling"
            ? "연료가 떨어져 더 못 올라가요. 조금 더 세게 쏴 볼까요?"
            : !canLift(thrust)
              ? flight.height > 0
                ? "미는 힘이 약해져서 점점 느려져요"
                : "미는 힘이 무게보다 약해서 떠오르지 못해요"
              : flight.stage === 0
                ? "가스를 내뿜는 힘으로 올라가요"
                : flight.stage === 1
                  ? "다 쓴 1단을 떼어 내서 가벼워졌어요"
                  : "2단도 떼어 내고 3단만 남았어요";
      if (next !== note) hudSub.textContent = note = next;
      hud.dataset.time = flight.state === "space" ? "sunset" : "day";

      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const show = !isZoomedOut(controls, 1.6);
      labels.gas.place(anchor.set(2.2, rocket.position.y + lowest - 0.6, 0), camera, width, height, show && firing);
      labels.push.place(anchor.set(2.2, rocket.position.y + 3.4, 0), camera, width, height, show && firing);
      labels.plane.place(anchor.set(-4, 11000 / M_PER_UNIT, 0), camera, width, height, show);
      labels.karman.place(anchor.set(-4, karmanY + 0.6, 0), camera, width, height, show);
    },
  };
}
