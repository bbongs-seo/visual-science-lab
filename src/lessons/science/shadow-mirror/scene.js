import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import {
  applyResponsiveFraming,
  createLabel,
  createOrbitControls,
  getRenderer,
  isZoomedOut,
} from "../../../shared/three/stage.js";
import { shadowScale } from "../../../shared/optics.js";

const BEAR_X = 1.5; // 곰 인형이 선 자리
const SCREEN_X = 5.5; // 스크린 면
const LIGHT_Y = 1.8; // 손전등 높이 = 곰 인형 가운데쯤
const MIN_D = 1.6;
const MAX_D = 6.5;
const SWEEP_SPEED = 0.3; // '보통' 속도에서 손전등이 오가는 빠르기
const BIG = 3.4; // 이만큼 크면 '크게 만들기' 성공
const SMALL = 1.75; // 이만큼 작으면 '작게 만들기' 성공

const bodyMaterial = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.85 });

/** 곰 인형: 오른손에 깃발을 들고, 얼굴(+z)이 거울 쪽을 보게 돌려 세운다 */
function createBear() {
  const bear = new THREE.Group();
  const fur = bodyMaterial(0xc98a4b);
  const dark = bodyMaterial(0x2a1a10);
  const ball = (r, x, y, z, material = fur, sy = 1) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 24), material);
    mesh.position.set(x, y, z);
    mesh.scale.y = sy;
    bear.add(mesh);
    return mesh;
  };
  const stick = (from, to, r, material) => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 16), material);
    mesh.position.copy(a).lerp(b, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    bear.add(mesh);
    return mesh;
  };

  ball(0.34, 0, 0.42, 0, fur, 1.15); // 몸
  ball(0.26, 0, 0.98, 0); // 머리
  ball(0.1, -0.19, 1.2, 0); // 귀
  ball(0.1, 0.19, 1.2, 0);
  ball(0.11, 0, 0.93, 0.22, bodyMaterial(0xe8c79a)); // 주둥이
  ball(0.035, 0, 0.97, 0.32, dark); // 코
  ball(0.035, -0.09, 1.05, 0.22, dark); // 눈
  ball(0.035, 0.09, 1.05, 0.22, dark);
  ball(0.12, -0.15, 0.06, 0.05); // 발
  ball(0.12, 0.15, 0.06, 0.05);
  // 앞(+z)을 볼 때 오른쪽은 -x: 오른팔을 번쩍 들고 깃발을 쥔다
  stick([-0.26, 0.62, 0], [-0.46, 1.2, 0], 0.07, fur);
  stick([-0.47, 1.1, 0], [-0.5, 1.85, 0], 0.018, bodyMaterial(0xeeeeee));
  const flag = new THREE.Mesh(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-0.5, 1.85, 0),
      new THREE.Vector3(-0.5, 1.55, 0),
      new THREE.Vector3(-0.5, 1.7, 0.36),
    ]),
    new THREE.MeshStandardMaterial({ color: 0xff3b5c, side: THREE.DoubleSide, roughness: 0.7 })
  );
  flag.geometry.computeVertexNormals();
  bear.add(flag);
  stick([0.26, 0.6, 0], [0.4, 0.25, 0.05], 0.07, fur); // 왼팔은 내린다

  bear.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  return bear;
}

/** 손전등: +x 쪽을 비춘다 */
function createFlashlight() {
  const group = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x5b8cff, emissive: 0x1a2a66, roughness: 0.4, metalness: 0.2 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.7, 24), metal);
  body.rotation.z = Math.PI / 2;
  body.position.x = -0.35;
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.12, 0.22, 24), metal);
  head.rotation.z = -Math.PI / 2;
  head.position.x = 0.08;
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.17, 24), new THREE.MeshBasicMaterial({ color: 0xfff6c8 }));
  lens.rotation.y = Math.PI / 2;
  lens.position.x = 0.195;
  group.add(body, head, lens);
  return group;
}

