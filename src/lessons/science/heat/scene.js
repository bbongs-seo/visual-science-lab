import * as THREE from "three";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { conductStep, ROOM } from "../../../shared/matter.js";

const CELLS = 24; // 막대를 나눈 칸 수
const ROD_LEN = 6;
const ROD_START = -7.2; // 막대가 불에서 나오는 곳
const MAX_HOT = 320; // 불이 가장 셀 때 막대 끝 온도
const COPPER = 40; // 전도율(화면용): 구리는 나무보다 훨씬 빠르다
const WOOD = 0.12;
const POT = new THREE.Vector3(4.5, 0, 0);
const POT_R = 2;
const POT_H = 2.6;
const WATER_COUNT = 220;
const POT_BASE = 2; // 냄비 바닥 높이: 불꽃 위 삼발이에 올린다

/** 온도 → 색: 방 온도는 파랑, 뜨거울수록 빨강을 지나 노랑 */
const COLD = new THREE.Color(0x3f7fff);
const MID = new THREE.Color(0xff3b30);
const HOT = new THREE.Color(0xffe066);
function heatColor(t, max, out) {
  const k = THREE.MathUtils.clamp((t - ROOM) / (max - ROOM), 0, 1);
  return k < 0.5 ? out.copy(COLD).lerp(MID, k * 2) : out.copy(MID).lerp(HOT, (k - 0.5) * 2);
}

