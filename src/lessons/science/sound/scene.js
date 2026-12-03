import * as THREE from "three";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { FULL_STRING_CM, NOTES, pluckBuffer, stringLength } from "../../../shared/sound.js";

const NUT_X = -3; // 줄이 시작하는 곳 (가장 긴 줄 = 64cm = 6칸)
const BRIDGE_X = 3;
const STRING_Y = 0.98;
const HOLE = new THREE.Vector3(-0.6, 0.72, 0);
const SLOW_DOWN = 65; // 화면 속 떨림은 실제보다 이만큼 느리게 (낮은 도 ≈ 1초에 4번)
const SOUND_SPEED = 2.6; // 화면 속 소리 물결이 퍼지는 빠르기
const RING_COUNT = 18;
const RING_MAX = 8;
const DECAY = 1.3; // 떨림이 잦아드는 시간(초)
const STRENGTH = { soft: { amp: 0.11, gain: 0.16 }, loud: { amp: 0.34, gain: 0.75 } };

const wood = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.7 });

export function createScene({ canvas, overlay, complete, signal }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  const controls = createOrbitControls(camera, canvas, { minDistance: 5, maxDistance: 30 });
  const framing = {
    direction: new THREE.Vector3(0.12, 0.6, 1).normalize(),
    wideTargetX: 0.6,
    narrowTargetX: 0,
    wideDistance: 10.5,
    narrowDistance: 14.5,
    targetY: 1.2,
    narrowTargetY: 2.6,
  };

  scene.add(new THREE.HemisphereLight(0xe6edff, 0x2a1e14, 1.2));
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  key.position.set(-3, 8, 6);
  scene.add(key);

  /* ---- 나무 상자와 줄 ---- */
  const box = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.7, 2.2), wood(0xc8925a));
  box.position.y = 0.35;
  box.userData.body = {
    id: "box",
    title: "📦 울림통",
    text: "줄만 떨면 소리가 작아요. 줄의 떨림이 나무 상자와 그 속 공기까지 함께 떨게 해서 소리가 커져요.",
  };
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.42, 40), new THREE.MeshBasicMaterial({ color: 0x24150a }));
  hole.rotation.x = -Math.PI / 2;
  hole.position.copy(HOLE).setY(0.705);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.3, 1), wood(0x5a3a22));
  bridge.position.set(BRIDGE_X, 0.83, 0);
  const nut = bridge.clone();
  nut.position.x = NUT_X;
  scene.add(box, hole, bridge, nut);

  // 떨리는 줄: 길이 1짜리 원기둥(축 x, 0~1)을 늘려 쓰고, 꼭짓점 높이를 매 프레임 바꾼다
  const stringGeometry = new THREE.CylinderGeometry(0.028, 0.028, 1, 6, 64, true);
  stringGeometry.rotateZ(-Math.PI / 2);
  stringGeometry.translate(0.5, 0, 0);
  const base = stringGeometry.attributes.position.array.slice();
  const stringMaterial = new THREE.MeshStandardMaterial({ color: 0xe8e2d0, metalness: 0.6, roughness: 0.3 });
  const vibrating = new THREE.Mesh(stringGeometry, stringMaterial);
  vibrating.position.y = STRING_Y;
  const resting = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1, 6), stringMaterial);
  resting.rotation.z = Math.PI / 2;
  resting.position.y = STRING_Y;
  const presser = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.5), new THREE.MeshStandardMaterial({ color: 0xff5470, roughness: 0.5 }));
  presser.position.y = STRING_Y + 0.08;
  const stringTouch = new THREE.Mesh(new THREE.BoxGeometry(6, 0.6, 0.6), new THREE.MeshBasicMaterial());
  stringTouch.visible = false;
  stringTouch.position.set(0, STRING_Y, 0);
  stringTouch.userData.body = {
    id: "string",
    title: "🎸 줄",
    text: "빨간 누르개와 오른쪽 받침 사이의 줄만 떨려요. 떨리는 부분이 짧을수록 빨리 떨려서 높은 소리가 나요.",
  };
  scene.add(vibrating, resting, presser, stringTouch);

  /* ---- 공기로 퍼지는 소리 물결 ---- */
  const ringGeometry = new THREE.RingGeometry(0.96, 1, 72);
  const rings = Array.from({ length: RING_COUNT }, () => {
    const ring = new THREE.Mesh(
      ringGeometry,
      new THREE.MeshBasicMaterial({ color: 0x9fe6ff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.position.copy(HOLE).setY(0.75);
    ring.visible = false;
    ring.userData = { radius: 0, strength: 0 };
    scene.add(ring);
    return ring;
  });
  let nextRing = 0;

  /* ---- 화면 위 글씨와 튕기기 버튼 ---- */
  const labels = { string: createLabel(overlay, "떨리는 줄", "warm") };
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">🎸 줄 튕기기</p>
    <div class="hud__actions">
      <button type="button" class="hud__btn" data-pluck="soft">🤏 살살</button>
      <button type="button" class="hud__btn" data-pluck="loud">💪 세게</button>
    </div>
    <p class="hud__value"></p>
    <p class="hud__sub">버튼을 눌러 줄을 튕겨 보세요</p>`;
  overlay.append(hud);
  const hudValue = hud.querySelector(".hud__value");
  const hudSub = hud.querySelector(".hud__sub");

  /* ---- 소리 (처음 누를 때 만든다: 브라우저는 누르기 전에는 소리를 막는다) ---- */
  let audio = null;
  const buffers = new Map();
  signal.addEventListener("abort", () => audio?.close());

  let note = 0;
  let amp = 0; // 지금 떨림 크기
  let since = 0; // 튕긴 뒤 지난 시간
  let ringTimer = 0;
  const tried = new Set();

  function pluck(kind) {
    const { amp: a, gain } = STRENGTH[kind];
    amp = a;
    since = 0;
    ringTimer = 0;
    const { hz } = NOTES[note];
    try {
      audio ??= new (window.AudioContext || window.webkitAudioContext)();
      audio.resume();
      if (!buffers.has(note)) buffers.set(note, pluckBuffer(audio, hz));
      const source = audio.createBufferSource();
      source.buffer = buffers.get(note);
      const volume = audio.createGain();
      volume.gain.value = gain;
      source.connect(volume).connect(audio.destination);
      source.start();
    } catch {
      // 소리를 못 내는 기기에서도 떨림과 물결은 보여 준다
    }

    tried.add(kind);
    if (tried.has("soft") && tried.has("loud")) complete("loud-soft");
    if (note === NOTES.length - 1) complete("high");
    if (note === 0) complete("low");
    hudSub.textContent = kind === "loud" ? "크게 떨려서 큰 소리가 나요" : "작게 떨려서 작은 소리가 나요";
  }
  hud.querySelectorAll("[data-pluck]").forEach((button) =>
    button.addEventListener("click", () => pluck(button.dataset.pluck), { signal })
  );

  function setNote(index) {
    note = index;
    const length = (stringLength(NOTES[note].hz) / FULL_STRING_CM) * (BRIDGE_X - NUT_X);
    const start = BRIDGE_X - length;
    vibrating.position.x = start;
    vibrating.scale.x = length;
    resting.position.x = (NUT_X + start) / 2;
    resting.scale.y = Math.max(start - NUT_X, 0.001);
    presser.position.x = start;
    hudValue.textContent = `${NOTES[note].name} · 1초에 ${Math.round(NOTES[note].hz)}번 떨려요`;
  }
  setNote(0);

  const anchor = new THREE.Vector3();
  const positions = stringGeometry.attributes.position;
  let time = 0;

  return {
    scene,
    camera,
    controls,
    pickTargets: [stringTouch, box],

    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      applyResponsiveFraming(camera, controls, width, height, framing);
    },

    update(dt, state) {
      controls.update();
      const index = Math.round(state.slider);
      if (index !== note) setNote(index);

      if (!state.paused) {
        time += dt;
        since += dt;
        const visualHz = NOTES[note].hz / SLOW_DOWN;
        const current = amp * Math.exp(-since / DECAY);

        // 줄: 가운데가 가장 크게 오르내린다
        const swing = current * Math.cos(time * visualHz * Math.PI * 2);
        for (let i = 0; i < positions.count; i += 1) {
          const u = base[i * 3];
          positions.array[i * 3 + 1] = base[i * 3 + 1] + swing * Math.sin(Math.PI * u);
        }
        positions.needsUpdate = true;

        // 떨릴 때마다 물결 하나: 높은 소리일수록 자주 나와 간격이 좁다
        ringTimer -= dt;
        if (current > 0.012 && ringTimer <= 0) {
          ringTimer += 1 / visualHz;
          const ring = rings[nextRing];
          nextRing = (nextRing + 1) % RING_COUNT;
          ring.userData.radius = 0.4;
          ring.userData.strength = current / STRENGTH.loud.amp; // 세게 튕길수록 진한 물결
          ring.visible = true;
        }
        for (const ring of rings) {
          if (!ring.visible) continue;
          const r = (ring.userData.radius += dt * SOUND_SPEED);
          ring.scale.setScalar(r);
          ring.material.opacity = Math.max(0, ring.userData.strength * 0.85 * (1 - r / RING_MAX));
          if (r >= RING_MAX) ring.visible = false;
        }
      }

      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      anchor.set((presser.position.x + BRIDGE_X) / 2, STRING_Y + 0.6, 0.4);
      labels.string.place(anchor, camera, width, height, !isZoomedOut(controls));
    },
  };
}
