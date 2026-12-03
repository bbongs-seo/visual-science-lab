import * as THREE from "three";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { breeze, coastTemps } from "../../../shared/matter.js";
import { describeHour } from "../../../shared/astro.js";

const HALF_W = 10; // 땅은 왼쪽(x<0), 바다는 오른쪽(x>0)
const DEPTH = 7;
const LOW = 0.7; // 아래쪽 바람 높이
const HIGH = 5; // 위쪽 되돌아가는 바람 높이
const RISE_X = -5; // 공기가 오르내리는 곳 (낮 기준: 땅 위에서 오르고 바다 위에서 내린다)
const SINK_X = 5;
const AIR_COUNT = 260;
const HOURS_PER_SECOND = 1; // '보통' 속도에서 1초에 1시간
const DAY_SKY = new THREE.Color(0x6fb2ec);
const NIGHT_SKY = new THREE.Color(0x0b1233);
const WARM = new THREE.Color(0xff9a52);
const COOL = new THREE.Color(0x7cc8ff);

const matte = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.9 });

/** 둘레 길이 기준 0~1 위치 → 공기가 도는 네모 길 위의 점. 0 에서 바다 쪽 아래에서 출발해 땅 쪽으로 간다 */
const LEGS = [SINK_X - RISE_X, HIGH - LOW, SINK_X - RISE_X, HIGH - LOW];
const LOOP = LEGS.reduce((a, b) => a + b, 0);
function loopPoint(u, out) {
  let d = (((u % 1) + 1) % 1) * LOOP;
  if (d < LEGS[0]) return out.set(SINK_X - d, LOW, 0); // 아래: 바다 → 땅
  d -= LEGS[0];
  if (d < LEGS[1]) return out.set(RISE_X, LOW + d, 0); // 땅 위에서 오른다
  d -= LEGS[1];
  if (d < LEGS[2]) return out.set(RISE_X + d, HIGH, 0); // 위: 땅 → 바다
  d -= LEGS[2];
  return out.set(SINK_X, HIGH - d, 0); // 바다 위에서 내린다
}

