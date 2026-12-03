import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { createPuffs, createSkyDome, fbm, paintTexture, seededRandom, tileNoise, useStudioLight } from "../../../shared/three/look.js";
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

const FLAME_Y = 0.58; // 버너 관 끝: 불꽃이 여기서 위로 자란다

/* ---------------- 질감 ---------------- */

/** 짙은 회색 돌 실험대: 구름 같은 얼룩에 잔 알갱이가 박혀 있다 */
const slateTexture = () => {
  const noise = tileNoise(51, 16);
  const random = seededRandom(53);
  return paintTexture("heat-slate", {
    size: 256,
    repeat: 4,
    pixel(u, v) {
      const cloud = fbm(noise, u * 16, v * 16, 5);
      const grain = random();
      const k = 40 + cloud * 30 + (grain > 0.985 ? 40 : grain * 8);
      return [k * 0.95, k * 0.97, k * 1.06];
    },
  });
};

/** 막대 둘레를 따라 도는 무늬(길이 방향으로는 같다): 칸마다 이어 붙여도 이음매가 없다.
   wood 면 나뭇결, 아니면 금속을 길게 문지른 결 */
const rodTexture = (wood) => {
  const noise = tileNoise(wood ? 61 : 63, 32);
  return paintTexture(wood ? "heat-rod-wood" : "heat-rod-metal", {
    size: 128,
    pixel(u) {
      const n = fbm(noise, u * 32, 0, 4);
      const k = wood ? 150 + 105 * (0.5 + 0.5 * Math.sin((u * 6 + n * 1.5) * Math.PI * 2)) ** 2 * 0.6 + n * 60 : 215 + n * 40;
      return [k, k, k];
    },
  });
};

const FLAME_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vView;
  varying float vHeight;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-mv.xyz);
    vHeight = uv.y;
    gl_Position = projectionMatrix * mv;
  }
`;

const FLAME_FRAGMENT = /* glsl */ `
  uniform vec3 color;
  uniform float strength;
  varying vec3 vNormal;
  varying vec3 vView;
  varying float vHeight;
  void main() {
    // 가운데(정면)는 진하고 둘레는 흐려서 테두리 없이 빛나는 불꽃이 된다. 끝으로 갈수록 옅어진다
    float facing = pow(abs(dot(normalize(vNormal), normalize(vView))), 1.6);
    float fade = smoothstep(1.0, 0.35, vHeight) * smoothstep(0.0, 0.08, vHeight);
    gl_FragColor = vec4(color * facing * fade * strength, 1.0);
    #include <colorspace_fragment>
  }
