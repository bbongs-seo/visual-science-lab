import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { createSkyDome, fbm, paintTexture, tileNoise, useStudioLight } from "../../../shared/three/look.js";
import { FULL_STRING_CM, NOTES, pluckBuffer, stringLength } from "../../../shared/sound.js";

const NUT_X = -3; // 줄이 시작하는 곳 (가장 긴 줄 = 64cm = 6칸)
const BRIDGE_X = 3;
const STRING_Y = 0.98;
const TOP_Y = 0.7; // 울림통 윗면
const HOLE = new THREE.Vector3(-0.6, 0.72, 0);
const SLOW_DOWN = 65; // 화면 속 떨림은 실제보다 이만큼 느리게 (낮은 도 ≈ 1초에 4번)
const SOUND_SPEED = 2.6; // 화면 속 소리 물결이 퍼지는 빠르기
const RING_COUNT = 18;
const RING_MAX = 8;
const DECAY = 1.3; // 떨림이 잦아드는 시간(초)
const STRENGTH = { soft: { amp: 0.11, gain: 0.16 }, loud: { amp: 0.34, gain: 0.75 } };
const PEG_X = -3.32; // 줄을 감는 줄감개 기둥

/* ---------------- 질감 ---------------- */

/** 나뭇결: 결이 가로(u)로 길게 흐르고, 느리게 굽이치는 나이테 줄과 가는 결 무늬를 겹쳐 진짜 나무처럼 보인다.
   bend 는 나이테가 굽이치는 정도, sharp 가 클수록 진한 줄이 가늘다. planks 를 주면 판자를 이어 붙인 책상처럼 이음매가 생긴다 */
function woodTexture(key, light, dark, { lines, seed, bend = 1, sharp = 0.55, planks = 1, size = 256, repeat = 1 }) {
  const low = tileNoise(seed, 4);
  const fine = tileNoise(seed + 5, 8);
  const mid = tileNoise(seed + 9, 16);
  const { smoothstep, clamp } = THREE.MathUtils;
  return paintTexture(key, {
    size,
    repeat,
    pixel(u, v) {
      const plank = Math.floor(v * planks);
      const across = v * planks - plank; // 판자 안에서의 자리 0~1
      const shift = plank * 1.37; // 판자마다 무늬가 어긋나게
      const s = v * lines + shift * 3 + (fbm(low, u * 4 + shift, v * 4, 3) - 0.5) * bend * lines * 0.25;
      const band = smoothstep(0.5 + 0.5 * Math.sin(s * Math.PI * 2), sharp, 1);
      const streak = fbm(fine, u * 8 + shift, v * 128, 3);
      const blot = fbm(mid, u * 16, v * 16, 3);
      const tone = planks > 1 ? (((plank * 0.618) % 1) - 0.5) * 0.25 : 0;
      const t = clamp(band * 0.55 + (streak - 0.5) * 0.7 + (blot - 0.5) * 0.35 + 0.2 + tone, 0, 1);
      const seam = planks > 1 ? 1 - 0.55 * (1 - smoothstep(across, 0, 0.02)) - 0.4 * smoothstep(across, 0.985, 1) : 1;
      return [0, 1, 2].map((i) => (light[i] + (dark[i] - light[i]) * t) * seam);
    },
  });
}