export function createScene({ canvas, overlay, complete }) {
  const scene = new THREE.Scene();
  scene.background = DAY_SKY.clone();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 300);
  const controls = createOrbitControls(camera, canvas, { minDistance: 8, maxDistance: 50 });
  controls.maxPolarAngle = Math.PI / 2 - 0.02;
  const framing = {
    direction: new THREE.Vector3(0.12, 0.32, 1).normalize(),
    wideTargetX: 0.8,
    narrowTargetX: 0,
    wideDistance: 19.5,
    narrowDistance: 36,
    targetY: 2.2,
    narrowTargetY: 4.6,
  };

  const hemi = new THREE.HemisphereLight(0xdfeaff, 0x30402a, 1);
  scene.add(hemi);
  const sunLight = new THREE.DirectionalLight(0xfff1cf, 1.6);
  scene.add(sunLight);

  /* ---- 땅과 바다 (앞면 z=0 이 자른 면) ---- */
  const soil = new THREE.Mesh(new THREE.BoxGeometry(HALF_W, 2.5, DEPTH), matte(0x7a5a3a));
  soil.position.set(-HALF_W / 2, -1.25, -DEPTH / 2);
  const grass = new THREE.Mesh(new THREE.BoxGeometry(HALF_W, 0.25, DEPTH), matte(0x4f8f3a));
  grass.position.set(-HALF_W / 2, 0.12, -DEPTH / 2);
  const seabed = new THREE.Mesh(new THREE.BoxGeometry(HALF_W, 0.6, DEPTH), matte(0xc9b07a));
  seabed.position.set(HALF_W / 2, -2.2, -DEPTH / 2);
  const water = new THREE.Mesh(
    new THREE.BoxGeometry(HALF_W, 1.9, DEPTH),
    new THREE.MeshStandardMaterial({ color: 0x2a78c8, transparent: true, opacity: 0.85, roughness: 0.2 })
  );
  water.position.set(HALF_W / 2, -0.95, -DEPTH / 2);
  scene.add(soil, grass, seabed, water);
  // 나무 몇 그루: 땅이라는 걸 한눈에
  for (const [x, z] of [[-8, -2], [-6.5, -4.5], [-3, -1.5], [-8.6, -5.5]]) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.6, 8), matte(0x6b4a2a));
    trunk.position.set(x, 0.55, z);
    const leaves = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.1, 12), matte(0x2f7a3a));
    leaves.position.set(x, 1.35, z);
    scene.add(trunk, leaves);
  }

  /* ---- 해와 달 ---- */
  const sun = new THREE.Mesh(new THREE.SphereGeometry(0.9, 32, 16), new THREE.MeshBasicMaterial({ color: 0xffd34d }));
  const moon = new THREE.Mesh(new THREE.SphereGeometry(0.6, 32, 16), new THREE.MeshBasicMaterial({ color: 0xe8e4d4 }));
  scene.add(sun, moon);

  /* ---- 도는 공기 ---- */
  const airPos = new Float32Array(AIR_COUNT * 3);
  const airColor = new Float32Array(AIR_COUNT * 3);
  const airGeometry = new THREE.BufferGeometry();
  airGeometry.setAttribute("position", new THREE.BufferAttribute(airPos, 3));
  airGeometry.setAttribute("color", new THREE.BufferAttribute(airColor, 3));
  const air = new THREE.Points(airGeometry, new THREE.PointsMaterial({ size: 0.22, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false }));
  scene.add(air);
  const seeds = Array.from({ length: AIR_COUNT }, () => ({
    u: Math.random(),
    z: -0.3 - Math.random() * (DEPTH - 0.6),
    wobble: Math.random() * Math.PI * 2,
    lift: (Math.random() - 0.5) * 0.9,
  }));

  // 아래쪽 바람 방향을 보여 주는 큰 화살표
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1, 16), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  arrow.position.set(0, LOW, 0.2);
  scene.add(arrow);

  /* ---- 구름 (낮에 땅 위로 공기가 올라갈 때 생긴다) ---- */
  const cloud = new THREE.Group();
  const cloudMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xaeb8c8, transparent: true, opacity: 0, roughness: 1 }); // 해를 등져도 흰 뭉게구름으로
  for (const [x, y, z, r] of [[0, 0, 0, 0.9], [0.9, -0.15, 0.2, 0.7], [-0.9, -0.2, -0.1, 0.65], [0.3, 0.45, -0.2, 0.6]]) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), cloudMaterial);
    puff.position.set(x, y, z);
    cloud.add(puff);
  }
  cloud.position.set(RISE_X, HIGH + 1.3, -2.5);
  const cloudTouch = new THREE.Mesh(new THREE.SphereGeometry(1.8, 12, 8), new THREE.MeshBasicMaterial());
  cloudTouch.visible = false;
  cloudTouch.userData.body = {
    id: "cloud",
    title: "☁️ 구름",
    text: "땅에서 데워져 올라간 공기는 높은 곳에서 식어요. 그러면 공기 속 수증기가 작은 물방울로 엉겨(응결) 구름이 돼요.",
  };
  cloud.add(cloudTouch);
  scene.add(cloud);

  /* ---- 화면 위 글씨 ---- */
  const labels = {
    land: createLabel(overlay, "땅", "low"),
    sea: createLabel(overlay, "바다", "air"),
    warm: createLabel(overlay, "따뜻한 공기 ↑", "warm"),
    cool: createLabel(overlay, "차가운 공기 ↓", "air"),
    wind: createLabel(overlay, "바람", "season"),
  };
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">🌡️ 공기 온도</p>
    <svg class="gauge" viewBox="0 0 200 58" role="img" aria-label="땅 위와 바다 위 공기 온도">
      <rect width="200" height="58" fill="#0d1436"/>
      <text x="10" y="22" font-size="11" fill="#e8f0ff">땅</text>
      <rect x="36" y="12" width="120" height="12" rx="6" fill="#1e2a5c"/>
      <rect class="bar-land" x="36" y="12" height="12" rx="6" fill="#ff9a52"/>
      <text class="t-land" x="190" y="22" text-anchor="end" font-size="11" fill="#ffe2c4"></text>
      <text x="10" y="46" font-size="11" fill="#e8f0ff">바다</text>
      <rect x="36" y="36" width="120" height="12" rx="6" fill="#1e2a5c"/>
      <rect class="bar-sea" x="36" y="36" height="12" rx="6" fill="#7cc8ff"/>
      <text class="t-sea" x="190" y="46" text-anchor="end" font-size="11" fill="#d6ecff"></text>
    </svg>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const $ = (s) => hud.querySelector(s);
  const hudValue = $(".hud__value");
  const hudSub = $(".hud__sub");
  const bar = (t) => (Math.max(0, Math.min(t - 10, 25)) / 25) * 120;
  let shownKey = "";

  const point = new THREE.Vector3();
  const anchor = new THREE.Vector3();
  let hour = 13;
  let flow = 0; // 공기가 도는 빠르기와 방향 (+ 해풍)
  let time = 0;

  return {
    scene,
    camera,
    controls,
    pickTargets: [cloudTouch],

    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      applyResponsiveFraming(camera, controls, width, height, framing);
    },

    update(dt, state) {
      if (state.paused) hour = state.slider;
      else {
        hour = (hour + dt * HOURS_PER_SECOND * state.speed) % 24;
        state.slider = Math.round(hour * 2) / 2;
      }
      const t = state.paused ? dt : dt * state.speed;
      time += t;
      const temps = coastTemps(hour);
      const wind = breeze(hour);
      if (state.paused && wind.key === "sea") complete("sea");
      if (state.paused && wind.key === "land") complete("land");

      // 해와 달: 6시에 왼쪽(동쪽) 땅 끝에서 떠서 18시에 오른쪽 바다로 진다
      const a = ((hour - 6) / 12) * Math.PI;
      sun.position.set(-Math.cos(a) * 13, Math.sin(a) * 9 + 1, -6);
      moon.position.set(Math.cos(a) * 13, -Math.sin(a) * 9 + 1, -6);
      sun.visible = sun.position.y > -0.5;
      moon.visible = moon.position.y > -0.5;
      const daylight = THREE.MathUtils.clamp(Math.sin(a) * 2 + 0.3, 0, 1);
      scene.background.copy(NIGHT_SKY).lerp(DAY_SKY, daylight);
      sunLight.position.copy(sun.visible ? sun.position : moon.position);
      sunLight.intensity = 0.25 + 1.4 * daylight;
      hemi.intensity = 0.35 + 0.65 * daylight;

      // 공기: 땅과 바다 온도 차이만큼 빨리 돈다. 해풍이면 아래쪽이 바다 → 땅
      flow += (THREE.MathUtils.clamp(wind.diff / 8, -1, 1) - flow) * Math.min(1, t * 2);
      for (let i = 0; i < AIR_COUNT; i += 1) {
        const s = seeds[i];
        s.u += t * flow * 0.06;
        loopPoint(s.u, point);
        const wobble = Math.sin(time * 1.5 + s.wobble) * 0.25;
        airPos[i * 3] = point.x + (point.x === RISE_X || point.x === SINK_X ? wobble : 0);
        airPos[i * 3 + 1] = point.y + (point.y === LOW || point.y === HIGH ? s.lift + wobble * 0.5 : 0);
        airPos[i * 3 + 2] = s.z;
        // 땅 위는 따뜻하고 바다 위는 차갑다 (밤에는 반대)
        const warmth = THREE.MathUtils.clamp((point.x - SINK_X) / (RISE_X - SINK_X), 0, 1);
        const warmSide = wind.diff >= 0 ? warmth : 1 - warmth;
        COOL.clone().lerp(WARM, warmSide).toArray(airColor, i * 3);
      }
      airGeometry.attributes.position.needsUpdate = true;
      airGeometry.attributes.color.needsUpdate = true;
      arrow.rotation.z = flow >= 0 ? Math.PI / 2 : -Math.PI / 2; // 원뿔 꼭짓점을 바람이 가는 쪽으로
      arrow.scale.setScalar(0.4 + Math.abs(flow) * 1.2);

      const cloudiness = THREE.MathUtils.clamp((wind.diff - 3) / 4, 0, 1);
      cloudMaterial.opacity += (cloudiness * 0.95 - cloudMaterial.opacity) * Math.min(1, t * 2);
      cloud.visible = cloudMaterial.opacity > 0.03;
      cloud.scale.setScalar(0.6 + cloudiness * 0.5);
      controls.update();

      const key = `${state.slider}|${wind.key}`;
      if (key !== shownKey) {
        shownKey = key;
        $(".bar-land").setAttribute("width", bar(temps.land).toFixed(1));
        $(".bar-sea").setAttribute("width", bar(temps.sea).toFixed(1));
        $(".t-land").textContent = `${Math.round(temps.land)}°C`;
        $(".t-sea").textContent = `${Math.round(temps.sea)}°C`;
        const when = describeHour(hour);
        if (wind.key === "sea") {
          hudValue.textContent = `${when} · 해풍`;
          hudSub.textContent = "땅이 더 따뜻해서 바다에서 땅으로 불어요";
        } else if (wind.key === "land") {
          hudValue.textContent = `${when} · 육풍`;
          hudSub.textContent = "바다가 더 따뜻해서 땅에서 바다로 불어요";
        } else {
          hudValue.textContent = `${when} · 바람이 잔잔해요`;
          hudSub.textContent = "땅과 바다의 온도가 비슷해요";
        }
        hud.dataset.time = wind.key === "sea" ? "sunset" : "day";
      }

      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const show = !isZoomedOut(controls);
      const warmX = wind.diff >= 0 ? RISE_X : SINK_X;
      anchor.set(-HALF_W + 1.2, -0.6, 0.05);
      labels.land.place(anchor, camera, width, height, show);
      anchor.set(HALF_W - 1.2, -0.6, 0.05);
      labels.sea.place(anchor, camera, width, height, show);
      anchor.set(warmX, (LOW + HIGH) / 2, 0.3);
      labels.warm.place(anchor, camera, width, height, show && wind.key !== "calm");
      anchor.set(-warmX, (LOW + HIGH) / 2, 0.3);
      labels.cool.place(anchor, camera, width, height, show && wind.key !== "calm");
      anchor.set(0, LOW + 0.9, 0.3);
      labels.wind.place(anchor, camera, width, height, show && wind.key !== "calm");
    },
  };
}
