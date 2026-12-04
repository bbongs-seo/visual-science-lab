import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { createPuffs, createSkyDome, fbm, paintTexture, seededRandom, tileNoise, useStudioLight } from "../../../shared/three/look.js";
import { frontKm, travelTime } from "../../../shared/earth.js";

const SOURCE_X = -6.6; // 진원
const STATION_X = 6.9; // 관측소 (지진계 바늘 자리)
const LANE_FROM = -5.6;
const LANE_TO = 5.8;
const COLS = 58;
const ROWS = 4;
const SLABS = 2; // 앞뒤 두 겹
const BEAD = 0.068;
const LANES = [
  { wave: "P", y: 1.25, color: 0x62c0ff, amp: 0.11 },
  { wave: "S", y: -0.85, color: 0xffa040, amp: 0.2 },
];
const POOL = { from: -0.9, to: 1.7 }; // 가운데를 액체로 바꾸면 물이 차는 곳 (화면 x)
const S_ARRIVES = 4.5; // 바위만 지날 때 S파가 관측소에 닿는 화면 시간(초). 거리가 달라도 같은 빠르기로 보이게 한다
const AFTER = 2.2; // 마지막 파가 닿은 뒤 다시 지진이 나기까지(초)
const PAPER_W = 3.1;
const PAPER_H = 2.2;
const PAPER_SECONDS = 130; // 기록지 가로 눈금(초). 거리가 달라도 같은 눈금이라 멀수록 P·S 깃발 사이가 벌어져 보인다

const kmAt = (x, d) => ((x - SOURCE_X) / (STATION_X - SOURCE_X)) * d;
const xAt = (km, d) => SOURCE_X + (km / d) * (STATION_X - SOURCE_X);

/** 지진파 한 묶음의 흔들림: 지나간 뒤 몇 번 크게 떨다가 잦아든다 (지나가기 전에는 0) */
function wavelet(t) {
  if (t <= 0) return 0;
  return Math.sin(Math.PI * 2 * 1.6 * t) * Math.exp(-2.3 * t) * Math.min(1, t / 0.06);
}

/** 판 뒤의 어두운 암석 무늬 */
function slateTexture() {
  const noise = tileNoise(61, 32);
  const random = seededRandom(67);
  return paintTexture("seismic-slate", {
    size: 256,
    repeat: 1,
    pixel(u, v) {
      const n = fbm(noise, u * 32, v * 32, 5);
      const speck = random() > 0.97 ? 26 : 0;
      return [38 + n * 34 + speck, 40 + n * 32 + speck, 50 + n * 34 + speck];
    },
  });
}

/** 지진계 기록지: 모눈 위에 흔들림 선을 그리고, P파·S파가 닿은 곳에 깃발을 단다 */
function createRecorder() {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 460;
  const ctx = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const W = canvas.width;
  const H = canvas.height;
  const mid = H * 0.55;

  return {
    texture,
    /** samples: [실제 초, 흔들림], window: 기록지 한 장이 담는 초, marks: [{ t, text, color }] */
    draw(samples, window, marks) {
      ctx.fillStyle = "#fbf6e8";
      ctx.fillRect(0, 0, W, H);
      const step = window > 60 ? 20 : window > 30 ? 10 : 5;
      ctx.lineWidth = 1;
      ctx.font = "bold 22px sans-serif";
      ctx.textAlign = "center";
      for (let s = 0; s <= window; s += step) {
        const x = (s / window) * W;
        ctx.strokeStyle = "rgba(90, 120, 160, 0.25)";
        ctx.beginPath();
        ctx.moveTo(x, 40);
        ctx.lineTo(x, H - 40);
        ctx.stroke();
        ctx.fillStyle = "#6a7890";
        ctx.fillText(`${s}초`, Math.min(Math.max(x, 28), W - 30), H - 12);
      }
      ctx.strokeStyle = "rgba(90, 120, 160, 0.35)";
      ctx.beginPath();
      ctx.moveTo(0, mid);
      ctx.lineTo(W, mid);
      ctx.stroke();

      for (const mark of marks) {
        const x = (mark.t / window) * W;
        ctx.strokeStyle = mark.color;
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(x, 52);
        ctx.lineTo(x, H - 44);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = mark.color;
        ctx.beginPath();
        ctx.roundRect(x - 34, 8, 68, 38, 10);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 26px sans-serif";
        ctx.fillText(mark.text, x, 36);
      }

      ctx.strokeStyle = "#1f2a44";
      ctx.lineWidth = 3;
      ctx.lineJoin = "round";
      ctx.beginPath();
      samples.forEach(([t, v], i) => {
        const x = (t / window) * W;
        const y = mid - v * H * 0.34;
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      });
      ctx.stroke();
      texture.needsUpdate = true;
    },
  };
}

