import * as THREE from "three";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { depositHeight, erosionDepth, landHeight, MOUTH, RIVER_END, RIVER_START, slopeAt } from "../../../shared/earth.js";

const HALF_Z = 6; // 땅 앞뒤 절반 길이
const SEG_X = 110;
const SEG_Z = 66;
const CYCLE = 34; // 스스로 흐를 때 한 번 도는 시간(초): 30초 흐르고 4초 멈춰 보여 준다
const FLOW_COUNT = 140;

/** 강 한가운데 줄: 하류로 갈수록 크게 굽이친다 */
const center = (x) => (0.15 + 0.09 * (x - RIVER_START)) * Math.sin(0.55 * x);
/** 강폭 절반: 상류는 좁고 하류는 넓다 */
const halfWidth = (x) => 0.35 + 0.075 * (x - RIVER_START);
/** 골짜기 비탈: 상류일수록 가파르다 */
const wall = (x) => 0.12 + 0.55 * Math.min(slopeAt(x) / slopeAt(RIVER_START), 1);

/** 강 바닥 높이 */
const bedHeight = (x, time) => landHeight(x) - 0.35 - erosionDepth(x, time) + depositHeight(x, time) * 0.6;

/** 땅 높이: 강에서 멀어질수록 언덕이 오르고, 강 근처는 깎이며, 하구에는 모래가 쌓인다 */
function terrain(x, z, time) {
  const d = Math.abs(z - center(x));
  const w = halfWidth(x);
  const base = landHeight(x) + wall(x) * Math.max(d - w, 0) * 1.2;
  const carve = (0.35 + erosionDepth(x, time)) * Math.exp(-((d / (w * 1.25)) ** 2));
  const fan = depositHeight(x, time) * Math.exp(-(((z - center(x)) / 2.6) ** 2));
  return base - carve + fan;
}

const GRASS = new THREE.Color(0x5f9a45);
const ROCK = new THREE.Color(0x8a8278);
const SAND = new THREE.Color(0xe2c68a);
const BED = new THREE.Color(0x6b5a44);

