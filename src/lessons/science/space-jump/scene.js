import * as THREE from "three";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { createStars, loadTexture } from "../../../shared/three/space.js";
import { airTime, EARTH_G, jumpHeight, JUMP_SPEED, scaleReading, WORLDS } from "../../../shared/astro.js";

const KID_KG = 30;
const REST = 0.9; // 내려앉은 뒤 다시 뛰기까지 쉬는 시간(초)
const RULER_TOP = 8;

/** 세계마다 하늘과 땅 색 */
const LOOK = {
  pluto: { sky: 0x05060f, ground: 0xe8dccb, stars: true },
  moon: { sky: 0x03040a, ground: 0x9a9a9a, stars: true, earth: true },
  mars: { sky: 0xc9906a, ground: 0xb5532f },
  earth: { sky: 0x7ab8ee, ground: 0x5f9a45 },
  saturn: { sky: 0xe6d6a8, ground: 0xd8c690 },
  jupiter: { sky: 0xd9a66a, ground: 0xc88a5a },
};

const suitMaterial = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });

/** 우주복을 입은 아이 (발이 원점) */
function createAstronaut() {
  const kid = new THREE.Group();
  const white = suitMaterial(0xf4f6fb);
  const add = (geometry, material, x, y, z) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    kid.add(mesh);
    return mesh;
  };
  add(new THREE.CapsuleGeometry(0.26, 0.38, 6, 16), white, 0, 0.62, 0); // 몸
  add(new THREE.SphereGeometry(0.27, 24, 16), white, 0, 1.12, 0); // 헬멧
  add(new THREE.SphereGeometry(0.2, 24, 16, 0, Math.PI), suitMaterial(0xf0b43a, { metalness: 0.6, roughness: 0.2 }), 0, 1.12, 0.1); // 얼굴 가리개
  add(new THREE.BoxGeometry(0.36, 0.42, 0.18), suitMaterial(0xc8cede), 0, 0.68, -0.26); // 등짐
  for (const x of [-0.12, 0.12]) add(new THREE.CapsuleGeometry(0.09, 0.22, 4, 8), white, x, 0.17, 0); // 다리
  for (const x of [-0.33, 0.33]) add(new THREE.CapsuleGeometry(0.08, 0.3, 4, 8), white, x, 0.68, 0); // 팔
  add(new THREE.BoxGeometry(0.16, 0.1, 0.02), suitMaterial(0xff5470), 0.12, 0.8, 0.26); // 가슴 표시
  return kid;
}