export function createScene({ canvas, overlay, complete, signal }) {
  const scene = new THREE.Scene();
  useStudioLight(scene, 0.55);
  scene.add(createSkyDome({ top: 0x0a1030, horizon: 0x1c2a58, bottom: 0x070b1c, exponent: 0.8 }));
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 400);
  const controls = createOrbitControls(camera, canvas, { minDistance: 6, maxDistance: 60 });
  const framing = {
    direction: new THREE.Vector3(0.1, 0.2, 1).normalize(),
    wideTargetX: 1.7,
    narrowTargetX: 1.8,
    wideDistance: 13,
    narrowDistance: 42,
    targetY: 0.3,
    narrowTargetY: 4, // 좁은 화면에서는 위쪽 HUD 아래 빈자리로 내린다
  };

  scene.add(new THREE.HemisphereLight(0xbcd4ff, 0x20182a, 0.6));
  const key = new THREE.DirectionalLight(0xfff2e0, 2.2);
  key.position.set(-4, 9, 8);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 1024);
  Object.assign(key.shadow.camera, { left: -11, right: 11, top: 5, bottom: -5, near: 1, far: 30 });
  key.shadow.bias = -0.0005;
  key.shadow.radius = 3;
  scene.add(key);

  // 받침대와 두 줄의 판
  const slate = slateTexture();
  const plinth = new THREE.Mesh(
    new RoundedBoxGeometry(17.4, 0.45, 2.4, 3, 0.12),
    new THREE.MeshStandardMaterial({ map: slate, color: 0x8a90a8, roughness: 0.7 })
  );
  plinth.position.set(0.7, -2.05, -0.2);
  plinth.receiveShadow = true;
  scene.add(plinth);
  const pickTargets = [];

  const lanes = LANES.map((lane) => {
    const back = new THREE.Mesh(
      new RoundedBoxGeometry(LANE_TO - LANE_FROM + 0.9, ROWS * 0.22 + 0.42, 0.14, 3, 0.06),
      new THREE.MeshStandardMaterial({ map: slate, roughness: 0.75 })
    );
    back.position.set((LANE_FROM + LANE_TO) / 2, lane.y, -0.42);
    back.receiveShadow = true;
    scene.add(back);
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(LANE_TO - LANE_FROM + 0.9, 0.05, 0.05),
      new THREE.MeshStandardMaterial({ color: lane.color, emissive: lane.color, emissiveIntensity: 0.6 })
    );
    rail.position.set((LANE_FROM + LANE_TO) / 2, lane.y - (ROWS * 0.22 + 0.42) / 2 + 0.03, -0.34);
    scene.add(rail);

    const count = COLS * ROWS * SLABS;
    const beads = new THREE.InstancedMesh(
      new THREE.SphereGeometry(BEAD, 14, 10),
      new THREE.MeshPhysicalMaterial({ roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.15 }),
      count
    );
    beads.castShadow = true;
    const rest = [];
    for (let c = 0; c < COLS; c += 1) {
      for (let r = 0; r < ROWS; r += 1) {
        for (let s = 0; s < SLABS; s += 1) {
          rest.push(new THREE.Vector3(LANE_FROM + ((LANE_TO - LANE_FROM) * c) / (COLS - 1), lane.y + (r - (ROWS - 1) / 2) * 0.22, (s - 0.5) * 0.26));
        }
      }
    }
    beads.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(beads);

    const touch = new THREE.Mesh(new THREE.BoxGeometry(LANE_TO - LANE_FROM, ROWS * 0.22 + 0.3, 0.6), new THREE.MeshBasicMaterial());
    touch.visible = false;
    touch.position.set((LANE_FROM + LANE_TO) / 2, lane.y, 0);
    touch.userData.body =
      lane.wave === "P"
        ? { id: "p-wave", title: "🔵 P파", text: "알갱이를 앞뒤로 밀고 당기며 나아가요. 빽빽한 곳과 성긴 곳이 번갈아 생기는 게 보이나요? 가장 빨라서 먼저 도착하고, 고체·액체·기체를 모두 지나가요." }
        : { id: "s-wave", title: "🟠 S파", text: "알갱이를 나아가는 방향과 직각으로(위아래로) 흔들어요. P파보다 느리지만 더 크게 흔들어서 건물에 피해를 많이 줘요. 액체는 지나가지 못해요." };
    scene.add(touch);
    pickTargets.push(touch);
    return { ...lane, beads, rest, base: new THREE.Color(lane.color) };
  });

  // 가운데 물 웅덩이: 가운데를 액체로 바꾸면 두 줄 모두 이 구간에 물이 찬다
  const waterMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x3a9cff,
    roughness: 0.08,
    metalness: 0,
    transparent: true,
    opacity: 0.32,
    clearcoat: 1,
    depthWrite: false,
  });
  const pools = LANES.map((lane) => {
    const pool = new THREE.Mesh(new RoundedBoxGeometry(POOL.to - POOL.from, ROWS * 0.22 + 0.3, 0.62, 3, 0.06), waterMaterial);
    pool.position.set((POOL.from + POOL.to) / 2, lane.y, 0);
    pool.visible = false;
    scene.add(pool);
    return pool;
  });

  // 진원: 지진이 날 때 번쩍이며 퍼지는 빛
  const sourceGroup = new THREE.Group();
  sourceGroup.position.set(SOURCE_X, 0.15, 0);
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 2), new THREE.MeshStandardMaterial({ color: 0xffd070, emissive: 0xff7a20, emissiveIntensity: 1.5, roughness: 0.4 }));
  const shock = new THREE.Mesh(
    new THREE.RingGeometry(0.3, 0.38, 48),
    new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  sourceGroup.add(core, shock);
  core.userData.body = { id: "focus", title: "💥 진원", text: "땅속에서 지진이 처음 시작된 곳이에요. 여기서 P파와 S파가 함께 출발해 사방으로 퍼져요." };
  pickTargets.push(core);
  scene.add(sourceGroup);
  const dust = createPuffs(120, { color: 0xffc070, size: 0.09, blending: THREE.AdditiveBlending });
  scene.add(dust.points);

  // 관측소의 지진계: 받침 위에 선 기록지와 펜
  const recorder = createRecorder();
  const station = new THREE.Group();
  station.position.set(STATION_X + 1.75, -0.55, 0);
  const frame = new THREE.Mesh(
    new RoundedBoxGeometry(PAPER_W + 0.3, PAPER_H + 0.3, 0.16, 3, 0.06),
    new THREE.MeshStandardMaterial({ color: 0x2b3350, metalness: 0.6, roughness: 0.35 })
  );
  frame.position.z = -0.1;
  frame.castShadow = true;
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(PAPER_W, PAPER_H), new THREE.MeshBasicMaterial({ map: recorder.texture }));
  paper.position.z = 0.0;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.5, 16), new THREE.MeshStandardMaterial({ color: 0xaab3c4, metalness: 0.9, roughness: 0.3 }));
  post.position.set(0, -PAPER_H / 2 - 0.25, -0.1);
  const pen = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.22, 16), new THREE.MeshStandardMaterial({ color: 0xff5470, roughness: 0.4 }));
  pen.rotation.z = Math.PI / 2;
  station.add(frame, paper, post, pen);
  scene.add(station);
  paper.userData.body = {
    id: "seismograph",
    title: "📈 지진계",
    text: "땅의 흔들림을 기록하는 기계예요. 작게 흔들리기 시작하면 P파, 잠시 뒤 크게 흔들리면 S파가 도착한 거예요. 두 파가 닿은 시간 차이로 진원까지 거리를 알 수 있어요.",
  };
  pickTargets.push(paper);

  const labels = {
    p: createLabel(overlay, "P파", "high"),
    s: createLabel(overlay, "S파", "warm"),
    focus: createLabel(overlay, "진원", "warm"),
    station: createLabel(overlay, "지진계", "day"),
    water: createLabel(overlay, "물 (액체)", "pin"),
    pLane: createLabel(overlay, "P파 · 앞뒤로 밀고 당겨요", "low"),
    sLane: createLabel(overlay, "S파 · 위아래로 흔들어요", "low"),
  };

  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">🌏 지진 관측소</p>
    <div class="hud__actions">
      <button type="button" class="hud__btn" data-act="quake">💥 지진</button>
      <button type="button" class="hud__btn" data-act="pool">💧 가운데를 물로</button>
    </div>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const hudValue = hud.querySelector(".hud__value");
  const hudSub = hud.querySelector(".hud__sub");
  const poolButton = hud.querySelector('[data-act="pool"]');

  const matrix = new THREE.Matrix4();
  const place = new THREE.Vector3();
  const tint = new THREE.Color();
  const white = new THREE.Color(0xffffff);
  const waterTint = new THREE.Color(0x6fc8ff);
  const anchor = new THREE.Vector3();
  const size = { width: 0, height: 0 };

  let distance = 0;
  let liquid = false;
  let tau = 0; // 지진이 난 뒤 흐른 화면 시간(초)
  let samples = [];
  let jiggle = 0;

  const liquidKm = () => (liquid ? { from: kmAt(POOL.from, distance), to: kmAt(POOL.to, distance) } : null);
  /** 화면 1초가 실제로 몇 초인지: 거리가 달라도 S파가 늘 같은 시간에 닿아 보이게 한다 */
  const realPerAnim = () => travelTime("S", distance) / S_ARRIVES;

  function quake() {
    tau = 0;
    samples = [];
    shock.scale.setScalar(1);
    dust.burst(sourceGroup.position, 40, () => {
      const a = Math.random() * Math.PI * 2;
      const s = 1.2 + Math.random() * 1.6;
      return [Math.cos(a) * s, Math.sin(a) * s, (Math.random() - 0.5) * 0.8];
    }, 0.9);
    const p = travelTime("P", distance, liquidKm());
    const s = travelTime("S", distance, liquidKm());
    hudValue.textContent = Number.isFinite(s) ? `P파 ${p.toFixed(1)}초 · S파 ${s.toFixed(1)}초 뒤 도착` : `P파 ${p.toFixed(1)}초 뒤 도착 · S파는 오지 않아요`;
    hudSub.textContent = Number.isFinite(s)
      ? `도착 차이 ${(s - p).toFixed(1)}초 · 멀수록 차이가 커져요`
      : "S파는 물(액체)을 지나가지 못해요. P파는 물속에서 느려져요";
    hud.dataset.time = Number.isFinite(s) ? "day" : "sunset";
  }

  hud.querySelector('[data-act="quake"]').addEventListener("click", quake, { signal });
  poolButton.addEventListener(
    "click",
    () => {
      liquid = !liquid;
      pools.forEach((pool) => (pool.visible = liquid));
      poolButton.textContent = liquid ? "🪨 가운데를 바위로" : "💧 가운데를 물로";
      quake();
    },
    { signal }
  );

  return {
    scene,
    camera,
    controls,
    pickTargets,

    resize(width, height) {
      size.width = width;
      size.height = height;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      applyResponsiveFraming(camera, controls, width, height, framing);
    },

    update(dt, state) {
      if (Math.round(state.slider) !== distance) {
        distance = Math.round(state.slider);
        quake();
      }
      const step = state.paused ? 0 : dt * state.speed;
      tau += step;
      jiggle += step;
      const wet = liquidKm();
      const perAnim = realPerAnim();
      const arriveP = travelTime("P", distance, wet) / perAnim;
      const arriveS = travelTime("S", distance, wet) / perAnim;
      const lastArrival = Number.isFinite(arriveS) ? arriveS : arriveP;
      if (tau > lastArrival + AFTER) quake();

      // 알갱이: 파가 지나간 뒤에만 흔들린다. P파는 나아가는 방향(x)으로, S파는 직각(y)으로
      for (const lane of lanes) {
        lane.rest.forEach((rest, i) => {
          const inPool = liquid && rest.x > POOL.from && rest.x < POOL.to;
          const arrive = travelTime(lane.wave, kmAt(rest.x, distance), wet) / perAnim;
          const w = Number.isFinite(arrive) ? wavelet(tau - arrive) : 0;
          place.copy(rest);
          if (lane.wave === "P") place.x += lane.amp * w;
          else place.y += lane.amp * w;
          if (inPool) {
            // 물 알갱이는 제멋대로 꼼지락거린다: 옆으로 흔들어도 서로 붙잡아 주지 않는다
            place.x += Math.sin(jiggle * 7 + i * 1.7) * 0.025;
            place.y += Math.cos(jiggle * 6 + i * 2.3) * 0.025;
          }
          lane.beads.setMatrixAt(i, matrix.makeTranslation(place));
          tint.copy(inPool ? waterTint : lane.base).lerp(white, Math.min(Math.abs(w) * 1.6, 0.75));
          lane.beads.setColorAt(i, tint);
        });
        lane.beads.instanceMatrix.needsUpdate = true;
        lane.beads.instanceColor.needsUpdate = true;
      }

      // 진원의 빛과 충격파 고리
      const flash = Math.max(0, 1 - tau / 0.6);
      core.material.emissiveIntensity = 1.2 + flash * 3 + Math.sin(jiggle * 4) * 0.15;
      shock.scale.setScalar(1 + tau * 6);
      shock.material.opacity = flash * 0.8;
      dust.step(step, 0, 2.5);

      // 지진계: 관측소의 흔들림(P파는 작게, S파는 크게)을 실제 시간에 맞춰 기록한다
      const realT = tau * perAnim;
      const motion = 0.35 * wavelet(tau - arriveP) + (Number.isFinite(arriveS) ? wavelet(tau - arriveS) : 0);
      if (step > 0 && realT <= PAPER_SECONDS) samples.push([realT, motion]);
      const marks = [];
      if (tau >= arriveP) marks.push({ t: arriveP * perAnim, text: "P", color: "#2f8fe8" });
      if (tau >= arriveS) marks.push({ t: arriveS * perAnim, text: "S", color: "#f08a20" });
      recorder.draw(samples, PAPER_SECONDS, marks);
      const penX = Math.min(realT / PAPER_SECONDS, 1);
      pen.position.set(-PAPER_W / 2 + penX * PAPER_W + 0.11, -PAPER_H * 0.05 + motion * PAPER_H * 0.34, 0.06);

      if (distance === 400 && tau >= arriveP) complete("far");
      const sFront = frontKm("S", realT, wet);
      if (liquid && sFront >= wet.from - 0.001) complete("liquid");
      controls.update();

      const show = !isZoomedOut(controls, 1.6);
      const { width, height } = size;
      const pFront = xAt(frontKm("P", realT, wet), distance);
      const sFrontX = xAt(sFront, distance);
      labels.p.place(anchor.set(Math.min(pFront, LANE_TO), LANES[0].y + 0.75, 0), camera, width, height, show && tau > 0.05 && pFront < STATION_X);
      const sStuck = liquid && sFront >= wet.from - 0.001;
      labels.s.el.textContent = sStuck ? "S파 멈춤!" : "S파";
      labels.s.place(anchor.set(Math.min(sFrontX, LANE_TO), LANES[1].y + 0.75, 0), camera, width, height, show && tau > 0.05 && (sStuck || sFrontX < STATION_X));
      labels.focus.place(anchor.set(SOURCE_X, -0.45, 0), camera, width, height, show);
      labels.station.place(anchor.set(station.position.x, station.position.y + PAPER_H / 2 + 0.45, 0), camera, width, height, show);
      labels.water.place(anchor.set((POOL.from + POOL.to) / 2, LANES[0].y - 0.9, 0.4), camera, width, height, show && liquid);
      labels.pLane.place(anchor.set(LANE_FROM + 1.6, LANES[0].y - 0.86, 0), camera, width, height, show && width > 560); // 좁은 화면에서는 줄 설명이 서로 겹친다
      labels.sLane.place(anchor.set(LANE_FROM + 1.6, LANES[1].y - 0.86, 0), camera, width, height, show && width > 560); // 좁은 화면에서는 줄 설명이 서로 겹친다
    },
  };
}
