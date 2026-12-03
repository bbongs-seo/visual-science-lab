import * as THREE from "three";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { createStars, createSun } from "../../../shared/three/space.js";
import { centerKind, horizonRadius, pullStrength, SHEET_EDGE, sheetDepth, surfaceRadius } from "../../../shared/cosmos.js";

const GRID = 64; // 고무판 격자 칸 수
const MARBLES = 14;
const MARBLE_R = 0.16;
const MARBLE_COLORS = [0xff5470, 0xffd34d, 0x4cf0c0, 0x6fb6ff, 0xbf8cff, 0xff9a52];

export function createScene({ canvas, overlay, complete }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 300);
  const controls = createOrbitControls(camera, canvas, { minDistance: 5, maxDistance: 40 });
  const framing = {
    direction: new THREE.Vector3(0, 0.75, 1).normalize(),
    wideTargetX: 0,
    narrowTargetX: 0,
    wideDistance: 15,
    narrowDistance: 25,
    targetY: -2,
    narrowTargetY: -0.6,
  };

  scene.add(createStars(13, 1600));
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x101830, 1));
  const key = new THREE.DirectionalLight(0xffffff, 1.2);
  key.position.set(4, 10, 6);
  scene.add(key);

  /* ---- 고무판: 둥근 격자 (꼭짓점 높이를 질량에 따라 바꾼다) ---- */
  const sheetGeometry = new THREE.PlaneGeometry(SHEET_EDGE * 2, SHEET_EDGE * 2, GRID, GRID);
  sheetGeometry.rotateX(-Math.PI / 2);
  const base = sheetGeometry.attributes.position.array.slice();
  const sheet = new THREE.LineSegments(
    new THREE.WireframeGeometry(sheetGeometry),
    new THREE.LineBasicMaterial({ color: 0x5ad6ff, transparent: true, opacity: 0.45 })
  );
  const sheetTouch = new THREE.Mesh(sheetGeometry, new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }));
  sheetTouch.userData.body = {
    id: "sheet",
    title: "🕸️ 공간 고무판",
    text: "무거운 천체 둘레의 공간이 움푹 꺼진 모습을 고무판으로 나타냈어요. 꺼진 곳으로 갈수록 구슬이 빨라지며 안쪽으로 굴러가요.",
  };
  scene.add(sheet, sheetTouch);

  /* ---- 가운데 천체: 별 · 중성자별 · 블랙홀 ---- */
  const star = createSun(1);
  const neutron = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.MeshBasicMaterial({ color: 0xe8f4ff }));
  const neutronGlow = new THREE.Mesh(new THREE.SphereGeometry(1.8, 24, 16), new THREE.MeshBasicMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false }));
  neutron.add(neutronGlow);
  const hole = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  hole.userData.body = {
    id: "horizon",
    title: "⚫ 사건의 지평선",
    text: "블랙홀 둘레의 이 경계 안으로 들어가면 빛조차 다시 나오지 못해요. 그래서 블랙홀은 까맣게 보여요.",
  };
  const disk = new THREE.Mesh(
    new THREE.RingGeometry(1.25, 2.1, 96),
    new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.5, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  disk.rotation.x = -Math.PI / 2;
  hole.add(disk);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.05, 12, 96), new THREE.MeshBasicMaterial({ color: 0xffe0a0 }));
  hole.add(ring); // 블랙홀 둘레를 휘돌아 나오는 빛 고리
  scene.add(star.group, neutron, hole);
  const holeTouch = new THREE.Mesh(new THREE.SphereGeometry(1.4, 16, 12), new THREE.MeshBasicMaterial({ visible: false }));
  holeTouch.userData.body = hole.userData.body;
  hole.add(holeTouch);

  /* ---- 구슬 ---- */
  const marbles = Array.from({ length: MARBLES }, (_, i) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(MARBLE_R, 20, 14), new THREE.MeshStandardMaterial({ color: MARBLE_COLORS[i % MARBLE_COLORS.length], roughness: 0.3, metalness: 0.2 }));
    scene.add(mesh);
    return { mesh, x: 0, z: 0, vx: 0, vz: 0, fade: 1, falling: false };
  });

  const labels = { center: createLabel(overlay, "", "day"), horizon: createLabel(overlay, "사건의 지평선", "shadow") };
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">🌀 가운데 천체</p>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const hudValue = hud.querySelector(".hud__value");
  const hudSub = hud.querySelector(".hud__sub");
  const TEXTS = {
    star: ["태양 같은 별", "고무판이 살짝 꺼져서 구슬들이 빙글빙글 돌아요"],
    neutron: ["중성자별", "작게 뭉쳐서 가운데가 깊어졌어요. 큰 도시만 한데 태양보다 무거워요"],
    blackhole: ["블랙홀!", "가까이 간 구슬은 빛처럼 빠져나오지 못하고 빨려 들어가요"],
  };
  let swallowed = 0;

  const anchor = new THREE.Vector3();
  let mass = -1;
  let kind = "";
  let time = 0;

  /** 구슬을 가장자리 근처에서 거의 둥글게 돌도록 출발시킨다 */
  function launch(m, i) {
    const r = 3.4 + ((i * 37) % 50) / 10;
    const a = i * 2.4 + Math.random();
    m.x = Math.cos(a) * r;
    m.z = Math.sin(a) * r;
    const speed = Math.sqrt(pullStrength(0.15) / r) * (0.85 + Math.random() * 0.25);
    m.vx = -Math.sin(a) * speed;
    m.vz = Math.cos(a) * speed;
    m.fade = 0;
    m.falling = false;
  }
  marbles.forEach(launch);

  function shapeSheet(m) {
    const pos = sheetGeometry.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const x = base[i * 3];
      const z = base[i * 3 + 2];
      const r = Math.hypot(x, z);
      pos.setY(i, r > SHEET_EDGE ? 0 : sheetDepth(r, m));
    }
    pos.needsUpdate = true;
    sheet.geometry.dispose();
    sheet.geometry = new THREE.WireframeGeometry(sheetGeometry);
  }

  return {
    scene,
    camera,
    controls,
    pickTargets: [holeTouch, sheetTouch],

    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      applyResponsiveFraming(camera, controls, width, height, framing);
    },

    update(dt, state) {
      if (Math.abs(state.slider - mass) > 0.004) {
        mass = state.slider;
        shapeSheet(mass);
        const now = centerKind(mass).key;
        if (now !== kind) {
          kind = now;
          [hudValue.textContent, hudSub.textContent] = TEXTS[kind];
          hud.dataset.time = kind === "blackhole" ? "sunset" : "day";
          labels.center.el.textContent = centerKind(mass).name;
          if (kind === "blackhole") complete("blackhole");
        }
        const surface = surfaceRadius(mass);
        const y = sheetDepth(0, mass);
        star.group.visible = kind === "star";
        star.group.scale.setScalar(surface);
        star.group.position.y = y + surface * 0.6;
        neutron.visible = kind === "neutron";
        neutron.scale.setScalar(surface);
        neutron.position.y = y + surface;
        hole.visible = kind === "blackhole";
        hole.scale.setScalar(horizonRadius(mass) || 1);
        hole.position.y = y + 0.2;
      }

      if (!state.paused) {
        const t = Math.min(dt * state.speed, 0.05);
        time += t;
        const pull = pullStrength(mass);
        const surface = surfaceRadius(mass);
        for (let i = 0; i < MARBLES; i += 1) {
          const m = marbles[i];
          // 두 번에 나눠 움직여 빠른 구슬도 가운데를 건너뛰지 않게
          for (let k = 0; k < 2; k += 1) {
            const h = t / 2;
            const r = Math.max(Math.hypot(m.x, m.z), 0.05);
            const a = pull / (r * r + 0.15);
            m.vx -= (a * m.x) / r * h;
            m.vz -= (a * m.z) / r * h;
            m.vx *= 1 - 0.015 * h; // 고무판과 비비며 아주 조금씩 느려진다
            m.vz *= 1 - 0.015 * h;
            m.x += m.vx * h;
            m.z += m.vz * h;
          }
          const r = Math.hypot(m.x, m.z);
          m.fade = Math.min(m.fade + t * 2, 1);
          if (r < surface + MARBLE_R) {
            if (kind === "blackhole" && !m.falling) {
              swallowed += 1;
              complete("swallow");
            }
            launch(m, i + Math.floor(time * 7)); // 별·중성자별에 부딪힌 구슬도 새로 굴린다
          } else if (r > SHEET_EDGE - 0.3) launch(m, i + Math.floor(time * 5));
          m.mesh.position.set(m.x, sheetDepth(r, mass) + MARBLE_R, m.z);
          m.mesh.scale.setScalar(Math.max(m.fade, 0.01));
        }
        disk.rotation.z += t * 1.2;
      }
      controls.update();

      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const show = !isZoomedOut(controls, 1.5);
      anchor.set(0, sheetDepth(0, mass) + surfaceRadius(mass) * 2 + 1.2, 0);
      labels.center.place(anchor, camera, width, height, show);
      anchor.set(horizonRadius(mass) + 1.6, sheetDepth(1, mass), 1.5);
      labels.horizon.place(anchor, camera, width, height, show && kind === "blackhole");
      if (swallowed && kind === "blackhole") hudSub.textContent = `구슬 ${swallowed}개가 빨려 들어갔어요. 빛처럼 다시는 나오지 못해요`;
    },
  };
}