`;

/** 물방울을 거꾸로 세운 모양의 불꽃(바닥이 원점, 높이 1) */
function flameGeometry(radius, height) {
  const profile = [];
  for (let i = 0; i <= 16; i += 1) {
    const t = i / 16;
    profile.push(new THREE.Vector2(radius * Math.sin(Math.PI * Math.min(t * 1.8, 0.5)) * (1 - t) ** 0.8 + 0.001, t * height));
  }
  return new THREE.LatheGeometry(profile, 32);
}

/** 삼발이 위 쇠그물: 가는 철사 격자 */
const gauzeTexture = () =>
  paintTexture("heat-gauze", {
    size: 256,
    paint(ctx, size) {
      ctx.strokeStyle = "#5c626c";
      ctx.lineWidth = 1.2;
      for (let i = 4; i < size; i += 9) {
        ctx.beginPath();
        ctx.moveTo(i, 2);
        ctx.lineTo(i, size - 2);
        ctx.moveTo(2, i);
        ctx.lineTo(size - 2, i);
        ctx.stroke();
      }
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, size - 6, size - 6);
    },
  });

/* ---------------- 장면 ---------------- */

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

  useStudioLight(scene, 0.45);
  scene.add(createSkyDome({ top: 0x070c24, horizon: 0x26315e, bottom: 0x121a3a, exponent: 0.8 }));
  scene.fog = new THREE.Fog(0x0e1430, 16, 40); // 먼 실험대는 어둠 속으로 스며들어 가장자리가 보이지 않는다
  scene.add(new THREE.HemisphereLight(0xe6edff, 0x2a2018, 0.45));
  // 위에서 내리비추는 조명: 실험 도구 둘레만 밝고 바깥은 어둑하다
  const key = new THREE.SpotLight(0xfff4e6, 3.4, 0, 0.72, 0.7, 0);
  key.position.set(-6, 16, 9);
  key.target.position.set(-0.5, 0, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { near: 10, far: 34 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 4;
  const rim = new THREE.DirectionalLight(0xa8c4ff, 1.1); // 뒤에서 비추는 빛: 금속과 유리 모서리에 윤곽선이 생긴다
  rim.position.set(3, 6, -9);
  scene.add(key, key.target, rim);

  const table = new THREE.Mesh(
    new RoundedBoxGeometry(44, 0.5, 32, 3, 0.12),
    new THREE.MeshStandardMaterial({ map: slateTexture(), roughness: 0.42, metalness: 0.05 })
  );
  table.position.set(-0.5, -0.25, -8);
  table.receiveShadow = true;
  scene.add(table);

  /* ---- 버너 두 개(분젠 버너): 불꽃 세기는 막대로 ---- */
  const chrome = new THREE.MeshStandardMaterial({ color: 0xe8ecf2, metalness: 1, roughness: 0.2 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd9ad5c, metalness: 1, roughness: 0.28 });
  const enamel = new THREE.MeshPhysicalMaterial({ color: 0x23293a, roughness: 0.35, clearcoat: 1 });
  // 겉불꽃(주황)과 속불꽃(파랑)을 더하기로 그려 겹칠수록 밝게 빛난다
  const flameMaterial = (color, strength) =>
    new THREE.ShaderMaterial({
      uniforms: { color: { value: new THREE.Color(color) }, strength: { value: strength } },
      vertexShader: FLAME_VERTEX,
      fragmentShader: FLAME_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
  const outerFlame = flameMaterial(0xff6a1a, 1.4);
  const innerFlame = flameMaterial(0x3a8cff, 1.6);
  const outerGeometry = flameGeometry(0.34, 1);
  const innerGeometry = flameGeometry(0.15, 0.4);
  const burner = (x) => {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.8, 0.14, 48), enamel);
    base.position.set(x, 0.07, 0);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 0.44, 32), brass);
    barrel.position.set(x, 0.36, 0);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 32), chrome);
    collar.position.set(x, 0.24, 0);
    const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 16), brass);
    valve.rotation.z = Math.PI / 2;
    valve.position.set(x + 0.4, 0.2, 0);
    for (const part of [base, barrel, collar, valve]) part.castShadow = part.receiveShadow = true;
    const flame = new THREE.Group();
    flame.add(new THREE.Mesh(outerGeometry, outerFlame), new THREE.Mesh(innerGeometry, innerFlame));
    flame.position.set(x, FLAME_Y, 0);
    // 불빛이 막대와 냄비 바닥, 실험대를 주황빛으로 물들인다
    const light = new THREE.PointLight(0xff8a3a, 0, 7, 1.6);
    light.position.set(x, FLAME_Y + 0.6, 0.3);
    scene.add(base, barrel, collar, valve, flame, light);
    flame.userData.light = light;
    return flame;
  };
  const flames = [burner(ROD_START + 0.4), burner(POT.x)]; // 막대는 불 쪽 끝이 불꽃 바로 위에 온다
  const embers = createPuffs(80, { color: 0xffa040, size: 0.05, blending: THREE.AdditiveBlending });
  scene.add(embers.points);

  /* ---- 구리 막대와 나무 막대 (칸마다 색이 바뀐다) ---- */
  const makeRod = (y, z, size, id, title, text, material) => {
    const geometry = new THREE.CylinderGeometry(size / 2, size / 2, ROD_LEN / CELLS + 0.002, 24);
    geometry.rotateZ(Math.PI / 2);
    const mesh = new THREE.InstancedMesh(geometry, material, CELLS);
    const m = new THREE.Matrix4();
    for (let i = 0; i < CELLS; i += 1) {
      mesh.setMatrixAt(i, m.makeTranslation(ROD_START + (i + 0.5) * (ROD_LEN / CELLS), y, z));
      mesh.setColorAt(i, COLD);
    }
    mesh.castShadow = true;
    mesh.userData.body = { id, title, text };
    scene.add(mesh);
    return { mesh, temps: Array(CELLS).fill(ROOM) };
  };
  // 색은 온도를 그대로 보여 주고, 질감으로 금속과 나무를 구별한다(금속은 반짝, 나무는 결이 보인다)
  const copper = makeRod(1.9, -0.45, 0.28, "copper", "🔶 구리 막대", "구리 같은 금속은 열이 아주 잘 전해져요. 불에 닿은 쪽부터 차례로 뜨거워져서 금방 반대쪽 끝까지 뜨거워져요.",
    new THREE.MeshStandardMaterial({ map: rodTexture(false), metalness: 0.55, roughness: 0.28 }));
  const wood = makeRod(1.9, 0.45, 0.32, "wood", "🪵 나무 막대", "나무는 열이 잘 전해지지 않아요. 불 쪽 끝은 뜨거워도 반대쪽 끝은 차가워서, 냄비 손잡이나 주걱으로 써요.",
    new THREE.MeshStandardMaterial({ map: rodTexture(true), roughness: 0.75 }));

  // 받침대: 무거운 받침판에 세운 금속 기둥, 막대 끝을 아래에서 받치는 가로대
  const STAND_X = ROD_START + ROD_LEN - 0.12;
  const standBase = new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.1, 1.5, 2, 0.03), enamel);
  standBase.position.set(STAND_X, 0.05, -1.05);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.72, 20), chrome);
  pole.position.set(STAND_X, 0.86, -1.05);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.85, 20), chrome);
  arm.rotation.x = Math.PI / 2;
  arm.position.set(STAND_X, 1.7, -0.2);
  const knot = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.18, 0.18, 2, 0.04), brass);
  knot.position.set(STAND_X, 1.7, -1.05);
  for (const part of [standBase, pole, arm, knot]) part.castShadow = part.receiveShadow = true;
  scene.add(standBase, pole, arm, knot);

  /* ---- 유리 비커와 물 알갱이 ---- */
  // 벽 두께가 있는 비커 한 덩어리(바닥·옆벽·둥근 입구). 비치는 유리(transmission)는 이 하나만 쓴다
  const wall = 0.06;
  const glass = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0, 0),
        new THREE.Vector2(POT_R + wall, 0),
        new THREE.Vector2(POT_R + wall, POT_H - 0.02),
        new THREE.Vector2(POT_R + wall * 0.5, POT_H + 0.03),
        new THREE.Vector2(POT_R, POT_H - 0.02),
        new THREE.Vector2(POT_R, 0.08),
        new THREE.Vector2(0, 0.08),
      ],
      72
    ),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transmission: 1,
      thickness: 0.1,
      ior: 1.5,
      roughness: 0.03,
      attenuationColor: new THREE.Color(0xd8f4ff),
      attenuationDistance: 3,
      // 안팎 벽이 따로 있어 앞면만 그려도 된다(양면으로 그리면 반사가 두 번 겹쳐 뿌옇게 보인다)
      depthWrite: false, // 안쪽 물(반투명)이 유리 뒤에 가려지지 않게
    })
  );
  glass.position.set(POT.x, POT_BASE, 0);
  glass.userData.body = {
    id: "pot",
    title: "🫕 유리 냄비 속 물",
    text: "아래에서 데워진 물은 가벼워져 위로 올라가고, 위쪽의 차가운 물은 아래로 내려와요. 이렇게 물이 돌면서 전체가 데워지는 것을 대류라고 해요.",
  };
  const waterBody = new THREE.Mesh(
    new THREE.CylinderGeometry(POT_R - 0.01, POT_R - 0.01, POT_H - 0.3, 64),
    new THREE.MeshStandardMaterial({ color: 0x3f8fff, transparent: true, opacity: 0.16, roughness: 0.1, depthWrite: false })
  );
  waterBody.position.set(POT.x, POT_BASE + (POT_H - 0.3) / 2, 0);
  scene.add(glass, waterBody);

  // 삼발이: 금속 다리 셋과 고리, 그 위에 쇠그물
  for (let k = 0; k < 3; k += 1) {
    const a = (k / 3) * Math.PI * 2 + 0.5;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, POT_BASE, 12), chrome);
    leg.position.set(POT.x + Math.cos(a) * (POT_R - 0.2), POT_BASE / 2, Math.sin(a) * (POT_R - 0.2));
    leg.castShadow = true;
    scene.add(leg);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(POT_R - 0.2, 0.05, 12, 64), chrome);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(POT.x, POT_BASE - 0.08, 0);
  const gauze = new THREE.Mesh(
    new THREE.PlaneGeometry(POT_R * 2 + 0.3, POT_R * 2 + 0.3),
    new THREE.MeshStandardMaterial({ map: gauzeTexture(), alphaTest: 0.3, metalness: 0.3, roughness: 0.6, side: THREE.DoubleSide })
  );
  gauze.rotation.x = -Math.PI / 2;
  gauze.position.set(POT.x, POT_BASE - 0.02, 0);
  ring.castShadow = gauze.castShadow = true;
  scene.add(ring, gauze);

  // 반들반들한 물 알갱이: 겉칠(clearcoat)에 방의 빛이 맺혀 구슬처럼 보인다
  const water = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.09, 14, 10),
    new THREE.MeshPhysicalMaterial({ roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 }),
    WATER_COUNT
  );
  scene.add(water);
  const drops = Array.from({ length: WATER_COUNT }, () => ({
    r: Math.sqrt(Math.random()) * (POT_R - 0.15),
    angle: Math.random() * Math.PI * 2,
    y: Math.random() * (POT_H - 0.5),
    temp: ROOM,
  }));
  const waterH = POT_H - 0.5;
  // 따뜻해진 물에서 오르는 김: 더하기로 흐리게 그려 뒤가 비쳐 보인다
  const steam = createPuffs(70, { color: 0x4a5566, size: 0.55, blending: THREE.AdditiveBlending });
  scene.add(steam.points);
  const puffAt = new THREE.Vector3();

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
      flames.forEach((flame, k) => {
        flame.visible = fire > 0.01;
        flame.scale.set(0.6 + fire * 0.6, 0.3 + fire * 1.1 + Math.sin(time * 18 + k) * 0.05 * fire, 0.6 + fire * 0.6);
        flame.rotation.z = Math.sin(time * 7 + k * 2) * 0.04 * fire; // 살랑살랑 흔들린다
        flame.userData.light.intensity = fire * (5 + Math.sin(time * 23 + k) * 0.6);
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

      // 불티는 불꽃 끝에서 튀어 오르고, 김은 물이 따뜻할수록 많이 오른다
      if (fire > 0.05 && Math.random() < fire * t * 12) {
        const flame = flames[Math.random() < 0.5 ? 0 : 1];
        puffAt.set(flame.position.x, FLAME_Y + flame.scale.y * 0.8, 0);
        embers.burst(puffAt, 1, () => [(Math.random() - 0.5) * 0.4, 0.8 + Math.random() * 0.8, (Math.random() - 0.5) * 0.4], 0.8);
      }
      embers.step(t, -0.4, 1.2);
      if (Math.random() < THREE.MathUtils.clamp((waterTemp - 35) / 40, 0, 1) * t * 6) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * (POT_R - 0.4);
        puffAt.set(POT.x + Math.cos(a) * r, POT_BASE + POT_H - 0.25, Math.sin(a) * r);
        steam.burst(puffAt, 1, () => [(Math.random() - 0.5) * 0.15, 0.35 + Math.random() * 0.25, (Math.random() - 0.5) * 0.15], 2.6, 1.4);
      }
      steam.step(t, -0.05, 0.6);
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
