import * as THREE from "three";
import { applyResponsiveFraming, createLabel, createOrbitControls, getRenderer, isZoomedOut } from "../../../shared/three/stage.js";
import { ERUPT_FROM, QUAKE_FROM, volcanoStage } from "../../../shared/earth.js";

const HALF_W = 9; // 땅 덩어리 절반 너비
const DEPTH = 6; // 땅 덩어리 앞뒤 길이 (앞면 z=0 이 자른 면)
const CONE_R = 4.5;
const CONE_H = 3.3;
const CRATER_R = 0.7;
const CHAMBER = new THREE.Vector2(0, -4.3);
const PIPE_W = 0.5;
const PIPE_BOTTOM = -3.4;
const FOCUS = new THREE.Vector3(4.2, -2.6, 0.03); // 진원
const CYCLE = 30; // 스스로 차오를 때 한 번 도는 시간(초): 24초 차오르고 6초 분화
const ASH_COUNT = 420;
const LAYERS = [
  { top: 0, bottom: -0.6, color: 0x6b5a3a, name: "흙" },
  { top: -0.6, bottom: -2.2, color: 0x8a7a66 },
  { top: -2.2, bottom: -4, color: 0x6e6458 },
  { top: -4, bottom: -6, color: 0x4e4640 },
];

const rock = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.95 });
const flat = (shape, material, z = 0.01) => {
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), material);
  mesh.position.z = z;
  return mesh;
};