export function createScene({ canvas, overlay, complete }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9cc8f0);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  const controls = createOrbitControls(camera, canvas, { minDistance: 6, maxDistance: 45 });
  controls.maxPolarAngle = Math.PI / 2 - 0.08;
  const framing = {
    direction: new THREE.Vector3(0.05, 0.85, 1).normalize(),
    wideTargetX: 0,
    narrowTargetX: 1.2,
    wideDistance: 18,
    narrowDistance: 38,
    targetY: 0.6,
    narrowTargetY: 4,
  };

  scene.add(new THREE.HemisphereLight(0xeaf3ff, 0x40382a, 1.1));
  const key = new THREE.DirectionalLight(0xfff4dc, 1.6);
  key.position.set(-6, 12, 6);
  scene.add(key);

  /* ---- 땅 (높이를 시간에 따라 다시 계산한다) ---- */
  const geometry = new THREE.PlaneGeometry(RIVER_END - RIVER_START, HALF_Z * 2, SEG_X, SEG_Z);
  geometry.rotateX(-Math.PI / 2);
  const colors = new Float32Array(geometry.attributes.position.count * 3);
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const land = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: false }));
  scene.add(land);

  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(RIVER_END - MOUTH + 1, HALF_Z * 2),
    new THREE.MeshStandardMaterial({ color: 0x2a78c8, transparent: true, opacity: 0.8, roughness: 0.2 })
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.set((RIVER_END + MOUTH - 1) / 2, 0, 0);
  scene.add(sea);

  // 강물: 강 바닥을 따라가는 띠
  const RIBBON = 90;
  const ribbonGeometry = new THREE.BufferGeometry();
  ribbonGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array((RIBBON + 1) * 2 * 3), 3));
  const index = [];
  for (let i = 0; i < RIBBON; i += 1) {
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  ribbonGeometry.setIndex(index);
  const river = new THREE.Mesh(ribbonGeometry, new THREE.MeshStandardMaterial({ color: 0x3c8fe0, transparent: true, opacity: 0.85, roughness: 0.15, side: THREE.DoubleSide }));
  scene.add(river);
  const riverX = (i) => RIVER_START + 0.2 + (i / RIBBON) * (MOUTH + 0.4 - RIVER_START - 0.2);

  // 흐르는 물결: 상류에서는 빠르고 하류로 갈수록 느리다
  const flowPos = new Float32Array(FLOW_COUNT * 3);
  const flowGeometry = new THREE.BufferGeometry();
  flowGeometry.setAttribute("position", new THREE.BufferAttribute(flowPos, 3));
  const flow = new THREE.Points(flowGeometry, new THREE.PointsMaterial({ color: 0xe6f6ff, size: 0.12 }));
  scene.add(flow);
  const flowSeeds = Array.from({ length: FLOW_COUNT }, () => ({ x: RIVER_START + Math.random() * (MOUTH - RIVER_START), side: Math.random() * 2 - 1 }));

  /* ---- 상류의 큰 돌, 하구 모래톱 (누를 수 있다) ---- */
  const boulderBody = {
    id: "boulder",
    title: "🪨 상류의 큰 돌",
    text: "상류는 경사가 급해서 물이 빠르게 흘러요. 빠른 물은 땅을 많이 깎고(침식) 큰 돌도 굴려요. 그래서 상류에는 크고 모난 돌이 많아요.",
  };
  const boulders = [-8.6, -7.8, -7.1, -6.2].map((x, i) => {
    const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22 + (i % 2) * 0.1, 0), new THREE.MeshStandardMaterial({ color: 0x9a9288, roughness: 1, flatShading: true }));
    mesh.userData.body = boulderBody;
    mesh.userData.x = x;
    mesh.userData.offset = (i % 2 ? 1 : -1) * 0.25;
    scene.add(mesh);
    return mesh;
  });
  const boulderTouch = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 8), new THREE.MeshBasicMaterial());
  boulderTouch.visible = false;
  boulderTouch.userData.body = boulderBody;
  scene.add(boulderTouch);
  const deltaTouch = new THREE.Mesh(new THREE.SphereGeometry(1.4, 12, 8), new THREE.MeshBasicMaterial());
  deltaTouch.visible = false;
  deltaTouch.userData.body = {
    id: "delta",
    title: "🏖️ 하구에 쌓인 모래",
    text: "강이 바다에 가까워지면 경사가 완만해져 물이 느려져요. 느린 물은 실어 온 흙과 모래를 내려놓아요(퇴적). 그래서 하구에는 넓은 모래톱이 생겨요.",
  };
  deltaTouch.position.set(MOUTH, 0.2, center(MOUTH));
  scene.add(deltaTouch);

  /* ---- 화면 위 글씨 ---- */
  const labels = {
    up: createLabel(overlay, "상류 · 깎아요", "warm"),
    down: createLabel(overlay, "하류 · 쌓아요", "season"),
    sea: createLabel(overlay, "바다", "air"),
  };
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">🏞️ 흐르는 물이 하는 일</p>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const hudValue = hud.querySelector(".hud__value");
  const hudSub = hud.querySelector(".hud__sub");

  const anchor = new THREE.Vector3();
  const color = new THREE.Color();
  let time = 0.3;
  let built = -1;
  let clock = 0.3 * 30;

  function build(t) {
    built = t;
    const pos = geometry.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = terrain(x, z, t);
      pos.setY(i, h);
      const d = Math.abs(z - center(x));
      const w = halfWidth(x);
      const steep = Math.min(wall(x) * 1.6, 1);
      if (d < w * 0.9) color.copy(BED);
      else if (depositHeight(x, t) * Math.exp(-(((z - center(x)) / 2.6) ** 2)) > 0.08 || (x > MOUTH - 1.5 && h < 0.5)) color.copy(SAND);
      else color.copy(GRASS).lerp(ROCK, x < -2 ? steep * Math.min((d - w) / 1.5, 1) : 0);
      color.toArray(colors, i * 3);
    }
    pos.needsUpdate = true;
    geometry.attributes.color.needsUpdate = true;
    geometry.computeVertexNormals();

    const rp = ribbonGeometry.attributes.position;
    for (let i = 0; i <= RIBBON; i += 1) {
      const x = riverX(i);
      const y = Math.max(bedHeight(x, t) + 0.12, 0.02);
      const w = halfWidth(x) * 0.8;
      rp.setXYZ(i * 2, x, y, center(x) - w);
      rp.setXYZ(i * 2 + 1, x, y, center(x) + w);
    }
    rp.needsUpdate = true;
    ribbonGeometry.computeVertexNormals();

    boulders.forEach((b) => {
      const x = b.userData.x;
      b.position.set(x, bedHeight(x, t) + 0.15, center(x) + b.userData.offset);
    });
    boulderTouch.position.set(-7.4, bedHeight(-7.4, t) + 0.3, center(-7.4));

    const years = t >= 1 ? "1만" : (Math.round(t * 100) * 100).toLocaleString("ko-KR");
    hudValue.textContent = t < 0.01 ? "강물이 흐르기 시작해요" : "상류는 깎이고, 하구에는 쌓여요";
    hudSub.textContent =
      t < 0.01
        ? "막대로 시간을 흘려 보세요"
        : `${years}년 동안 상류 골짜기는 깊어지고, 하구 모래톱은 넓어졌어요`;
  }

  return {
    scene,
    camera,
    controls,
    pickTargets: [boulderTouch, ...boulders, deltaTouch],

    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      applyResponsiveFraming(camera, controls, width, height, framing);
    },

    update(dt, state) {
      if (state.paused) time = state.slider / 100;
      else {
        clock = (clock + dt * state.speed) % CYCLE;
        time = Math.min(clock / 30, 1);
        state.slider = Math.round(time * 100);
      }
      if (state.paused && time >= 0.6) complete("erode");
      if (Math.abs(time - built) > 0.004) build(time);

      {
        const t = state.paused ? dt : dt * state.speed; // 시간을 멈춰도 강물은 계속 흐른다
        flowSeeds.forEach((s, i) => {
          s.x += t * (0.6 + 2.6 * Math.min(slopeAt(s.x) / slopeAt(RIVER_START), 1));
          if (s.x > MOUTH + 0.3) s.x = RIVER_START + 0.3 + Math.random() * 0.5;
          flowPos[i * 3] = s.x;
          flowPos[i * 3 + 1] = Math.max(bedHeight(s.x, built) + 0.16, 0.05);
          flowPos[i * 3 + 2] = center(s.x) + s.side * halfWidth(s.x) * 0.6;
        });
        flowGeometry.attributes.position.needsUpdate = true;
      }
      controls.update();

      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const show = !isZoomedOut(controls);
      anchor.set(-7, landHeight(-7) + 1.4, -3.5);
      labels.up.place(anchor, camera, width, height, show);
      anchor.set(3.2, landHeight(3.2) + 1, -3.5);
      labels.down.place(anchor, camera, width, height, show);
      anchor.set(8.6, 0.6, 3);
      labels.sea.place(anchor, camera, width, height, show);
    },
  };
}
