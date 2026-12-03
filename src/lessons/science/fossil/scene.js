import * as THREE from "three";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { DEPOSIT_END, SHELL_LANDS, STRATA, strataAt } from "../../../shared/earth.js";

const HALF_W = 8;
const DEPTH = 5; // 앞면 z=0 이 자른 면
const BASE = -4.2; // 첫 층이 쌓이는 바다 밑바닥
const LAYER_H = 0.7;
const SEA_TOP = 1.2;
const RISE = 3.6; // 솟아오르는 높이
const SHELL_X = 4.6;
const SHELL_Y = BASE + (SHELL_LANDS + 1) * LAYER_H; // 조개가 내려앉는 층 윗면
const ERODE = [0, 0, 0.24, 0.4, 0.55, 0.7]; // 깎일 때 층마다 오른쪽이 줄어드는 비율 (위층일수록 많이)
const CYCLE = 45; // 스스로 흐를 때 한 번 도는 시간(초): 40초 흐르고 5초 멈춰 보여 준다
const GRAIN_COUNT = 160;

/** 받침이 있으면 "이", 없으면 "가" (자갈이, 모래가) */
const iGa = (word) => ((word.charCodeAt(word.length - 1) - 0xac00) % 28 ? "이" : "가");

const rock = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.95 });

/** 조개: 납작한 반구에 골을 낸 모양 */
function createShell() {
  const geometry = new THREE.SphereGeometry(0.5, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const ridge = 1 + 0.06 * Math.cos(Math.atan2(z, x) * 14); // 부채꼴 골
    pos.setXYZ(i, x * ridge, pos.getY(i) * 0.45, z * ridge * 0.85);
  }
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0xf2dcc0, roughness: 0.6 }));
}

