import * as THREE from "three";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { createEarth, createStars } from "../../../shared/three/space.js";
import { EARTH_GM, EARTH_RADIUS_KM, simulateLaunch } from "../../../shared/astro.js";

const R = 2; // 화면 속 지구 반지름
const KM = R / EARTH_RADIUS_KM; // km → 화면 길이
const ALTITUDE = 400; // 상상의 산 높이(km) = 국제우주정거장 높이
const START = EARTH_RADIUS_KM + ALTITUDE;
const CIRCLE = Math.sqrt(EARTH_GM / START); // 이 높이에서 원을 그리는 빠르기 (약 7.7 km/s)
const SIM_DT = 5; // 계산 한 칸(초)
const TIME_SCALE = 600; // 화면 1초 = 실제 10분
const HOLD = 1.6; // 한 번 쏜 뒤 다시 쏘기까지 쉬는 시간(초)
const LIFT = 3; // 땅에서 잰 높이만 3배로 키워 그린다: 400km 는 지구 반지름의 6%라 궤도가 땅에 붙어 보인다

/** 실제 거리(km) → 화면 거리. 지구 크기는 그대로, 땅 위 높이만 LIFT 배 */
const toScene = (km) => R + (km - EARTH_RADIUS_KM) * KM * LIFT;
const ORBIT_R = toScene(START);