export function createScene({ canvas, overlay, complete, signal }) {
  const renderer = getRenderer();
  renderer.shadowMap.enabled = true;
  signal.addEventListener("abort", () => (renderer.shadowMap.enabled = false));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x121729);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  const controls = createOrbitControls(camera, canvas, { minDistance: 5, maxDistance: 30 });
  controls.maxPolarAngle = Math.PI / 2 - 0.05; // 바닥 아래로는 내려가지 않게
  const framing = {
    direction: new THREE.Vector3(-0.42, 0.42, 1).normalize(), // 왼쪽 앞에서: 스크린 앞면과 거울이 함께 보인다
    wideTargetX: 1.9,
    narrowTargetX: 0.2,
    wideDistance: 11.5,
    narrowDistance: 21,
    targetY: 2.3,
    narrowTargetY: 3.2,
  };

  /* ---- 어두운 방 ---- */
  scene.add(new THREE.HemisphereLight(0x8ea4ff, 0x20160e, 0.55));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), bodyMaterial(0x3a3352));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(5, 5.2),
    new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.95 })
  );
  screen.rotation.y = -Math.PI / 2; // 손전등 쪽(-x)을 본다
  screen.position.set(SCREEN_X, 2.8, 0);
  screen.receiveShadow = true;
  screen.userData.body = {
    id: "screen",
    title: "🖼️ 스크린",
    text: "빛이 닿는 곳은 밝고, 곰 인형이 빛을 가린 곳에만 그림자가 생겨요. 그림자 모양은 곰 인형과 닮았어요.",
  };
  const screenBack = new THREE.Mesh(new THREE.BoxGeometry(0.12, 5.4, 5.2), bodyMaterial(0x6b5a44));
  screenBack.position.set(SCREEN_X + 0.08, 2.75, 0);
  scene.add(screen, screenBack);

  /* ---- 곰 인형 (받침대 위) ---- */
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.05, 12), bodyMaterial(0x9aa3b5));
  stand.position.set(BEAR_X, 0.525, 0);
  stand.castShadow = true;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 0.08, 32), bodyMaterial(0x9aa3b5));
  base.position.set(BEAR_X, 0.04, 0);
  const bear = createBear();
  bear.scale.setScalar(0.8);
  bear.position.set(BEAR_X, 1.05, 0);
  bear.rotation.y = Math.PI; // 얼굴이 거울(-z)을 본다
  const bearTouch = new THREE.Mesh(new THREE.SphereGeometry(0.75, 12, 8), new THREE.MeshBasicMaterial());
  bearTouch.visible = false;
  bearTouch.position.set(BEAR_X, 1.65, 0);
  bearTouch.userData.body = {
    id: "bear",
    title: "🧸 곰 인형",
    text: "곰 인형은 빛을 통과시키지 않아요. 곧게 나아가던 빛이 곰 인형에 막혀서 그 뒤 스크린에 그림자가 생겨요.",
  };
  scene.add(stand, base, bear, bearTouch);

  /* ---- 거울: 곰 인형 앞쪽에 세워 얼굴과 깃발이 비친다 ---- */
  const mirror = new Reflector(new THREE.PlaneGeometry(4.6, 3.4), {
    textureWidth: 1024,
    textureHeight: 768,
    color: 0xc9d2dc,
  });
  mirror.position.set(0.6, 2, -2.8);
  mirror.userData.body = {
    id: "mirror",
    title: "🪞 거울",
    text: "진짜 곰 인형은 오른손에 깃발을 들었는데, 거울 속 곰은 왼손을 든 것처럼 보여요. 거울은 빛을 반사해서 좌우가 바뀐 모습을 보여 줘요.",
  };
  const frame = new THREE.Mesh(new THREE.BoxGeometry(4.85, 3.65, 0.1), bodyMaterial(0xb08a5a));
  frame.position.set(0.6, 2, -2.86);
  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.3, 0.12), bodyMaterial(0xb08a5a));
  legs.position.set(0.6, 0.15, -2.86);
  scene.add(mirror, frame, legs);
  signal.addEventListener("abort", () => mirror.dispose());

  /* ---- 손전등과 빛 ---- */
  const flashlight = createFlashlight();
  scene.add(flashlight);
  const spot = new THREE.SpotLight(0xfff1cf, 9, 0, 0.62, 0.35, 0);
  spot.castShadow = true;
  spot.shadow.mapSize.set(1024, 1024);
  spot.shadow.camera.near = 0.2;
  spot.shadow.camera.far = 20;
  spot.shadow.bias = -0.0004;
  spot.target.position.set(SCREEN_X, LIGHT_Y, 0);
  scene.add(spot, spot.target);

  // 빛이 곧게 나아가는 모습: 손전등에서 스크린까지 흐린 빛줄기
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(1, 1, 48, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffe9a8,
      transparent: true,
      opacity: 0.07,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  beam.geometry.translate(0, -0.5, 0); // 꼭짓점을 원점(렌즈)에
  beam.geometry.rotateZ(Math.PI / 2); // 축을 +x 로
  scene.add(beam);

  /* ---- 화면 위 글씨 ---- */
  const labels = {
    light: createLabel(overlay, "손전등", "warm"),
    shadow: createLabel(overlay, "그림자", "shadow"),
    mirror: createLabel(overlay, "거울", "season"),
  };
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">🔦 그림자 크기</p>
    <svg class="gauge" viewBox="0 0 200 92" role="img" aria-label="곰 인형과 그림자 크기 비교">
      <rect width="200" height="92" fill="#0d1436"/>
      <rect x="40" y="62" width="26" height="22" rx="4" fill="#c98a4b"/>
      <text x="53" y="58" text-anchor="middle" font-size="10" fill="#e8f0ff">곰 인형</text>
      <rect class="bar__shadow" x="120" width="26" rx="4" fill="#ff6b8b"/>
      <text class="bar__text" x="133" text-anchor="middle" font-size="10" fill="#e8f0ff">그림자</text>
      <line x1="20" y1="84" x2="180" y2="84" stroke="#3a4a86" stroke-width="2"/>
    </svg>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const bar = hud.querySelector(".bar__shadow");
  const barText = hud.querySelector(".bar__text");
  const hudValue = hud.querySelector(".hud__value");
  const hudSub = hud.querySelector(".hud__sub");

  const anchor = new THREE.Vector3();
  let distance = null;
  let sweep = Math.acos(1 - (2 * (3 - MIN_D)) / (MAX_D - MIN_D));
  let ratio = 1;

  function setDistance(d) {
    distance = d;
    const x = BEAR_X - d;
    flashlight.position.set(x - 0.2, LIGHT_Y, 0);
    spot.position.set(x, LIGHT_Y, 0);
    const length = SCREEN_X - x;
    beam.position.set(x, LIGHT_Y, 0);
    const spread = Math.tan(0.5) * length;
    beam.scale.set(length, spread, spread);

    ratio = shadowScale(d, length);
    const h = Math.min(22 * ratio, 76);
    bar.setAttribute("y", (84 - h).toFixed(1));
    bar.setAttribute("height", h.toFixed(1));
    barText.setAttribute("y", Math.max(80 - h, 10).toFixed(1));
    barText.setAttribute("x", h > 66 ? "168" : "133"); // 막대가 꼭대기에 닿으면 글자를 옆으로
    hudValue.textContent = `곰 인형보다 ${ratio.toFixed(1)}배 커요`;
    hudSub.textContent =
      ratio >= BIG
        ? "손전등이 가까워서 그림자가 아주 커요"
        : ratio <= SMALL
          ? "손전등이 멀어서 그림자가 작아졌어요"
          : "손전등을 옮기면 그림자 크기가 바뀌어요";
    hud.dataset.time = ratio >= BIG ? "sunset" : "day";
  }

  return {
    scene,
    camera,
    controls,
    pickTargets: [mirror, bearTouch, screen],

    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      applyResponsiveFraming(camera, controls, width, height, framing);
    },

    update(dt, state) {
      if (state.paused) {
        if (state.slider !== distance) setDistance(state.slider);
        if (ratio >= BIG) complete("big");
        if (ratio <= SMALL) complete("small");
      } else {
        sweep += dt * SWEEP_SPEED * state.speed;
        const d = MIN_D + (MAX_D - MIN_D) * (0.5 - 0.5 * Math.cos(sweep));
        setDistance(d);
        state.slider = Math.round(d * 10) / 10;
      }
      controls.update();

      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const show = !isZoomedOut(controls);
      anchor.set(flashlight.position.x - 0.2, LIGHT_Y + 0.55, 0);
      labels.light.place(anchor, camera, width, height, show);
      anchor.set(SCREEN_X - 0.1, 0.35, 1.2); // 스크린 아래쪽: 위쪽은 정보판에 가린다
      labels.shadow.place(anchor, camera, width, height, show);
      anchor.set(-1.2, 3.95, -2.8);
      labels.mirror.place(anchor, camera, width, height, show);
    },
  };
}