export function createScene({ canvas, overlay, complete }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 300);
  const controls = createOrbitControls(camera, canvas, { minDistance: 7, maxDistance: 45 });
  const framing = {
    direction: new THREE.Vector3(0.28, 0.4, 1).normalize(),
    wideTargetX: 0.6,
    narrowTargetX: 0.8,
    wideDistance: 15,
    narrowDistance: 30,
    targetY: -0.4,
    narrowTargetY: 1.8,
  };

  scene.add(new THREE.HemisphereLight(0xdce9ff, 0x2a1e14, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 1.4);
  key.position.set(-5, 10, 8);
  scene.add(key);

  /* 솟아오를 때 함께 움직이는 땅 */
  const land = new THREE.Group();
  scene.add(land);
  const bedrock = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2, 1.2, DEPTH), rock(0x4a4038));
  bedrock.position.set(0, BASE - 0.6, -DEPTH / 2);
  land.add(bedrock);

  const layers = STRATA.map((s, i) => {
    const geometry = new THREE.BoxGeometry(HALF_W * 2, LAYER_H, DEPTH);
    geometry.translate(HALF_W, LAYER_H / 2, -DEPTH / 2); // 왼쪽 아래 모서리를 기준으로 늘리고 줄인다
    const mesh = new THREE.Mesh(geometry, rock(s.color));
    mesh.position.set(-HALF_W, BASE + i * LAYER_H, 0);
    mesh.userData.body = {
      id: `layer-${s.id}`,
      title: `🪨 ${s.name} 층 → ${s.rock}`,
      text: `${s.name}${iGa(s.name)} 쌓이고 오랜 시간 눌려 굳으면 ${s.rock}이 돼요. 아래에서 ${i + 1}번째로 쌓인 층이에요.`,
    };
    land.add(mesh);
    return mesh;
  });

  const shell = createShell();
  shell.userData.body = {
    id: "fossil",
    title: "🐚 조개 화석",
    text: "옛날 바다에 살던 조개가 진흙에 묻혀 수백만 년 동안 돌처럼 굳었어요. 조개 화석이 나온 곳은 옛날에 바다였다는 걸 알려 줘요.",
  };
  const shellTouch = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 8), new THREE.MeshBasicMaterial());
  shellTouch.visible = false;
  shellTouch.userData.body = shell.userData.body;
  shell.add(shellTouch);
  land.add(shell);
  const alive = new THREE.Color(0xf2dcc0);
  const stone = new THREE.Color(0x8e7f6c);

  /* 바닷물과 가라앉는 알갱이 */
  const sea = new THREE.Mesh(
    new THREE.BoxGeometry(HALF_W * 2, SEA_TOP - BASE, DEPTH),
    new THREE.MeshStandardMaterial({ color: 0x2f7fd8, transparent: true, opacity: 0.3, depthWrite: false, roughness: 0.2 })
  );
  sea.position.set(0, (SEA_TOP + BASE) / 2, -DEPTH / 2);
  sea.renderOrder = 4;
  scene.add(sea);

  const grainPos = new Float32Array(GRAIN_COUNT * 3);
  const grainGeometry = new THREE.BufferGeometry();
  grainGeometry.setAttribute("position", new THREE.BufferAttribute(grainPos, 3));
  const grainMaterial = new THREE.PointsMaterial({ size: 0.16, color: 0xd8b878 });
  const grains = new THREE.Points(grainGeometry, grainMaterial);
  for (let i = 0; i < GRAIN_COUNT; i += 1) grainPos.set([(Math.random() * 2 - 1) * HALF_W * 0.95, SEA_TOP - Math.random() * 5, -Math.random() * DEPTH * 0.9 - 0.1], i * 3);
  scene.add(grains);

  /* ---- 화면 위 글씨 ---- */
  const layerLabels = STRATA.map((s) => createLabel(overlay, s.rock, "low"));
  const labels = {
    shell: createLabel(overlay, "조개", "season"),
    sea: createLabel(overlay, "바다", "air"),
  };
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">⏳ 땅의 시간</p>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const hudValue = hud.querySelector(".hud__value");
  const hudSub = hud.querySelector(".hud__sub");
  let shownKey = "";

  const anchor = new THREE.Vector3();
  let time = 0;
  let clock = 0;

  function describe(t, s) {
    if (s.erosion >= 1) return ["화석 발견!", "깎인 비탈에 조개 화석이 드러났어요"];
    if (s.erosion > 0) return ["비바람에 땅이 깎여요", "깎인 곳에 지층의 줄무늬가 드러나요"];
    if (s.uplift > 0) return ["땅이 솟아오르고 바닷물이 빠져요", "바다 밑 지층이 땅 위로 올라와요"];
    const layer = Math.min(Math.floor((t / DEPOSIT_END) * STRATA.length), STRATA.length - 1);
    const sub = s.shellBuried ? "묻힌 조개는 오랜 시간 뒤 화석이 돼요" : "아래층일수록 먼저 쌓인 오래된 층이에요";
    return [`바다 밑에 ${STRATA[layer].name}${iGa(STRATA[layer].name)} 쌓여요`, sub];
  }

  return {
    scene,
    camera,
    controls,
    pickTargets: [shellTouch, ...layers],

    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      applyResponsiveFraming(camera, controls, width, height, framing);
    },

    update(dt, state) {
      if (state.paused) time = state.slider / 100;
      else {
        clock = (clock + dt * state.speed) % CYCLE;
        time = Math.min(clock / 40, 1);
        state.slider = Math.round(time * 100);
      }
      const s = strataAt(time);
      if (state.paused && s.shellBuried) complete("bury");
      if (state.paused && s.uplift >= 1) complete("uplift");

      // 층이 쌓이고, 다 쌓인 뒤에는 오른쪽부터 깎인다
      layers.forEach((mesh, i) => {
        mesh.visible = s.filled[i] > 0.001;
        mesh.scale.y = Math.max(s.filled[i], 0.001);
        mesh.scale.x = 1 - ERODE[i] * s.erosion;
      });
      land.position.y = RISE * s.uplift;

      // 조개: 둘째 층이 다 쌓이면 바닥까지 가라앉아 내려앉고, 묻힌 뒤 돌빛으로 바뀐다
      const per = DEPOSIT_END / STRATA.length;
      const sink = THREE.MathUtils.clamp((time - per * (SHELL_LANDS + 0.6)) / (per * 0.4), 0, 1);
      shell.position.set(SHELL_X, THREE.MathUtils.lerp(SEA_TOP - 0.6 - RISE * s.uplift, SHELL_Y + 0.02, sink), 0.02);
      shell.visible = time >= per * (SHELL_LANDS + 0.6);
      const harden = THREE.MathUtils.clamp((time - per * (SHELL_LANDS + 2)) / (DEPOSIT_END - per * (SHELL_LANDS + 2)), 0, 1);
      shell.material.color.copy(alive).lerp(stone, harden);

      // 바닷물은 솟아오를 때 빠지고, 알갱이는 쌓이는 동안만 가라앉는다
      sea.material.opacity = 0.3 * (1 - s.uplift);
      sea.visible = s.uplift < 1;
      const depositing = time < DEPOSIT_END;
      grains.visible = depositing && !state.paused;
      if (grains.visible) {
        const layer = Math.min(Math.floor((time / DEPOSIT_END) * STRATA.length), STRATA.length - 1);
        grainMaterial.color.setHex(STRATA[layer].color).multiplyScalar(1.3);
        const floor = BASE + (layer + s.filled[layer]) * LAYER_H;
        for (let i = 0; i < GRAIN_COUNT; i += 1) {
          grainPos[i * 3 + 1] -= dt * state.speed * (1 + (i % 5) * 0.3);
          if (grainPos[i * 3 + 1] < floor) grainPos[i * 3 + 1] = SEA_TOP - Math.random() * 0.6;
        }
        grainGeometry.attributes.position.needsUpdate = true;
      }
      controls.update();

      const [value, sub] = describe(time, s);
      if (value + sub !== shownKey) {
        shownKey = value + sub;
        hudValue.textContent = value;
        hudSub.textContent = sub;
        hud.dataset.time = s.erosion >= 1 ? "sunset" : "day";
        labels.shell.el.textContent = harden >= 1 ? "조개 화석" : "조개";
      }

      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const show = !isZoomedOut(controls);
      layerLabels.forEach((label, i) => {
        // 층이 얇아 이름표가 겹치므로 좌우로 엇갈려 놓는다 (깎인 뒤에도 층 위에 남는 자리)
        anchor.set(i % 2 ? -5.2 : -1.8, BASE + (i + 0.5 * s.filled[i]) * LAYER_H + land.position.y, 0.05);
        label.place(anchor, camera, width, height, show && s.filled[i] > 0.6);
      });
      anchor.copy(shell.position).add(land.position);
      anchor.y += 0.75;
      labels.shell.place(anchor, camera, width, height, show && shell.visible);
      anchor.set(0, SEA_TOP - 0.5, 0.05);
      labels.sea.place(anchor, camera, width, height, show && s.uplift < 0.5);
    },
  };
}
