import * as THREE from "three";
import { addTouchTarget, applyResponsiveFraming, createLabel, createOrbitControls } from "../../../shared/three/stage.js";
import { createEarth, createMoon, createStars, createSun } from "../../../shared/three/space.js";
import { DESTINATIONS, describeSeconds, lightSeconds, planeSeconds } from "../../../shared/astro.js";

const START_KM = 1e5; // 지구 자리(x=0)에 해당하는 거리
const PER_DECADE = 2.6; // 10배 멀어질 때마다 늘어나는 화면 거리
const toX = (km) => Math.log10(km / START_KM) * PER_DECADE;
const toKm = (x) => START_KM * 10 ** (x / PER_DECADE);
const HOLD = 2.6; // 도착한 뒤 다시 떠나기까지(초)

const FACTS = {
  moon: "지구에서 약 38만 km 떨어져 있어요. 달에 반사된 햇빛이 1.3초 만에 우리 눈에 와요.",
  mars: "지구와 가장 가까워질 때 약 5,500만 km예요. 화성 탐사 로봇에 명령을 보내면 몇 분 뒤에야 도착해요.",
  sun: "약 1억 5천만 km 떨어져 있어요. 햇빛은 8분 20초쯤 걸려 지구에 와요. 지금 보는 해는 8분 전 모습이에요.",
  jupiter: "가장 가까울 때도 약 6억 km예요. 빛으로 30분이 넘게 걸려요.",
  neptune: "태양계 가장 바깥 행성이에요. 빛으로도 4시간쯤 걸려요.",
  voyager: "1977년에 떠난 탐사선으로, 사람이 만든 물건 중 가장 멀리 가 있어요. 보이저의 신호는 하루쯤 걸려 지구에 와요.",
  proxima: "태양 다음으로 가까운 별(프록시마 센타우리)이에요. 빛으로 약 4.2년, 비행기로는 약 500만 년 걸려요.",
  andromeda: "우리 은하의 이웃 은하로 별이 1조 개쯤 모여 있어요. 빛으로도 약 250만 년이 걸려요.",
};

const bandMaps = new Map(); // 레슨을 다시 열어도 줄무늬를 새로 그리지 않게 담아 둔다
function bandedSphere(radius, colors) {
  const key = colors.join();
  if (!bandMaps.has(key)) bandMaps.set(key, bandTexture(colors));
  return new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 24), new THREE.MeshStandardMaterial({ map: bandMaps.get(key), roughness: 0.9 }));
}