export function createScene({ canvas, overlay, complete, signal }) {
  const renderer = getRenderer();
  renderer.localClippingEnabled = true; // 용암이 위에서부터 흘러내리는 모습을 자르는 면으로 그린다
  signal.addEventListener("abort", () => (renderer.localClippingEnabled = false));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 300);
  const controls = createOrbitControls(camera, canvas, { minDistance: 8, maxDistance: 50 });
  const framing = {
    direction: new THREE.Vector3(0.3, 0.42, 1).normalize(),
    wideTargetX: 0.4,
    narrowTargetX: 0.6,
    wideDistance: 24,
    narrowDistance: 36,
    targetY: 0.6,
    narrowTargetY: 2.6,
  };

  scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x2a1a10, 1.0));
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  key.position.set(-6, 10, 8);
  scene.add(key);

  /* 흔들릴 때 통째로 떨도록 땅과 화산을 한 묶음에 */
  const world = new THREE.Group();
  scene.add(world);

  for (const layer of LAYERS) {
    const h = layer.top - layer.bottom;
    const box = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2, h, DEPTH), rock(layer.color));
    box.position.set(0, layer.bottom + h / 2, -DEPTH / 2);
    world.add(box);
  }

  // 화산: 뒤쪽 절반만 (앞은 잘라서 속이 보이게)
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(CRATER_R, CONE_R, CONE_H, 64, 1, true, Math.PI / 2, Math.PI), rock(0x5e4c3e));
  cone.position.y = CONE_H / 2;
  cone.material.side = THREE.DoubleSide;
  cone.userData.body = {
    id: "cone",
    title: "🌋 화산",
    text: "마그마가 여러 번 뿜어져 나와 굳으면서 쌓인 산이에요. 꼭대기에는 움푹한 분화구가 있어요.",
  };
  world.add(cone);
  const coneFace = new THREE.Shape([
    new THREE.Vector2(-CONE_R, 0),
    new THREE.Vector2(CONE_R, 0),
    new THREE.Vector2(CRATER_R, CONE_H),
    new THREE.Vector2(-CRATER_R, CONE_H),
  ]);
  world.add(flat(coneFace, rock(0x6a5646), 0.005));

  // 자른 면 위의 마그마 방과 통로
  const magmaMaterial = new THREE.MeshStandardMaterial({ color: 0x3a0e06, emissive: 0xff4a10, emissiveIntensity: 0.3, roughness: 0.6 });
  const chamberShape = new THREE.Shape();
  chamberShape.absellipse(CHAMBER.x, CHAMBER.y, 2.6, 1.1, 0, Math.PI * 2);
  const chamber = flat(chamberShape, magmaMaterial, 0.02);
  chamber.userData.body = {
    id: "magma",
    title: "🔥 마그마",
    text: "땅속 깊은 곳에서 암석이 1000°C 넘게 뜨거워져 녹은 것이에요. 주변 암석보다 가벼워서 조금씩 위로 올라와요.",
  };
  const pipe = flat(new THREE.Shape([
    new THREE.Vector2(-PIPE_W / 2, PIPE_BOTTOM),
    new THREE.Vector2(PIPE_W / 2, PIPE_BOTTOM),
    new THREE.Vector2(PIPE_W / 2, CONE_H),
    new THREE.Vector2(-PIPE_W / 2, CONE_H),
  ]), new THREE.MeshBasicMaterial({ color: 0x241a16 }), 0.015);
  const rise = flat(new THREE.Shape([
    new THREE.Vector2(-PIPE_W / 2, 0),
    new THREE.Vector2(PIPE_W / 2, 0),
    new THREE.Vector2(PIPE_W / 2, 1),
    new THREE.Vector2(-PIPE_W / 2, 1),
  ]), magmaMaterial, 0.025);
  rise.position.y = PIPE_BOTTOM - 0.3;
  world.add(chamber, pipe, rise);

  // 용암: 자른 면 위 화산 양쪽 비탈을 따라 흘러내린다. 위에서부터 보이게 자르는 면을 내린다
  const lavaClip = new THREE.Plane(new THREE.Vector3(0, 1, 0), -CONE_H);
  const lavaMaterial = new THREE.MeshStandardMaterial({ color: 0x5a1004, emissive: 0xff5a14, emissiveIntensity: 1, clippingPlanes: [lavaClip] });
  const lava = new THREE.Group();
  for (const side of [1, -1]) {
    const v = (x, y) => new THREE.Vector2(side * x, y);
    const strip = [v(CRATER_R - 0.12, CONE_H + 0.06), v(CRATER_R + 0.28, CONE_H + 0.06), v(CONE_R + 0.5, 0.12), v(CONE_R + 2.2, 0.12), v(CONE_R + 2.2, -0.02), v(CONE_R - 0.25, -0.02)];
    if (side < 0) strip.reverse(); // 거울로 뒤집으면 꼭짓점 도는 방향도 뒤집힌다
    lava.add(flat(new THREE.Shape(strip), lavaMaterial, 0.03));
  }
  lava.visible = false;
  world.add(lava);

  /* ---- 화산재와 암석 조각 ---- */
  const ashPositions = new Float32Array(ASH_COUNT * 3);
  const ashColors = new Float32Array(ASH_COUNT * 3);
  const ashVel = new Float32Array(ASH_COUNT * 3);
  const ashLife = new Float32Array(ASH_COUNT).fill(-1);
  const ashGeometry = new THREE.BufferGeometry();
  ashGeometry.setAttribute("position", new THREE.BufferAttribute(ashPositions, 3));
  ashGeometry.setAttribute("color", new THREE.BufferAttribute(ashColors, 3));
  const ash = new THREE.Points(ashGeometry, new THREE.PointsMaterial({ size: 0.42, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false }));
  ash.frustumCulled = false;
  scene.add(ash);
  let nextAsh = 0;
  const grey = new THREE.Color(0x8a8580);
  const ember = new THREE.Color(0xff7a2a);

  /* ---- 지진파: 진원에서 퍼지는 고리 (땅속에서만 보이게) ---- */
  const groundClip = [
    new THREE.Plane(new THREE.Vector3(0, -1, 0), 0), // 땅 위
    new THREE.Plane(new THREE.Vector3(0, 1, 0), 6), // 땅 덩어리 아래
    new THREE.Plane(new THREE.Vector3(-1, 0, 0), HALF_W), // 오른쪽 끝
    new THREE.Plane(new THREE.Vector3(1, 0, 0), HALF_W), // 왼쪽 끝
  ];
  const waves = Array.from({ length: 6 }, () => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.94, 1, 64),
      new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0, depthWrite: false, clippingPlanes: groundClip })
    );
    ring.position.copy(FOCUS);
    ring.visible = false;
    ring.userData.r = 0;
    world.add(ring);
    return ring;
  });
  const focusDot = new THREE.Mesh(new THREE.CircleGeometry(0.22, 24), new THREE.MeshBasicMaterial({ color: 0xffd34d }));
  focusDot.position.copy(FOCUS).setZ(0.04);
  focusDot.visible = false;
  world.add(focusDot);
  let nextWave = 0;
  let waveTimer = 0;

  /* ---- 화면 위 글씨 ---- */
  const labels = {
    magma: createLabel(overlay, "마그마", "warm"),
    focus: createLabel(overlay, "진원", "shadow"),
    epicenter: createLabel(overlay, "진앙", "shadow"),
    lava: createLabel(overlay, "용암", "warm"),
    ash: createLabel(overlay, "화산재", "season"),
  };
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">🌋 땅속 마그마</p>
    <svg class="gauge" viewBox="0 0 200 46" role="img" aria-label="마그마가 차오른 정도">
      <rect width="200" height="46" fill="#0d1436"/>
      <rect x="12" y="20" width="176" height="12" rx="6" fill="#1e2a5c"/>
      <rect class="fill" x="12" y="20" height="12" rx="6" fill="#ff6a2a"/>
      <line x1="${12 + 176 * QUAKE_FROM}" y1="14" x2="${12 + 176 * QUAKE_FROM}" y2="38" stroke="#ffe08a" stroke-width="1.5"/>
      <line x1="${12 + 176 * ERUPT_FROM}" y1="14" x2="${12 + 176 * ERUPT_FROM}" y2="38" stroke="#ff6b8b" stroke-width="1.5"/>
      <text x="${12 + 176 * QUAKE_FROM}" y="11" text-anchor="middle" font-size="9" fill="#ffe08a">흔들림</text>
      <text x="${12 + 176 * ERUPT_FROM}" y="11" text-anchor="middle" font-size="9" fill="#ff9ab0">분화</text>
    </svg>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const gaugeFill = hud.querySelector(".fill");
  const hudValue = hud.querySelector(".hud__value");
  const hudSub = hud.querySelector(".hud__sub");
  const TEXTS = {
    quiet: ["땅속이 조용해요", "마그마가 땅속 깊은 곳에 모여 있어요"],
    rising: ["마그마가 올라오고 있어요", "녹은 암석은 가벼워서 위로 올라와요"],
    quake: ["땅이 흔들려요! 지진이에요", "올라오는 마그마가 땅을 밀어서 흔들려요"],
    erupt: ["화산이 분화했어요!", "용암이 흐르고 화산재가 하늘로 솟아요"],
  };
  let shownStage = "";

  const anchor = new THREE.Vector3();
  let fill = 0.2;
  let clock = 0.2 * 24;
  let time = 0;

  function emitAsh(dt, strength) {
    const count = Math.floor(dt * 160 * strength + Math.random());
    for (let n = 0; n < count; n += 1) {
      const i = nextAsh;
      nextAsh = (nextAsh + 1) % ASH_COUNT;
      const isEmber = Math.random() < 0.18;
      ashPositions.set([(Math.random() - 0.5) * 0.6, CONE_H + 0.1, -0.3 - Math.random() * 0.4], i * 3);
      const spread = isEmber ? 2.2 : 1.2;
      ashVel.set([(Math.random() - 0.5) * spread, 3.2 + Math.random() * 2.6, -(Math.random() * 0.8)], i * 3);
      (isEmber ? ember : grey).toArray(ashColors, i * 3);
      ashLife[i] = isEmber ? 2.2 : 4.5;
    }
  }

  return {
    scene,
    camera,
    controls,
    pickTargets: [chamber, cone],

    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      applyResponsiveFraming(camera, controls, width, height, framing);
    },

    update(dt, state) {
      if (state.paused) {
        fill = state.slider / 100;
      } else {
        clock = (clock + dt * state.speed) % CYCLE;
        fill = Math.min(clock / 24, 1);
        state.slider = Math.round(fill * 100);
      }
      const stage = volcanoStage(fill);
      if (state.paused && stage === "quake") complete("quake");
      if (state.paused && stage === "erupt") complete("erupt");
      const t = state.paused ? dt : dt * state.speed;
      time += t;

      // 마그마: 차오를수록 통로를 따라 올라가고 밝아진다
      const reach = Math.min(fill / ERUPT_FROM, 1);
      rise.scale.y = Math.max(reach * (CONE_H - PIPE_BOTTOM + 0.3), 0.001);
      magmaMaterial.emissiveIntensity = 0.3 + 0.9 * fill;

      // 분화: 용암이 꼭대기부터 흘러내리고 화산재가 솟는다
      const erupt = stage === "erupt" ? (fill - ERUPT_FROM) / (1 - ERUPT_FROM) : 0;
      lava.visible = erupt > 0;
      lavaClip.constant = -(CONE_H + 0.1) * (1 - erupt) + 0.03;
      if (erupt > 0) emitAsh(t, 0.5 + erupt);
      for (let i = 0; i < ASH_COUNT; i += 1) {
        if (ashLife[i] <= 0) {
          ashPositions[i * 3 + 1] = -100; // 안 쓰는 알갱이는 땅속 멀리 치운다
          continue;
        }
        ashLife[i] -= t;
        ashVel[i * 3 + 1] -= (ashColors[i * 3] > 0.9 ? 3.5 : 0.35) * t; // 암석 조각은 금방 떨어지고 재는 오래 떠 있다
        ashVel[i * 3] += 0.25 * t; // 바람에 오른쪽으로 날린다
        for (let k = 0; k < 3; k += 1) ashPositions[i * 3 + k] += ashVel[i * 3 + k] * t;
      }
      ashGeometry.attributes.position.needsUpdate = true;
      ashGeometry.attributes.color.needsUpdate = true;

      // 지진: 땅이 떨고, 진원에서 고리가 퍼진다
      const quaking = stage === "quake" || stage === "erupt";
      const shake = quaking ? (stage === "quake" ? 0.07 : 0.035) : 0;
      world.position.set(Math.sin(time * 53) * shake, Math.sin(time * 41) * shake * 0.5, 0);
      focusDot.visible = quaking;
      waveTimer -= t;
      if (quaking && waveTimer <= 0) {
        waveTimer = 0.55;
        const ring = waves[nextWave];
        nextWave = (nextWave + 1) % waves.length;
        ring.userData.r = 0.2;
        ring.visible = true;
      }
      for (const ring of waves) {
        if (!ring.visible) continue;
        const r = (ring.userData.r += t * 3.2);
        ring.scale.setScalar(r);
        ring.material.opacity = Math.max(0, 0.8 * (1 - r / 9));
        if (r > 9) ring.visible = false;
      }
      controls.update();

      if (stage !== shownStage) {
        shownStage = stage;
        [hudValue.textContent, hudSub.textContent] = TEXTS[stage];
        hud.dataset.time = quaking ? "sunset" : "day";
      }
      gaugeFill.setAttribute("width", (176 * fill).toFixed(1));

      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const show = !isZoomedOut(controls);
      anchor.set(CHAMBER.x - 3.4, CHAMBER.y, 0.05);
      labels.magma.place(anchor, camera, width, height, show);
      anchor.copy(FOCUS).add(world.position).setX(FOCUS.x + 1.1);
      labels.focus.place(anchor, camera, width, height, show && quaking);
      anchor.set(FOCUS.x, 0.55, 0);
      labels.epicenter.place(anchor, camera, width, height, show && quaking);
      anchor.set(-(CONE_R * 0.75 + 1.2), CONE_H * 0.35, 0.05); // 왼쪽 비탈: 오른쪽은 진앙 이름표 자리
      labels.lava.place(anchor, camera, width, height, show && erupt > 0.3);
      anchor.set(1.6, CONE_H + 3.6, -0.6);
      labels.ash.place(anchor, camera, width, height, show && erupt > 0.15);
    },
  };
}
