import * as THREE from "three";
import { applyResponsiveFraming, createOrbitControls } from "../../../shared/three/stage.js";
import { evaporationRate, waterState } from "../../../shared/matter.js";

const SIDE = 5; // 얼음일 때 한 변 알갱이 수
const COUNT = SIDE ** 3;
const R = 0.16; // 알갱이 반지름 (아주 크게 확대)
const SPACING = 0.4;
const HALF = 1.78; // 그릇 안쪽 절반 너비
const TOP = 4.05; // 뚜껑 아래
const FLOOR = R + 0.02;
const FULL_LEVEL = 0.95; // 알갱이가 모두 물일 때 물높이
const CHANGE_RATE = 1.6; // 얼고 녹고 끓는 빠르기 (초당)
const CONDENSE_RATE = 0.6; // 100°C 아래에서 수증기가 다시 물로 모이는 빠르기 (초당)
const SWEEP = (Math.PI * 2) / 40; // 스스로 온도를 바꿀 때 40초에 한 번 오르내린다
const SOLID = 0;
const LIQUID = 1;
const GAS = 2;
const COLORS = [new THREE.Color(0xd6f1ff), new THREE.Color(0x3fb2ff), new THREE.Color(0xf2fbff)];

const GAUGE_SVG = `
  <svg class="gauge" viewBox="0 0 200 70" role="img" aria-label="온도계">
    <rect width="200" height="70" fill="#0d1436"/>
    <rect x="16" y="26" width="168" height="14" rx="7" fill="#1e2a5c"/>
    <rect class="thermo__fill" x="16" y="26" height="14" rx="7"/>
    <line x1="47.5" y1="20" x2="47.5" y2="46" stroke="#bfe8ff" stroke-width="1.5"/>
    <line x1="152.5" y1="20" x2="152.5" y2="46" stroke="#ff9a62" stroke-width="1.5"/>
    <text x="47.5" y="15" text-anchor="middle" font-size="10" fill="#bfe8ff">0°C 얼어요</text>
    <text x="152.5" y="15" text-anchor="middle" font-size="10" fill="#ffc29a">100°C 끓어요</text>
    <text x="30" y="60" text-anchor="middle" font-size="10" fill="#bfe8ff">얼음</text>
    <text x="100" y="60" text-anchor="middle" font-size="10" fill="#7cc8ff">물</text>
    <text x="170" y="60" text-anchor="middle" font-size="10" fill="#ffe2c4">수증기</text>
  </svg>`;

const toGauge = (t) => 16 + ((THREE.MathUtils.clamp(t, -30, 130) + 30) / 160) * 168;