/** 가운데가 진하고 가장자리로 갈수록 사라지는 둥근 그림자(바닥에 붙어 있는 느낌) */
const blobTexture = () =>
  paintTexture("sound-blob", {
    size: 128,
    color: false,
    paint(ctx, size) {
      const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, "rgba(0,0,0,0.75)");
      g.addColorStop(0.55, "rgba(0,0,0,0.35)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    },
  });

/** 퍼져 나가는 소리 물결: 가는 고리 둘레가 부드럽게 빛난다 */
const ringTexture = () =>
  paintTexture("sound-ring", {
    size: 256,
    paint(ctx, size) {
      const c = size / 2;
      const g = ctx.createRadialGradient(c, c, 0, c, c, c);
      g.addColorStop(0.84, "rgba(159,230,255,0)");
      g.addColorStop(0.95, "rgba(200,244,255,0.9)");
      g.addColorStop(0.975, "rgba(255,255,255,1)");
      g.addColorStop(1, "rgba(159,230,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    },
  });

/** 울림 구멍: 가운데로 갈수록 깊어 보이게 어두워진다 */
const holeTexture = () =>
  paintTexture("sound-hole", {
    size: 128,
    paint(ctx, size) {
      const c = size / 2;
      const g = ctx.createRadialGradient(c * 0.9, c * 1.1, 0, c, c, c);
      g.addColorStop(0, "#050302");
      g.addColorStop(0.7, "#120904");
      g.addColorStop(1, "#3a2414");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    },
  });

/* ---------------- 장면 ---------------- */

export function createScene({ canvas, overlay, complete, signal }) {
  const scene = new THREE.Scene();
  useStudioLight(scene, 0.45);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 400);
  const controls = createOrbitControls(camera, canvas, { minDistance: 5, maxDistance: 30 });
  controls.maxPolarAngle = Math.PI / 2 - 0.05; // 책상 아래로 들어가지 않게
  const framing = {
    direction: new THREE.Vector3(0.12, 0.6, 1).normalize(),
    wideTargetX: 0.6,
    narrowTargetX: 0,
    wideDistance: 10.5,
    narrowDistance: 14.5,
    targetY: 1.2,
    narrowTargetY: 2.6,
  };

  // 은은한 남색 스튜디오 벽: 책상 뒤가 살짝 밝아 물건이 떠 보인다
  scene.add(createSkyDome({ top: 0x070c24, horizon: 0x2a3462, bottom: 0x141b3c, exponent: 0.8 }));
  scene.fog = new THREE.Fog(0x0e1430, 10, 28); // 먼 책상은 어둠 속으로 스며들어 가장자리가 보이지 않는다
  scene.add(new THREE.HemisphereLight(0xe6edff, 0x3a2818, 0.4));
  // 위에서 내리비추는 조명: 악기 둘레만 동그랗게 밝고 바깥 책상은 어둑해 진열장처럼 보인다
  const key = new THREE.SpotLight(0xfff1de, 3.2, 0, 0.42, 0.85, 0);
  key.position.set(-5, 12, 4); // 왼쪽 위에서 비춰 그림자가 오른쪽 뒤로 보이게 진다
  key.target.position.set(0.4, 0, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { near: 6, far: 24 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 4;
  scene.add(key.target);
  const rim = new THREE.DirectionalLight(0xa8c4ff, 1.1); // 뒤에서 비추는 빛: 줄과 모서리에 가는 윤곽선이 생긴다
  rim.position.set(2, 4, -7);
  scene.add(key, rim);

  /* ---- 호두나무 책상 ---- */
  const desk = new THREE.Mesh(
    new RoundedBoxGeometry(36, 0.5, 20, 3, 0.12),
    new THREE.MeshStandardMaterial({
      map: woodTexture("sound-desk", [104, 64, 40], [44, 26, 15], { lines: 12, seed: 31, bend: 0.35, sharp: 0.65, planks: 4, repeat: 5 }),
      roughness: 0.55,
    })
  );
  desk.position.set(0.4, -0.25, -2);
  desk.receiveShadow = true;
  const blob = new THREE.Mesh(
    new THREE.PlaneGeometry(8.6, 3.6),
    new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false })
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.003;
  scene.add(desk, blob);

  /* ---- 나무 울림통: 가문비나무 앞판에 광택 칠, 옆판은 짙은 마호가니 ---- */
  const spruce = new THREE.MeshPhysicalMaterial({
    map: woodTexture("sound-spruce", [240, 204, 146], [188, 128, 66], { lines: 18, seed: 7, bend: 0.5, sharp: 0.7, size: 512 }),
    roughness: 0.42,
    clearcoat: 1,
    clearcoatRoughness: 0.12,
  });
  const mahogany = new THREE.MeshPhysicalMaterial({
    map: woodTexture("sound-mahogany", [156, 74, 38], [70, 26, 12], { lines: 10, seed: 13 }),
    roughness: 0.45,
    clearcoat: 1,
    clearcoatRoughness: 0.18,
  });
  // 상자 면 순서: 오른쪽, 왼쪽, 위, 아래, 앞, 뒤
  const box = new THREE.Mesh(new RoundedBoxGeometry(7.2, 0.7, 2.2, 4, 0.1), [mahogany, mahogany, spruce, mahogany, mahogany, mahogany]);
  box.position.y = 0.35;
  box.castShadow = box.receiveShadow = true;
  box.userData.body = {
    id: "box",
    title: "📦 울림통",
    text: "줄만 떨면 소리가 작아요. 줄의 떨림이 나무 상자와 그 속 공기까지 함께 떨게 해서 소리가 커져요.",
  };
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.42, 48), new THREE.MeshBasicMaterial({ map: holeTexture() }));
  hole.rotation.x = -Math.PI / 2;
  hole.position.copy(HOLE).setY(TOP_Y + 0.005);
  scene.add(box, hole);

  // 구멍 둘레 꽃무늬 띠(로제트)와 줄 길이 표시 점: 빛에 따라 무지갯빛이 도는 자개
  const pearl = new THREE.MeshPhysicalMaterial({ color: 0xf4f1ea, roughness: 0.25, iridescence: 1, iridescenceIOR: 1.6, clearcoat: 1 });
  const inlayDark = new THREE.MeshStandardMaterial({ color: 0x2a160a, roughness: 0.5 });
  for (const [inner, outer, material] of [[0.43, 0.46, inlayDark], [0.48, 0.55, pearl], [0.57, 0.595, inlayDark]]) {
    const band = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 64), material);
    band.rotation.x = -Math.PI / 2;
    band.position.copy(HOLE).setY(TOP_Y + 0.006);
    scene.add(band);
  }
  const dotGeometry = new THREE.CircleGeometry(0.055, 24);
  for (const { hz } of NOTES) {
    const dot = new THREE.Mesh(dotGeometry, pearl);
    dot.rotation.x = -Math.PI / 2;
    dot.position.set(BRIDGE_X - (stringLength(hz) / FULL_STRING_CM) * (BRIDGE_X - NUT_X), TOP_Y + 0.006, -0.8);
    scene.add(dot);
  }

  // 줄받침: 짙은 로즈우드 받침 위에 뼈처럼 흰 새들. 줄은 새들 꼭대기에 얹힌다
  const rosewood = new THREE.MeshStandardMaterial({ color: 0x3a2012, roughness: 0.4 });
  const bone = new THREE.MeshStandardMaterial({ color: 0xf3ead6, roughness: 0.35 });
  const support = (x, wide) => {
    const base = new THREE.Mesh(new RoundedBoxGeometry(wide, 0.2, 1.15, 2, 0.05), rosewood);
    base.position.set(x, TOP_Y + 0.09, 0);
    const saddle = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.12, 0.95, 2, 0.025), bone);
    saddle.position.set(x, STRING_Y - 0.05, 0);
    base.castShadow = saddle.castShadow = true;
    scene.add(base, saddle);
  };
  support(BRIDGE_X + 0.12, 0.46);
  support(NUT_X, 0.16);

  // 금속 부품: 줄감개(기둥·톱니 상자·손잡이)와 받침 쪽 줄 고정 핀
  const chrome = new THREE.MeshStandardMaterial({ color: 0xe8ecf2, metalness: 1, roughness: 0.18 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.36, 20), chrome);
  post.position.set(PEG_X, TOP_Y + 0.18, 0);
  const gear = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.12, 0.34, 2, 0.03), chrome);
  gear.position.set(PEG_X, TOP_Y + 0.06, 0.24);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.4, 12), chrome);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.set(PEG_X, TOP_Y + 0.07, 0.55);
  const button = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.08, 6, 16), pearl);
  button.rotation.x = Math.PI / 2;
  button.scale.set(1, 1, 0.55);
  button.position.set(PEG_X, TOP_Y + 0.08, 0.8);
  const pin = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), pearl);
  pin.position.set(BRIDGE_X + 0.26, TOP_Y + 0.2, 0);
  for (const part of [post, gear, shaft, button, pin]) part.castShadow = true;
  scene.add(post, gear, shaft, button, pin);

  // 떨리는 줄: 길이 1짜리 원기둥(축 x, 0~1)을 늘려 쓰고, 꼭짓점 높이를 매 프레임 바꾼다
  const stringGeometry = new THREE.CylinderGeometry(0.028, 0.028, 1, 10, 64, true);
  stringGeometry.rotateZ(-Math.PI / 2);
  stringGeometry.translate(0.5, 0, 0);
  const base = stringGeometry.attributes.position.array.slice();
  // 청동을 감은 기타 줄: 금속이라 방의 빛을 반사해 반짝인다
  const stringMaterial = new THREE.MeshStandardMaterial({ color: 0xe6c48a, metalness: 1, roughness: 0.22 });
  const vibrating = new THREE.Mesh(stringGeometry, stringMaterial);
  vibrating.position.y = STRING_Y;
  vibrating.castShadow = true;
  vibrating.frustumCulled = false; // 꼭짓점을 직접 움직여 처음 경계 상자를 벗어날 수 있다
  const resting = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1, 10), stringMaterial);
  resting.rotation.z = Math.PI / 2;
  resting.position.y = STRING_Y;
  resting.castShadow = true;
  // 줄감개 기둥에서 위 받침까지 비스듬히 내려오는 줄 끝, 아래 받침에서 고정 핀까지의 줄 끝
  const tail = (from, to) => {
    const piece = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, from.distanceTo(to), 10), stringMaterial);
    piece.position.lerpVectors(from, to, 0.5);
    piece.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
    scene.add(piece);
  };
  tail(new THREE.Vector3(PEG_X, TOP_Y + 0.3, 0), new THREE.Vector3(NUT_X, STRING_Y, 0));
  tail(new THREE.Vector3(BRIDGE_X, STRING_Y, 0), new THREE.Vector3(BRIDGE_X + 0.26, TOP_Y + 0.2, 0));
  const presser = new THREE.Mesh(
    new RoundedBoxGeometry(0.2, 0.24, 0.56, 3, 0.06),
    new THREE.MeshPhysicalMaterial({ color: 0xff5470, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.1 })
  );
  presser.position.y = STRING_Y + 0.08;
  presser.castShadow = true;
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
  const ringGeometry = new THREE.PlaneGeometry(2, 2);
  ringGeometry.rotateX(-Math.PI / 2);
  const rings = Array.from({ length: RING_COUNT }, () => {
    const ring = new THREE.Mesh(
      ringGeometry,
      new THREE.MeshBasicMaterial({ map: ringTexture(), transparent: true, opacity: 0, depthWrite: false })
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