function bandTexture(colors) {
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  colors.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect(0, (i * 128) / colors.length, 16, 128 / colors.length + 1);
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

/** 나선 은하: 점을 두 팔에 흩뿌린다 */
function createGalaxy() {
  const count = 1800;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const c = new THREE.Color();
  let s = 7;
  const rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < count; i += 1) {
    const r = 0.15 + rand() ** 0.7 * 2.4;
    const arm = rand() < 0.5 ? 0 : Math.PI;
    const a = arm + r * 2.2 + (rand() - 0.5) * 0.7;
    pos.set([Math.cos(a) * r, (rand() - 0.5) * 0.12, Math.sin(a) * r], i * 3);
    c.setHSL(0.6 - 0.5 * (1 - r / 2.6), 0.5, 0.65 + 0.3 * (1 - r / 2.6)).toArray(col, i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const galaxy = new THREE.Points(geometry, new THREE.PointsMaterial({ size: 0.06, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false }));
  galaxy.rotation.set(0.9, 0, 0.4);
  return galaxy;
}

export function createScene({ canvas, overlay, complete }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 400);
  const controls = createOrbitControls(camera, canvas, { minDistance: 3, maxDistance: 40 });
  controls.maxTargetRadius = Infinity; // 빛을 따라 아주 멀리까지 간다
  const framing = {
    direction: new THREE.Vector3(0.12, 0.38, 1).normalize(),
    wideTargetX: 0,
    narrowTargetX: 0,
    wideDistance: 10,
    narrowDistance: 14,
    targetY: 0.4,
    narrowTargetY: 1.4,
  };

  const sky = createStars(97, 2400);
  scene.add(sky);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x202840, 0.9));
  const key = new THREE.DirectionalLight(0xffffff, 1.4);
  key.position.set(-3, 5, 6);
  scene.add(key);

  /* ---- 출발지 지구와 목적지들 (로그 눈금 위) ---- */
  const light = new THREE.Vector3(-0.4, 0.3, 1).normalize();
  const earth = createEarth(0.6, light);
  scene.add(earth.mesh, earth.atmosphere);
  const sun = createSun(1);
  const makers = {
    moon: () => createMoon(0.22),
    mars: () => new THREE.Mesh(new THREE.SphereGeometry(0.28, 32, 24), new THREE.MeshStandardMaterial({ color: 0xc8553a, roughness: 1 })),
    sun: () => sun.group,
    jupiter: () => bandedSphere(0.65, ["#c9a27a", "#e8d2b0", "#b5835a", "#efe0c4", "#c08f63", "#e3c9a3"]),
    neptune: () => new THREE.Mesh(new THREE.SphereGeometry(0.42, 32, 24), new THREE.MeshStandardMaterial({ color: 0x4a6fe0, roughness: 0.8 })),
    voyager: () => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.05, 0.12, 24), new THREE.MeshStandardMaterial({ color: 0xe8ecf4, metalness: 0.3 })));
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.16), new THREE.MeshStandardMaterial({ color: 0xc8a050, metalness: 0.5 }));
      body.position.y = -0.1;
      const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.6), new THREE.MeshStandardMaterial({ color: 0xcccccc }));
      boom.rotation.z = Math.PI / 2;
      boom.position.y = -0.1;
      g.add(body, boom);
      g.rotation.x = 0.6;
      return g;
    },
    proxima: () => new THREE.Mesh(new THREE.SphereGeometry(0.4, 32, 24), new THREE.MeshBasicMaterial({ color: 0xff7a4a })),
    andromeda: createGalaxy,
  };
  const stops = DESTINATIONS.map((d) => {
    const object = makers[d.id]();
    const x = toX(d.km);
    object.position.set(x, 0, 0);
    scene.add(object);
    const body = { id: d.id, title: `✨ ${d.name}`, text: FACTS[d.id] };
    const touch = new THREE.Mesh(new THREE.SphereGeometry(0.8, 12, 8), new THREE.MeshBasicMaterial());
    touch.visible = false;
    touch.position.set(x, 0, 0);
    touch.userData.body = body;
    scene.add(touch);
    return { ...d, x, touch, label: createLabel(overlay, d.name, "season") };
  });
  earth.mesh.userData.body = { id: "earth", title: "🌏 출발: 지구", text: "빛은 1초에 약 30만 km를 가요. 1초 만에 지구를 일곱 바퀴 반이나 돌 수 있는 빠르기예요." };
  const earthLabel = createLabel(overlay, "지구", "day");

  // 길: 지구에서 안드로메다까지 점선
  const end = stops.at(-1).x;
  const path = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(end, 0, 0)]),
    new THREE.LineDashedMaterial({ color: 0x8fb0ff, dashSize: 0.2, gapSize: 0.18, transparent: true, opacity: 0.45 })
  );
  path.computeLineDistances();
  scene.add(path);

  /* ---- 빛 알갱이 ---- */
  const photon = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfffbe0 }));
  const glow = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
  photon.add(glow);
  scene.add(photon);
  const tail = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.005, 1, 12),
    new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  tail.rotation.z = -Math.PI / 2;
  scene.add(tail);

  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">🔦 빛의 여행 시계</p>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const hudValue = hud.querySelector(".hud__value");
  const hudSub = hud.querySelector(".hud__sub");

  const follow = new THREE.Vector3();
  const followBase = new THREE.Vector3();
  const anchor = new THREE.Vector3();
  let trip = null; // { stop, t, duration, arrived, hold }
  let shownClock = "";

  function depart(stop) {
    const decades = stop.x / PER_DECADE;
    trip = { stop, t: 0, duration: 1.2 + decades * 0.32, arrived: false, hold: 0 };
    hud.dataset.time = "day";
    hudSub.textContent = "빛이 날아가는 중…";
  }

  function arrive() {
    const { stop } = trip;
    trip.arrived = true;
    hudValue.textContent = `${stop.name}까지 빛으로 ${describeSeconds(lightSeconds(stop.km))}`;
    hudSub.textContent = `비행기(시속 900km)로 가면 ${describeSeconds(planeSeconds(stop.km))}`;
    hud.dataset.time = "sunset";
    if (["sun", "proxima", "andromeda"].includes(stop.id)) complete(stop.id);
  }

  return {
    scene,
    camera,
    controls,
    pickTargets: [earth.mesh, ...stops.map((s) => s.touch)],

    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      applyResponsiveFraming(camera, controls, width, height, framing);
      followBase.copy(controls.target);
      if (trip) {
        // 화면 크기가 바뀌어도 빛을 따라가던 자리를 지킨다
        follow.set(photon.position.x, 0, 0);
        controls.target.add(follow);
        camera.position.add(follow);
        followBase.add(follow);
      }
    },

    update(dt, state) {
      const stop = stops[Math.round(state.slider)];
      if (!trip || trip.stop !== stop) depart(stop);
      if (!state.paused) {
        const t = dt * state.speed;
        if (!trip.arrived) {
          trip.t = Math.min(trip.t + t, trip.duration);
          if (trip.t >= trip.duration) arrive();
        } else if ((trip.hold += t) > HOLD) depart(stop);
        earth.mesh.rotation.y += t * 0.2;
      }

      // 빛은 처음엔 천천히 보이다가 점점 빨라지는 것처럼 보인다 (눈금이 10배씩 늘어나므로)
      const p = trip.t / trip.duration;
      const x = stop.x * (p * p * (3 - 2 * p));
      photon.position.set(x, 0, 0);
      const tailLength = Math.min(Math.max(x, 0.001), 1.6);
      tail.scale.set(1, tailLength, 1);
      tail.position.set(x - tailLength / 2, 0, 0);
      if (!trip.arrived) {
        const seconds = x < 0.05 ? 0 : lightSeconds(toKm(x));
        const clock = describeSeconds(seconds);
        if (clock !== shownClock) {
          shownClock = clock;
          hudValue.textContent = `${stop.name}까지 · ${clock} 지남`;
        }
      }

      // 화면은 빛을 따라간다 (돌려 본 각도와 확대는 그대로)
      follow.set(x, 0, 0).sub(followBase);
      follow.y = 0;
      follow.z = 0;
      follow.multiplyScalar(dt === 0 ? 1 : Math.min(1, dt * 5));
      followBase.add(follow);
      controls.target.add(follow);
      camera.position.add(follow);
      sky.position.x = controls.target.x; // 별하늘은 늘 둘레에
      controls.update();

      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      earthLabel.place(anchor.set(0, 0.95, 0), camera, width, height);
      stops.forEach((s) => s.label.place(anchor.set(s.x, s.id === "andromeda" ? 1.6 : s.id === "sun" ? 1.4 : 0.85, 0), camera, width, height));
    },
  };
}