export function createScene({ canvas, overlay, complete }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  const controls = createOrbitControls(camera, canvas, { minDistance: 6, maxDistance: 40 });
  controls.maxPolarAngle = Math.PI / 2 - 0.05;
  const framing = {
    direction: new THREE.Vector3(0.1, 0.55, 1).normalize(),
    wideTargetX: -0.6,
    narrowTargetX: -0.4,
    wideDistance: 14,
    narrowDistance: 27,
    targetY: 1.6,
    narrowTargetY: 4,
  };

  scene.add(new THREE.HemisphereLight(0xe6edff, 0x2a2018, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 1.3);
  key.position.set(-4, 9, 7);
  scene.add(key);

  const table = new THREE.Mesh(new THREE.BoxGeometry(22, 0.4, 9), new THREE.MeshStandardMaterial({ color: 0x3a3352, roughness: 0.9 }));
  table.position.set(-0.5, -0.2, -1);
  scene.add(table);

  /* ---- 버너 두 개: 불꽃 세기는 막대로 ---- */
  const flameMaterial = new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0.85 });
  const burner = (x) => {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1, 0.6, 32), new THREE.MeshStandardMaterial({ color: 0x5a6070, metalness: 0.4, roughness: 0.5 }));
    base.position.set(x, 0.3, 0);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1, 24, 1, true), flameMaterial);
    flame.position.set(x, 1.1, 0);
    scene.add(base, flame);
    return flame;
  };
  const flames = [burner(ROD_START + 0.4), burner(POT.x)]; // 막대는 불 쪽 끝이 불꽃 바로 위에 온다

  /* ---- 구리 막대와 나무 막대 (칸마다 색이 바뀐다) ---- */
  const makeRod = (y, z, size, id, title, text) => {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(ROD_LEN / CELLS + 0.002, size, size), new THREE.MeshStandardMaterial({ roughness: 0.6 }), CELLS);
    const m = new THREE.Matrix4();
    for (let i = 0; i < CELLS; i += 1) {
      mesh.setMatrixAt(i, m.makeTranslation(ROD_START + (i + 0.5) * (ROD_LEN / CELLS), y, z));
      mesh.setColorAt(i, COLD);
    }
    mesh.userData.body = { id, title, text };
    scene.add(mesh);
    return { mesh, temps: Array(CELLS).fill(ROOM) };
  };
  const copper = makeRod(1.9, -0.45, 0.28, "copper", "🔶 구리 막대", "구리 같은 금속은 열이 아주 잘 전해져요. 불에 닿은 쪽부터 차례로 뜨거워져서 금방 반대쪽 끝까지 뜨거워져요.");
  const wood = makeRod(1.9, 0.45, 0.32, "wood", "🪵 나무 막대", "나무는 열이 잘 전해지지 않아요. 불 쪽 끝은 뜨거워도 반대쪽 끝은 차가워서, 냄비 손잡이나 주걱으로 써요.");
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.8, 1.4), new THREE.MeshStandardMaterial({ color: 0x8a90a0 }));
  stand.position.set(ROD_START + ROD_LEN + 0.15, 0.9, 0);
  scene.add(stand);

  /* ---- 유리 냄비와 물 알갱이 ---- */
  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(POT_R + 0.06, POT_R + 0.06, POT_H, 48, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false })
  );
  glass.position.set(POT.x, POT_BASE + POT_H / 2, 0);
  glass.userData.body = {
    id: "pot",
    title: "🫕 유리 냄비 속 물",
    text: "아래에서 데워진 물은 가벼워져 위로 올라가고, 위쪽의 차가운 물은 아래로 내려와요. 이렇게 물이 돌면서 전체가 데워지는 것을 대류라고 해요.",
  };
  const potBottom = new THREE.Mesh(new THREE.CylinderGeometry(POT_R + 0.06, POT_R + 0.06, 0.1, 48), new THREE.MeshStandardMaterial({ color: 0x9aa3b5 }));
  potBottom.position.set(POT.x, POT_BASE - 0.05, 0);
  const waterBody = new THREE.Mesh(
    new THREE.CylinderGeometry(POT_R, POT_R, POT_H - 0.3, 48),
    new THREE.MeshStandardMaterial({ color: 0x3f8fff, transparent: true, opacity: 0.14, depthWrite: false })
  );
  waterBody.position.set(POT.x, POT_BASE + (POT_H - 0.3) / 2, 0);
  scene.add(glass, potBottom, waterBody);
  for (let k = 0; k < 3; k += 1) {
    const a = (k / 3) * Math.PI * 2 + 0.5;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, POT_BASE, 8), new THREE.MeshStandardMaterial({ color: 0x8a90a0 }));
    leg.position.set(POT.x + Math.cos(a) * (POT_R - 0.2), POT_BASE / 2, Math.sin(a) * (POT_R - 0.2));
    scene.add(leg);
  }

  const water = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshStandardMaterial({ roughness: 0.4 }), WATER_COUNT);
  scene.add(water);
  const drops = Array.from({ length: WATER_COUNT }, () => ({
    r: Math.sqrt(Math.random()) * (POT_R - 0.15),
    angle: Math.random() * Math.PI * 2,
    y: Math.random() * (POT_H - 0.5),
    temp: ROOM,
  }));
  const waterH = POT_H - 0.5;

  /* ---- 화면 위 글씨 ---- */
  const labels = {
    copper: createLabel(overlay, "구리", "warm"),
    wood: createLabel(overlay, "나무", "low"),
    conduct: createLabel(overlay, "전도", "season"),
    convect: createLabel(overlay, "대류", "season"),
  };
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">🌡️ 끝부분 온도</p>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const hudValue = hud.querySelector(".hud__value");
  const hudSub = hud.querySelector(".hud__sub");
  let shown = "";

  const color = new THREE.Color();
  const anchor = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  let fire = 0.7;
  let convectTime = 0;
  let time = 0;

  return {
    scene,
    camera,
    controls,
    pickTargets: [wood.mesh, copper.mesh, glass],

    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      applyResponsiveFraming(camera, controls, width, height, framing);
    },

    update(dt, state) {
      controls.update();
      fire = state.slider / 100;
      flames.forEach((flame) => {
        flame.visible = fire > 0.01;
        flame.scale.set(0.6 + fire * 0.6, 0.3 + fire * 1.1 + Math.sin(time * 18) * 0.05 * fire, 0.6 + fire * 0.6);
      });
      if (state.paused) return;
      const t = Math.min(dt * state.speed, 0.1);
      time += t;
      const hot = ROOM + (MAX_HOT - ROOM) * fire;

      // 전도: 불 쪽(0번 칸)에서 칸을 따라 퍼진다
      for (const [rod, conductivity] of [[copper, COPPER], [wood, WOOD]]) {
        rod.temps = conductStep(rod.temps, { conductivity, hot, dt: t });
        rod.temps.forEach((temp, i) => rod.mesh.setColorAt(i, heatColor(temp, MAX_HOT, color)));
        rod.mesh.instanceColor.needsUpdate = true;
      }
      const copperEnd = copper.temps[CELLS - 1];
      const woodEnd = wood.temps[CELLS - 1];
      if (copperEnd > ROOM + 60) complete("conduct");

      // 대류: 가운데로 오르고 가장자리로 내려오는 고리 흐름. 바닥에서 데워지고 위에서 조금 식는다
      const speed = 0.25 + 1.4 * fire;
      let sum = 0;
      drops.forEach((d, i) => {
        const u = d.r / POT_R; // 0 가운데 ~ 1 가장자리
        const v = d.y / waterH; // 0 바닥 ~ 1 수면
        const up = Math.cos(Math.PI * u); // 가운데는 위로, 가장자리는 아래로
        const out = Math.sin(Math.PI * u) * Math.cos(Math.PI * v) * -1; // 위쪽은 바깥으로, 아래쪽은 안쪽으로
        d.y = THREE.MathUtils.clamp(d.y + up * Math.sin(Math.PI * (0.05 + 0.9 * v)) * speed * t, 0, waterH);
        d.r = THREE.MathUtils.clamp(d.r + out * speed * 0.8 * t + (Math.random() - 0.5) * 0.05 * t, 0.02, POT_R - 0.15);
        d.angle += (Math.random() - 0.5) * 0.4 * t;
        if (v < 0.15) d.temp += (hot * 0.32 + ROOM * 0.68 - d.temp) * Math.min(1, t * fire * 2);
        d.temp += (ROOM - d.temp) * t * (v > 0.85 ? 0.25 : 0.03);
        sum += d.temp;
        matrix.makeTranslation(POT.x + Math.cos(d.angle) * d.r, POT_BASE + 0.1 + d.y, Math.sin(d.angle) * d.r);
        water.setMatrixAt(i, matrix);
        water.setColorAt(i, heatColor(d.temp, ROOM + 80, color));
      });
      water.instanceMatrix.needsUpdate = true;
      water.instanceColor.needsUpdate = true;
      const waterTemp = sum / WATER_COUNT;
      convectTime = fire > 0.3 ? convectTime + t : 0;
      if (convectTime > 4) complete("convect");

      const text = `${Math.round(copperEnd)}|${Math.round(woodEnd)}|${Math.round(waterTemp)}`;
      if (text !== shown) {
        shown = text;
        hudValue.textContent = `구리 ${Math.round(copperEnd)}°C · 나무 ${Math.round(woodEnd)}°C`;
        hudSub.textContent = fire < 0.01 ? `불을 끄면 열이 빠져나가 식어요 · 물 ${Math.round(waterTemp)}°C` : `냄비 속 물 평균 ${Math.round(waterTemp)}°C`;
        hud.dataset.time = copperEnd > ROOM + 60 ? "sunset" : "day";
      }

      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const show = !isZoomedOut(controls);
      labels.copper.place(anchor.set(ROD_START + ROD_LEN + 0.9, 1.9, -0.45), camera, width, height, show, -14); // 두 이름표를 위아래로 벌린다
      labels.wood.place(anchor.set(ROD_START + ROD_LEN + 0.9, 1.9, 0.6), camera, width, height, show, 14);
      labels.conduct.place(anchor.set(ROD_START + ROD_LEN / 2, 3.1, 0), camera, width, height, show);
      labels.convect.place(anchor.set(POT.x, POT_BASE + POT_H + 0.6, 0), camera, width, height, show);
    },
  };
}