export function createScene({ canvas, overlay, complete }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 400);
  const controls = createOrbitControls(camera, canvas, { minDistance: 4, maxDistance: 40 });
  const framing = {
    direction: new THREE.Vector3(0.05, 0.12, 1).normalize(),
    wideTargetX: 0,
    narrowTargetX: 0,
    wideDistance: 9.5,
    narrowDistance: 14,
    targetY: 0.2,
    narrowTargetY: 0.9,
  };

  scene.add(createStars(71));
  scene.add(new THREE.HemisphereLight(0xbfd6ff, 0x0a1020, 0.2));
  const light = new THREE.Vector3(-0.6, 0.4, 0.7).normalize();
  const sunLight = new THREE.DirectionalLight(0xfff1cf, 2.2);
  sunLight.position.copy(light).multiplyScalar(20);
  scene.add(sunLight);

  const earth = createEarth(R, light);
  earth.mesh.rotation.y = 2.4;
  earth.mesh.userData.body = {
    id: "earth",
    title: "🌏 지구",
    text: "지구는 모든 물체를 지구 가운데 쪽으로 끌어당겨요. 그래서 던진 공은 결국 땅으로 떨어져요. 하지만 지구는 둥글어서, 아주 빠르게 옆으로 날면 땅도 함께 휘어져 내려가요.",
  };
  scene.add(earth.mesh, earth.atmosphere);

  // 상상의 산과 대포 (산은 400km 높이, 실제로는 없는 산)
  const mountain = new THREE.Mesh(new THREE.ConeGeometry(0.3, ORBIT_R - R + 0.02, 24), new THREE.MeshStandardMaterial({ color: 0xc8b89a, roughness: 1 }));
  mountain.position.set(0, (R + ORBIT_R) / 2 - 0.01, 0);
  const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.24, 16), new THREE.MeshStandardMaterial({ color: 0xff5470, roughness: 0.4 }));
  cannon.rotation.z = -Math.PI / 2;
  cannon.position.set(0.08, ORBIT_R + 0.02, 0);
  cannon.userData.body = {
    id: "cannon",
    title: "💥 상상의 산 위 대포",
    text: "과학자 뉴턴은 '아주 높은 산에서 대포알을 점점 세게 쏘면 어떻게 될까?' 하고 상상했어요. 이 생각이 인공위성의 원리가 되었어요.",
  };
  const cannonTouch = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 8), new THREE.MeshBasicMaterial());
  cannonTouch.visible = false;
  cannonTouch.position.copy(cannon.position);
  cannonTouch.userData.body = cannon.userData.body;
  scene.add(mountain, cannon, cannonTouch);

  // 같은 높이를 도는 국제우주정거장 (약 92분에 한 바퀴)
  const station = new THREE.Group();
  station.add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.16), new THREE.MeshStandardMaterial({ color: 0xe8ecf4 })));
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.005, 0.07), new THREE.MeshStandardMaterial({ color: 0x3a5ad8, metalness: 0.4 }));
  station.add(panel);
  station.userData.body = {
    id: "station",
    title: "🛰️ 국제우주정거장",
    text: "땅에서 약 400km 높이를 1초에 약 7.7km로 날아서 약 90분에 지구를 한 바퀴 돌아요. 대포알을 같은 빠르기로 쏘면 우주정거장처럼 지구를 돌아요.",
  };
  const stationTouch = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8), new THREE.MeshBasicMaterial());
  stationTouch.visible = false;
  stationTouch.userData.body = station.userData.body;
  station.add(stationTouch);
  scene.add(station);
  const stationPeriod = (2 * Math.PI * START) / CIRCLE; // 초
  const stationOrbit = new THREE.Mesh(
    new THREE.RingGeometry(ORBIT_R - 0.006, ORBIT_R + 0.006, 160),
    new THREE.MeshBasicMaterial({ color: 0xbcd4ff, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false })
  );
  scene.add(stationOrbit);

  /* ---- 대포알과 지나간 길 ---- */
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffd34d }));
  scene.add(ball);
  let trailGeometry = new THREE.BufferGeometry();
  const trail = new THREE.Line(trailGeometry, new THREE.LineBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.85 }));
  trail.frustumCulled = false;
  scene.add(trail);

  const labels = {
    mountain: createLabel(overlay, "상상의 산 (400km)", "low"),
    station: createLabel(overlay, "우주정거장", "season"),
  };
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">🚀 대포알 빠르기</p>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const hudValue = hud.querySelector(".hud__value");
  const hudSub = hud.querySelector(".hud__sub");

  let shot = null; // { speed, result, step, done, hold }
  let stationTime = 0;

  function fire(speed) {
    const result = simulateLaunch(speed, { start: START, dt: SIM_DT, maxTime: stationPeriod * 1.6 });
    const points = result.path.map(([x, y]) => new THREE.Vector3(x, y, 0).setLength(toScene(Math.hypot(x, y))));
    trailGeometry.dispose();
    trailGeometry = new THREE.BufferGeometry().setFromPoints(points);
    trail.geometry = trailGeometry;
    trailGeometry.setDrawRange(0, 1);
    shot = { speed, result, points, step: 0, done: false, hold: 0 };
    hudValue.textContent = `초속 ${speed.toFixed(1)}km로 쐈어요`;
    hudSub.textContent = `서울에서 부산(약 330km)까지 ${Math.round(330 / speed)}초 만에 가는 빠르기예요`;
    hud.dataset.time = "day";
  }

  function finish() {
    const { result, speed } = shot;
    shot.done = true;
    if (result.outcome === "fall") {
      const km = Math.round(result.landedAt / 100) * 100;
      hudValue.textContent = `${km.toLocaleString("ko-KR")}km 날아가 떨어졌어요`;
      hudSub.textContent = speed < CIRCLE ? `초속 ${CIRCLE.toFixed(1)}km가 되면 떨어지지 않아요!` : "";
      if (result.landedAt > 3000) complete("fall");
    } else if (result.outcome === "orbit") {
      const round = Math.abs(speed - CIRCLE) < 0.2;
      hudValue.textContent = round ? "지구를 한 바퀴 돌았어요! 인공위성이 됐어요" : "길쭉한 원을 그리며 지구를 돌아요";
      hudSub.textContent = round ? "우주정거장과 같은 빠르기예요" : "빠를수록 더 멀리 나갔다 돌아와요";
      hud.dataset.time = "sunset";
      complete("orbit");
    } else {
      hudValue.textContent = "지구를 벗어나 우주로 날아갔어요!";
      hudSub.textContent = "지구가 끌어당겨도 붙잡지 못할 만큼 빨라요";
      hud.dataset.time = "sunset";
      complete("escape");
    }
  }

  const anchor = new THREE.Vector3();

  return {
    scene,
    camera,
    controls,
    pickTargets: [stationTouch, cannonTouch, earth.mesh],

    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      applyResponsiveFraming(camera, controls, width, height, framing);
    },

    update(dt, state) {
      const speed = Math.round(state.slider * 10) / 10;
      if (!shot || shot.speed !== speed) fire(speed);
      if (!state.paused) {
        const t = dt * state.speed;
        stationTime += t * TIME_SCALE;
        earth.mesh.rotation.y += t * 0.05;
        earth.drift(t * 0.001);
        if (!shot.done) {
          // 아주 멀리 가는 길은 조금 빨리 그려서 8초 안에 끝낸다
          const rate = Math.max(TIME_SCALE / SIM_DT, shot.points.length / 8);
          shot.step = Math.min(shot.step + t * rate, shot.points.length - 1);
          if (shot.step >= shot.points.length - 1) finish();
        } else if ((shot.hold += t) > HOLD) {
          fire(speed); // 같은 빠르기로 다시 쏜다
        }
      }
      const i = Math.floor(shot.step);
      trailGeometry.setDrawRange(0, i + 1);
      ball.position.copy(shot.points[i]);

      const a = (stationTime / stationPeriod) * Math.PI * 2 + 2.2;
      station.position.set(Math.sin(a) * ORBIT_R, Math.cos(a) * ORBIT_R, 0);
      station.rotation.z = -a;
      controls.update();

      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const show = !isZoomedOut(controls, 1.5);
      labels.mountain.place(anchor.set(0, ORBIT_R + 0.25, 0), camera, width, height, show);
      labels.station.place(anchor.copy(station.position).multiplyScalar(1.12), camera, width, height, show);
    },
  };
}