export function createScene({ canvas, overlay, complete }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 400);
  const controls = createOrbitControls(camera, canvas, { minDistance: 4, maxDistance: 40 });
  controls.maxPolarAngle = Math.PI / 2 - 0.03;
  const framing = {
    direction: new THREE.Vector3(0.25, 0.22, 1).normalize(), // 조금 내려다봐야 땅과 높이가 구분된다
    wideTargetX: 0.8,
    narrowTargetX: 0.6,
    wideDistance: 13,
    narrowDistance: 21,
    targetY: 4,
    narrowTargetY: 5.2,
  };

  scene.add(new THREE.HemisphereLight(0xffffff, 0x404040, 1.1));
  const sunLight = new THREE.DirectionalLight(0xffffff, 1.6);
  sunLight.position.set(-5, 10, 6);
  scene.add(sunLight);
  const stars = createStars(53, 1200);
  scene.add(stars);

  const groundMaterial = new THREE.MeshStandardMaterial({ roughness: 1 });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 64), groundMaterial);
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  // 달 하늘에 뜬 지구
  const earthInSky = new THREE.Mesh(new THREE.SphereGeometry(2, 48, 32), new THREE.MeshStandardMaterial({ map: loadTexture("earth-day.webp") }));
  earthInSky.position.set(-14, 12, -40);
  scene.add(earthInSky);

  const kid = createAstronaut();
  kid.userData.body = {
    id: "astronaut",
    title: "🧑‍🚀 우주 탐험가",
    text: "어디를 가도 탐험가의 몸을 이루는 양은 그대로예요. 행성이 끌어당기는 힘(중력)이 다르니 무게가 달라지고, 뛸 수 있는 높이도 달라져요.",
  };
  const kidTouch = new THREE.Mesh(new THREE.BoxGeometry(1, 1.5, 1), new THREE.MeshBasicMaterial());
  kidTouch.visible = false;
  kidTouch.position.y = 0.7;
  kidTouch.userData.body = kid.userData.body;
  kid.add(kidTouch);
  scene.add(kid);
  // 발밑 그림자: 높이 뛸수록 작고 흐려져서 공중에 떠 있는 게 보인다
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 32), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  scene.add(shadow);

  // 높이 재는 기둥: 1m 마다 색을 바꾼다
  const ruler = new THREE.Group();
  for (let m = 0; m < RULER_TOP; m += 1) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1, 0.16), suitMaterial(m % 2 ? 0xffffff : 0xff5470));
    band.position.y = m + 0.5;
    ruler.add(band);
  }
  ruler.position.set(1.4, 0, 0);
  scene.add(ruler);
  const marks = [1, 2, 4, 8].map((m) => ({ m, label: createLabel(overlay, `${m}m`, "low") }));
  // 가장 높이 올라간 곳 표시
  const peak = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.04, 8, 40), new THREE.MeshBasicMaterial({ color: 0xffd34d }));
  peak.rotation.x = Math.PI / 2;
  scene.add(peak);

  const labels = { peak: createLabel(overlay, "", "day") };
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">🧑‍🚀 같은 힘으로 점프!</p>
    <svg class="gauge" viewBox="0 0 200 50" role="img" aria-label="지구와 견준 끌어당기는 힘">
      <rect width="200" height="50" fill="#0d1436"/>
      <text x="8" y="16" font-size="10" fill="#bfe8ff">끌어당기는 힘 (지구 = 1)</text>
      <rect x="8" y="24" width="184" height="12" rx="6" fill="#1e2a5c"/>
      <rect class="g-bar" x="8" y="24" height="12" rx="6" fill="#ffd34d"/>
      <line x1="${8 + 184 / 2.6}" y1="20" x2="${8 + 184 / 2.6}" y2="40" stroke="#7cc8ff" stroke-width="1.5"/>
    </svg>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const gBar = hud.querySelector(".g-bar");
  const hudValue = hud.querySelector(".hud__value");
  const hudSub = hud.querySelector(".hud__sub");

  const anchor = new THREE.Vector3();
  let world = null;
  let jumpT = 0; // 이번 점프에서 지난 시간(음수면 쉬는 중)

  function setWorld(index) {
    world = WORLDS[index];
    const look = LOOK[world.id];
    scene.background.setHex(look.sky);
    groundMaterial.color.setHex(look.ground);
    stars.visible = Boolean(look.stars);
    earthInSky.visible = Boolean(look.earth);
    const h = jumpHeight(world.g);
    peak.position.set(0, h + 0.05, 0);
    labels.peak.el.textContent = h >= 1 ? `${h.toFixed(1)}m` : `${Math.round(h * 100)}cm`;
    gBar.setAttribute("width", ((184 * Math.min(world.g / EARTH_G, 2.6)) / 2.6).toFixed(1));
    hudValue.textContent = `${world.name} · ${labels.peak.el.textContent} 높이, ${airTime(world.g).toFixed(1)}초 동안 떠 있어요`;
    hudSub.textContent = `지구에서 ${KID_KG}kg인 친구가 여기 저울에 오르면 ${Math.round(scaleReading(KID_KG, world.g))}kg`;
    hud.dataset.time = world.g > EARTH_G ? "sunset" : "day";
    jumpT = -0.3;
    if (world.id === "moon") complete("moon");
    if (world.id === "jupiter") complete("jupiter");
    if (world.id === "pluto") complete("pluto");
  }

  return {
    scene,
    camera,
    controls,
    pickTargets: [kidTouch],

    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      applyResponsiveFraming(camera, controls, width, height, framing);
    },

    update(dt, state) {
      const index = Math.round(state.slider);
      if (world !== WORLDS[index]) setWorld(index);
      if (!state.paused) {
        jumpT += dt * state.speed;
        const flight = airTime(world.g);
        if (jumpT > flight + REST) jumpT = 0;
      }
      // 실제 중력으로 오르내린다: 높이 = 처음 속도 × 시간 - ½ × 중력 × 시간²
      const t = THREE.MathUtils.clamp(jumpT, 0, airTime(world.g));
      kid.position.y = Math.max(JUMP_SPEED * t - 0.5 * world.g * t * t, 0);
      const landing = jumpT > airTime(world.g) && jumpT < airTime(world.g) + 0.2;
      kid.scale.set(1, landing ? 0.9 : 1, 1); // 내려앉을 때 살짝 움츠린다
      const lift = Math.min(kid.position.y / 6, 0.75);
      shadow.scale.setScalar(1 - lift * 0.6);
      shadow.material.opacity = 0.35 * (1 - lift);
      controls.update();

      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const show = !isZoomedOut(controls, 1.6);
      marks.forEach(({ m, label }) => label.place(anchor.set(1.9, m, 0), camera, width, height, show));
      labels.peak.place(anchor.set(-0.9, peak.position.y, 0), camera, width, height, show);
    },
  };
}