export function createScene({ canvas, overlay, complete }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  const controls = createOrbitControls(camera, canvas, { minDistance: 5, maxDistance: 24 });
  const framing = {
    direction: new THREE.Vector3(0.55, 0.5, 1).normalize(),
    wideTargetX: 0.6,
    narrowTargetX: 0,
    wideDistance: 10,
    narrowDistance: 14.5,
    targetY: 2,
    narrowTargetY: 2.9,
  };

  scene.add(new THREE.HemisphereLight(0xdce9ff, 0x1a1530, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(4, 8, 6);
  scene.add(key);

  /* ---- 뚜껑 덮은 유리 그릇과 그 아래 가열판 ---- */
  const glassBox = new THREE.BoxGeometry(HALF * 2 + 0.1, TOP + 0.1, HALF * 2 + 0.1);
  glassBox.translate(0, (TOP + 0.1) / 2 - 0.05, 0);
  const glass = new THREE.Mesh(
    glassBox,
    new THREE.MeshStandardMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide })
  );
  glass.renderOrder = 5;
  glass.userData.body = {
    id: "glass",
    title: "🫙 뚜껑 덮은 유리 그릇",
    text: "뚜껑을 덮어서 수증기가 밖으로 나가지 못해요. 그래서 끓어서 수증기가 되었던 물도 식히면 다시 물로 돌아와요.",
  };
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(glassBox),
    new THREE.LineBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.55 })
  );
  const lid = new THREE.Mesh(
    new THREE.BoxGeometry(HALF * 2 + 0.3, 0.12, HALF * 2 + 0.3),
    new THREE.MeshStandardMaterial({ color: 0x8fa3c8, roughness: 0.5, transparent: true, opacity: 0.55 })
  );
  lid.position.y = TOP + 0.11;
  scene.add(glass, edges, lid);

  const plateMaterial = new THREE.MeshStandardMaterial({ color: 0x2a2f45, roughness: 0.6, emissive: 0x000000 });
  const plate = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2 + 0.8, 0.3, HALF * 2 + 0.8), plateMaterial);
  plate.position.y = -0.2;
  plate.userData.body = {
    id: "plate",
    title: "🔥 데우고 식히는 판",
    text: "온도를 올리면 빨갛게 달아올라 물을 데우고, 온도를 내리면 파랗게 차가워져 물을 식혀요.",
  };
  scene.add(plate);

  /* ---- 얼음 덩어리와 물 (알갱이가 얼마나 그 상태에 있는지에 따라 진해진다) ---- */
  const block = SIDE * SPACING;
  const ice = new THREE.Mesh(
    new THREE.BoxGeometry(block, block, block),
    new THREE.MeshStandardMaterial({ color: 0xe6f7ff, transparent: true, opacity: 0, depthWrite: false, roughness: 0.2 })
  );
  ice.position.y = FLOOR - R + block / 2;
  const water = new THREE.Mesh(
    new THREE.BoxGeometry(HALF * 2, 1, HALF * 2),
    new THREE.MeshStandardMaterial({ color: 0x2f8fff, transparent: true, opacity: 0, depthWrite: false, roughness: 0.15 })
  );
  water.geometry.translate(0, 0.5, 0);
  ice.renderOrder = water.renderOrder = 4;
  scene.add(ice, water);

  /* ---- 물 알갱이 ---- */
  const particles = new THREE.InstancedMesh(
    new THREE.SphereGeometry(R, 16, 12),
    new THREE.MeshStandardMaterial({ roughness: 0.3 }),
    COUNT
  );
  particles.userData.body = {
    id: "particle",
    title: "💧 물 알갱이 (아주 크게 확대)",
    text: "물은 눈에 보이지 않을 만큼 작은 알갱이가 아주 많이 모여 있어요. 따뜻할수록 알갱이가 더 빠르게 움직여요.",
  };
  scene.add(particles);

  const home = [];
  const pos = [];
  const vel = [];
  const wobble = [];
  const mode = new Uint8Array(COUNT).fill(LIQUID);
  const offset = (SIDE - 1) / 2;
  for (let i = 0; i < COUNT; i += 1) {
    const x = i % SIDE;
    const y = Math.floor(i / (SIDE * SIDE));
    const z = Math.floor(i / SIDE) % SIDE;
    home.push(new THREE.Vector3((x - offset) * SPACING, FLOOR + y * SPACING, (z - offset) * SPACING));
    pos.push(new THREE.Vector3((Math.random() * 2 - 1) * (HALF - R), FLOOR + Math.random() * (FULL_LEVEL - FLOOR), (Math.random() * 2 - 1) * (HALF - R)));
    vel.push(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize());
    wobble.push(new THREE.Vector3(Math.random(), Math.random(), Math.random()).multiplyScalar(Math.PI * 2));
  }

  /* ---- 정보판 ---- */
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">🌡️ 온도와 물의 상태</p>
    ${GAUGE_SVG}
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const fill = hud.querySelector(".thermo__fill");
  const hudValue = hud.querySelector(".hud__value");
  const hudSub = hud.querySelector(".hud__sub");
  let shown = "";

  const matrix = new THREE.Matrix4();
  const target = new THREE.Vector3();
  const heatColor = new THREE.Color();
  let temperature = 20;
  let written = 20; // 장면이 막대에 쓴 값. 막대 값이 이것과 다르면 아이가 직접 움직인 것
  let manual = false;
  let sweep = Math.acos((50 - 20) / 75);
  let frozen = false;
  let time = 0;

  const chance = (rate, dt) => Math.random() < 1 - Math.exp(-rate * dt);

  function step(dt) {
    const state = waterState(temperature).key;
    const heat = THREE.MathUtils.clamp((temperature + 30) / 160, 0, 1);
    let solids = 0;
    let liquids = 0;
    for (let i = 0; i < COUNT; i += 1) {
      // 상태 바꾸기: 한꺼번에가 아니라 알갱이마다 조금씩
      if (state === "solid" && mode[i] !== SOLID && chance(CHANGE_RATE, dt)) mode[i] = SOLID;
      else if (state === "gas" && mode[i] !== GAS && chance(CHANGE_RATE, dt)) mode[i] = GAS;
      else if (state === "liquid") {
        if (mode[i] === SOLID && chance(CHANGE_RATE, dt)) mode[i] = LIQUID;
        else if (mode[i] === GAS && chance(CONDENSE_RATE, dt)) mode[i] = LIQUID;
        else if (mode[i] === LIQUID && chance(evaporationRate(temperature), dt)) mode[i] = GAS;
      }
      if (mode[i] === SOLID) solids += 1;
      if (mode[i] === LIQUID) liquids += 1;
    }
    const level = FLOOR + (FULL_LEVEL - FLOOR) * Math.max(liquids / COUNT, 0.08);

    for (let i = 0; i < COUNT; i += 1) {
      const p = pos[i];
      const v = vel[i];
      if (mode[i] === SOLID) {
        // 제자리에서 떤다: 따뜻할수록 크게
        const a = 0.012 + 0.04 * heat;
        const w = wobble[i];
        target.set(Math.sin(time * 19 + w.x), Math.sin(time * 23 + w.y), Math.sin(time * 17 + w.z)).multiplyScalar(a).add(home[i]);
        p.lerp(target, Math.min(1, dt * 5));
      } else {
        const gas = mode[i] === GAS;
        const speed = gas ? 1.6 + 2.2 * Math.max(0, (temperature - 60) / 70) : 0.35 + 1.1 * heat;
        v.x += (Math.random() - 0.5) * 6 * dt;
        v.y += (Math.random() - 0.5) * 6 * dt;
        v.z += (Math.random() - 0.5) * 6 * dt;
        v.setLength(speed);
        const falling = !gas && p.y > level + 0.02;
        if (falling) v.y = Math.min(v.y, -2.5); // 녹거나 식어 물이 된 알갱이는 아래로 떨어져 모인다
        p.addScaledVector(v, dt);
        const top = gas ? TOP - R : falling ? TOP - R : level;
        const bounce = (axis, lo, hi) => {
          if (p[axis] < lo) {
            p[axis] = lo;
            v[axis] = Math.abs(v[axis]);
          } else if (p[axis] > hi) {
            p[axis] = hi;
            v[axis] = -Math.abs(v[axis]);
          }
        };
        bounce("x", -HALF + R, HALF - R);
        bounce("z", -HALF + R, HALF - R);
        bounce("y", FLOOR, top);
      }
      matrix.makeTranslation(p.x, p.y, p.z);
      particles.setMatrixAt(i, matrix);
      particles.setColorAt(i, COLORS[mode[i]]);
    }
    particles.instanceMatrix.needsUpdate = true;
    particles.instanceColor.needsUpdate = true;

    ice.material.opacity += ((solids / COUNT) * 0.3 - ice.material.opacity) * Math.min(1, dt * 4);
    water.material.opacity += ((liquids / COUNT > 0.05 ? 0.28 : 0) - water.material.opacity) * Math.min(1, dt * 4);
    water.scale.y = level - FLOOR + R;
    water.position.y = FLOOR - R;
    return { solids, liquids };
  }

  return {
    scene,
    camera,
    controls,
    pickTargets: [particles, plate, glass],

    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      applyResponsiveFraming(camera, controls, width, height, framing);
    },

    update(dt, state) {
      controls.update();
      if (state.slider !== written) manual = true; // 아이가 막대를 잡으면 스스로 바꾸기를 멈춘다
      if (state.paused) return;
      const t = dt * state.speed;
      time += t;
      if (manual) temperature = state.slider;
      else {
        sweep += t * SWEEP;
        temperature = 50 - 75 * Math.cos(sweep);
        state.slider = written = Math.round(temperature);
      }

      const { solids, liquids } = step(Math.min(t, 0.05));

      const info = waterState(temperature);
      if (manual) {
        if (info.key === "solid" && solids > COUNT * 0.9) {
          frozen = true;
          complete("freeze");
        }
        if (frozen && info.key === "liquid" && liquids > COUNT * 0.85) complete("melt");
        if (info.key === "gas") complete("boil");
      }

      // 가열판: 뜨거우면 붉게, 0°C 아래면 파랗게
      const hot = THREE.MathUtils.clamp((temperature - 20) / 100, 0, 1);
      const cold = THREE.MathUtils.clamp(-temperature / 30, 0, 1);
      heatColor.setRGB(0.9 * hot, 0.25 * hot + 0.3 * cold, 0.9 * cold);
      plateMaterial.emissive.copy(heatColor);

      const rounded = Math.round(temperature);
      const key = `${rounded}|${info.key}`;
      if (key !== shown) {
        shown = key;
        fill.setAttribute("width", (toGauge(rounded) - 16).toFixed(1));
        fill.setAttribute("fill", info.key === "solid" ? "#bfe8ff" : info.key === "liquid" ? "#3fb2ff" : "#ff8a5c");
        hudValue.textContent = `${rounded}°C · ${info.name} (${info.kind})`;
        hudSub.textContent =
          info.key === "solid"
            ? "알갱이가 제자리에서 떨기만 해요"
            : info.key === "gas"
              ? "알갱이가 그릇을 가득 채우며 날아다녀요"
              : rounded >= 60
                ? "알갱이가 빨라지고, 표면에서 날아가요(증발)"
                : "알갱이가 자유롭게 움직여요";
        hud.dataset.time = info.key === "gas" ? "sunset" : "day";
      }
    },
  };
}
