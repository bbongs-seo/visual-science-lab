import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { createStars } from "../../../shared/three/space.js";
import { createPuffs, createSkyDome, fbm, paintTexture, seededRandom, tileNoise, useStudioLight } from "../../../shared/three/look.js";
import { canLift, KARMAN_KM, rocketStep } from "../../../shared/cosmos.js";

const TIME_SCALE = 8; // 화면 1초 = 실제 8초
const M_PER_UNIT = 300; // 높이 300m = 화면 1칸
const STAGE_AT = [0.62, 0.28]; // 연료가 이만큼 남으면 1단, 2단을 떼어 낸다
const SUN_DIR = new THREE.Vector3(-6, 10, 8).normalize(); // 왼쪽 앞 높이서 비춰 로켓 앞면이 밝다
// 하늘 [위, 지평선, 땅 쪽]: 땅에서는 파랗고, 우주에서는 까맣고 지평선에만 얇은 파란 띠가 남는다
const DAY = [new THREE.Color(0x2f6fd2), new THREE.Color(0xc2ddf6), new THREE.Color(0xb0cce2)];
const SPACE = [new THREE.Color(0x000004), new THREE.Color(0x3a6cc8), new THREE.Color(0x24508a)];

const paint = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, ...extra });

/* ---------------- 질감 ---------------- */

/** 로켓 겉판: 이음매 선과 단 번호. 원통 둘레가 높이보다 길어 글자가 늘어나지 않게 가로를 줄여 쓴다 */
function skinTexture(n, height, radius) {
  return paintTexture(`rocket-skin-${n}`, {
    size: 512,
    paint(ctx, size) {
      ctx.fillStyle = "#f5f7fb";
      ctx.fillRect(0, 0, size, size);
      // 얇은 철판 이음매
      ctx.strokeStyle = "rgba(120, 132, 156, 0.35)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i += 1) {
        ctx.beginPath();
        ctx.moveTo((i / 8) * size, 0);
        ctx.lineTo((i / 8) * size, size);
        ctx.stroke();
      }
      for (const v of [0.12, 0.5, 0.88]) {
        ctx.beginPath();
        ctx.moveTo(0, v * size);
        ctx.lineTo(size, v * size);
        ctx.stroke();
      }
      // 돌아가는 모습이 잘 보이도록 검은 칸 무늬(1단 아래쪽)
      if (n === 1) {
        ctx.fillStyle = "#1d2236";
        for (const u of [0.125, 0.625]) ctx.fillRect(u * size, size * 0.8, size * 0.25, size * 0.14);
        for (const u of [0.375, 0.875]) ctx.fillRect(u * size, size * 0.06, size * 0.25, size * 0.08);
      }
      // 단 번호: 아이가 "몇 단이 떨어졌는지" 바로 알아본다
      ctx.save();
      ctx.translate(size / 2, size * 0.5);
      ctx.scale(height / (2 * Math.PI * radius), 1);
      ctx.fillStyle = "#ff5470";
      ctx.font = `800 ${Math.round(size * (n === 3 ? 0.22 : 0.2))}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`${n}단`, 0, n === 3 ? size * 0.2 : 0);
      ctx.restore();
    },
  });
}

/** 불꽃 원뿔용 세로 그라데이션: 노즐 쪽(아래 v=0)이 가장 밝고 끝으로 갈수록 사라진다 */
function flameTexture(key, stops) {
  return paintTexture(key, {
    size: 64,
    paint(ctx, size) {
      const g = ctx.createLinearGradient(0, size, 0, 0);
      stops.forEach(([at, color]) => g.addColorStop(at, color));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    },
  });
}

/** 둥근 빛 번짐 */
function glowTexture() {
  return paintTexture("rocket-glow", {
    size: 128,
    paint(ctx, size) {
      const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, "rgba(255, 244, 210, 1)");
      g.addColorStop(0.25, "rgba(255, 170, 70, 0.55)");
      g.addColorStop(1, "rgba(255, 120, 30, 0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    },
  });
}

/** 뭉게구름 한 장: 둥근 덩어리를 겹치고 아래쪽은 그늘지게 */
function cloudTexture(seed) {
  return paintTexture(`rocket-cloud-${seed}`, {
    size: 256,
    paint(ctx, size) {
      const random = seededRandom(seed);
      for (let i = 0; i < 16; i += 1) {
        const x = size * (0.2 + random() * 0.6);
        const y = size * (0.42 + random() * 0.22) - Math.sin((x / size) * Math.PI) * size * 0.12;
        const r = size * (0.1 + random() * 0.14);
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, "rgba(255, 255, 255, 0.95)");
        g.addColorStop(0.6, "rgba(255, 255, 255, 0.75)");
        g.addColorStop(1, "rgba(255, 255, 255, 0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, size, size);
      }
      // 해가 위에서 비추니 구름 아랫배는 푸른 회색
      ctx.globalCompositeOperation = "source-atop";
      const shade = ctx.createLinearGradient(0, size * 0.3, 0, size * 0.75);
      shade.addColorStop(0, "rgba(255, 255, 255, 0)");
      shade.addColorStop(1, "rgba(150, 170, 198, 0.85)");
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, size, size);
    },
  });
}

function grassTexture() {
  const noise = tileNoise(17, 32);
  const random = seededRandom(23);
  return paintTexture("rocket-grass", {
    size: 256,
    repeat: 440,
    pixel(u, v) {
      const t = fbm(noise, u * 32, v * 32, 4) * 0.55 + random() * 0.25;
      return [70 + t * 50, 120 + t * 56, 50 + t * 30];
    },
  });
}

function concreteTexture() {
  const noise = tileNoise(29, 16);
  const random = seededRandom(31);
  return paintTexture("rocket-concrete", {
    size: 256,
    repeat: 3,
    pixel(u, v) {
      const t = fbm(noise, u * 16, v * 16, 4) * 0.7 + random() * 0.3;
      const seam = (u * 4) % 1 < 0.012 || (v * 4) % 1 < 0.012 ? 0.75 : 1; // 콘크리트 판 이음매
      const c = (150 + t * 60) * seam;
      return [c, c, c * 1.02];
    },
  });
}

/* ---------------- 로켓 ---------------- */

/** 3단 로켓: 아래부터 1단, 2단, 3단(사람이 타는 곳). 각 단의 바닥 높이를 함께 돌려준다.
   단마다 아래에 치마(다음 단과 잇는 고깔)와 그 속에 숨은 엔진 노즐이 있어, 떨어져 나가면 윗단 노즐이 드러난다 */
function createRocket() {
  const rocket = new THREE.Group();
  const metal = paint(0x9aa3b4, { metalness: 0.85, roughness: 0.32 });
  const dark = paint(0x262b40, { roughness: 0.55 });
  const red = paint(0xff5470, { roughness: 0.32 });
  const lathe = (points, material, segments = 40) =>
    new THREE.Mesh(new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments), material);

  const stage = (n, bottom, height, radius, skirt, below) => {
    const g = new THREE.Group();
    const top = bottom + height;
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, height - skirt, 48, 1, true),
      paint(0xffffff, { map: skinTexture(n, height - skirt, radius), roughness: 0.38, metalness: 0.05 })
    );
    body.position.y = bottom + skirt + (height - skirt) / 2;
    body.rotation.y = Math.PI; // 이음매를 뒤로, 단 번호를 앞으로
    // 치마: 아래 단 굵기에서 이 단 굵기로 좁아지는 고깔 (1단은 살짝 벌어진 꽁무니)
    const apron = lathe([[below, bottom], [radius, bottom + skirt]], n === 1 ? paint(0xe6eaf2, { roughness: 0.4 }) : dark);
    apron.material.side = THREE.DoubleSide;
    const nozzle = lathe([[radius * 0.28, bottom + skirt], [radius * 0.34, bottom + skirt * 0.7], [radius * 0.62, bottom + 0.02]], metal, 28);
    nozzle.material.side = THREE.DoubleSide;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.012, radius * 1.012, 0.07, 48), dark);
    band.position.y = top - 0.035;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.01, 0.012, 8, 48), metal);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = bottom + skirt;
    g.add(body, apron, nozzle, band, ring);
    rocket.add(g);
    return { group: g, bottom };
  };
  const first = stage(1, 0, 2.2, 0.36, 0.26, 0.4);
  // 뒤로 젖힌 날개 4장 (비스듬히 놓아 앞의 "1단" 글씨를 가리지 않는다)
  const finShape = new THREE.Shape([new THREE.Vector2(0, 0.95), new THREE.Vector2(0, 0.1), new THREE.Vector2(0.36, -0.06), new THREE.Vector2(0.36, 0.2)]);
  const finGeometry = new THREE.ExtrudeGeometry(finShape, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2 });
  finGeometry.translate(0, 0, -0.015);
  for (let i = 0; i < 4; i += 1) {
    const fin = new THREE.Mesh(finGeometry, red);
    const a = ((i + 0.5) / 4) * Math.PI * 2;
    fin.position.set(Math.cos(a) * 0.34, 0.04, Math.sin(a) * 0.34);
    fin.rotation.y = -a;
    first.group.add(fin);
  }
  const second = stage(2, 2.2, 1.4, 0.3, 0.2, 0.36);
  const third = stage(3, 3.6, 0.9, 0.26, 0.16, 0.3);
  // 뾰족한 머리: 끝이 둥글게 모이는 탄두 모양
  const nosePoints = Array.from({ length: 14 }, (_, i) => {
    const s = i / 13;
    return [0.26 * Math.sqrt(1 - s * s * 0.98) * (1 - s * 0.12), 4.5 + s * 0.7];
  });
  third.group.add(lathe(nosePoints, red, 48));
  const porthole = new THREE.Mesh(new THREE.CircleGeometry(0.075, 28), paint(0x2a4ad0, { metalness: 0.6, roughness: 0.08 }));
  porthole.position.set(0, 4.28, 0.263);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.014, 10, 32), metal);
  rim.position.copy(porthole.position);
  third.group.add(porthole, rim);

  rocket.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  return { rocket, stages: [first, second, third] };
}

/** 발사대 옆 철탑: 기둥·가로대·엇대를 한 덩어리로 합쳐 그리기 부담을 줄인다 */
function createTower() {
  const parts = [];
  const bar = (w, h, d, x, y, z, rz = 0, ry = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.rotateZ(rz);
    g.rotateY(ry);
    g.translate(x, y, z);
    parts.push(g);
  };
  const half = 0.2;
  const top = 5.6;
  const step = 0.5;
  for (const x of [-half, half]) for (const z of [-half, half]) bar(0.045, top, 0.045, x, top / 2, z);
  for (let y = step; y <= top; y += step) {
    for (const [ry, off] of [[0, half], [0, -half], [Math.PI / 2, half], [Math.PI / 2, -half]]) {
      const x = ry ? off : 0;
      const z = ry ? 0 : off;
      bar(half * 2, 0.03, 0.03, x, y, z, 0, ry);
      // 엇대: 칸마다 대각선으로 버틴다
      bar(Math.hypot(half * 2, step), 0.022, 0.022, x, y - step / 2, z, Math.atan2(step, half * 2) * (Math.round(y / step) % 2 ? 1 : -1), ry);
    }
  }
  bar(0.62, 0.05, 0.62, 0, top, 0);
  // 로켓 쪽으로 뻗은 연결 팔 (로켓에 닿지 않게 살짝 떨어뜨린다)
  for (const y of [1.7, 3.9]) bar(0.55, 0.06, 0.08, 0.47, y, 0.3 * 0.55);
  const tower = new THREE.Mesh(mergeGeometries(parts), paint(0xff7a3c, { roughness: 0.42, metalness: 0.35 }));
  tower.castShadow = tower.receiveShadow = true;
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 10), new THREE.MeshBasicMaterial({ color: 0xff3040 }));
  beacon.position.y = top + 0.1;
  tower.add(beacon);
  tower.userData.beacon = beacon;
  return tower;
}

export function createScene({ canvas, overlay, complete }) {
  const scene = new THREE.Scene();
  useStudioLight(scene, 0.35);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 3000);
  const controls = createOrbitControls(camera, canvas, { minDistance: 5, maxDistance: 40 });
  controls.maxTargetRadius = Infinity; // 로켓을 따라 아주 높이 올라간다
  const framing = {
    direction: new THREE.Vector3(0.35, 0.1, 1).normalize(),
    wideTargetX: 0,
    narrowTargetX: 0,
    wideDistance: 12,
    narrowDistance: 17,
    targetY: 2.8,
    narrowTargetY: 3.6,
  };

  const sky = createSkyDome({ top: DAY[0], horizon: DAY[1], bottom: DAY[2], sunDir: SUN_DIR.toArray(), sunSize: 0.0012, sunGlow: 0.7, haze: 0.25, sunColor: 0xfff6e4 });
  scene.add(sky);
  const skyU = sky.userData.uniforms;
  scene.fog = new THREE.Fog(DAY[1].clone(), 60, 420); // 먼 땅이 지평선 하늘빛으로 흐려진다
  const stars = createStars(41, 1500);
  stars.scale.setScalar(25); // 땅보다 멀리 두어 땅에 가려지게 한다 (별 크기는 화면 픽셀이라 그대로)
  scene.add(stars);
  const hemi = new THREE.HemisphereLight(0xd8ecff, 0x4a6a3a, 0.9);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff6e8, 2);
  key.position.copy(SUN_DIR).multiplyScalar(20);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 9, bottom: -5, near: 2, far: 50 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 3;
  scene.add(key, key.target);

  /* ---- 땅, 발사대, 구름 ---- */
  // 땅: 풀 무늬 위에 넓은 얼룩(밭·숲)을 꼭짓점 색으로 얹어 같은 무늬가 되풀이되는 티를 지운다
  const groundGeometry = new THREE.RingGeometry(0, 2500, 96, 64); // 높이 올라가도 땅 끝이 지평선 근처에 머물러 별이 땅 위에 겹치지 않는다
  groundGeometry.rotateX(-Math.PI / 2);
  const fields = tileNoise(37, 32);
  const groundPos = groundGeometry.attributes.position;
  const groundColors = new Float32Array(groundPos.count * 3);
  for (let i = 0; i < groundPos.count; i += 1) {
    const f = fbm(fields, groundPos.getX(i) * 0.02 + 40, groundPos.getZ(i) * 0.02 + 40, 4);
    groundColors.set([0.7 + f * 0.5, 0.78 + f * 0.36, 0.62 + f * 0.4], i * 3);
  }
  groundGeometry.setAttribute("color", new THREE.BufferAttribute(groundColors, 3));
  const ground = new THREE.Mesh(groundGeometry, paint(0xffffff, { map: grassTexture(), roughness: 1, vertexColors: true }));
  ground.receiveShadow = true;
  const concrete = concreteTexture();
  const apron = new THREE.Mesh(new THREE.CircleGeometry(5, 64), paint(0xffffff, { map: concrete, roughness: 0.9 }));
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = 0.01;
  apron.receiveShadow = true;
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, 0.3, 48), paint(0xffffff, { map: concrete, roughness: 0.85 }));
  pad.position.y = -0.15;
  pad.receiveShadow = pad.castShadow = true;
  // 불꽃이 빠져나가는 구멍과 노란 안전선
  const trench = new THREE.Mesh(new THREE.CircleGeometry(0.55, 40), paint(0x16181f, { roughness: 1 }));
  trench.rotation.x = -Math.PI / 2;
  trench.position.y = 0.004;
  const safety = new THREE.Mesh(new THREE.RingGeometry(1.18, 1.26, 64), paint(0xffc83a, { roughness: 0.6 }));
  safety.rotation.x = -Math.PI / 2;
  safety.position.y = 0.006;
  safety.receiveShadow = true;
  const tower = createTower();
  tower.position.set(-1.15, 0, -0.3);
  scene.add(ground, apron, pad, trench, safety, tower);

  // 구름: 둥근 덩어리 그림 몇 장을 겹쳐 한 송이. 로켓 앞을 가리지 않게 옆과 뒤에만 띄운다
  const cloudRandom = seededRandom(5);
  const cloudMaterials = [1, 2, 3].map((seed) => new THREE.SpriteMaterial({ map: cloudTexture(seed), transparent: true, depthWrite: false }));
  for (let i = 0; i < 18; i += 1) {
    const angle = cloudRandom() * Math.PI * 2;
    const distance = 9 + cloudRandom() * 40;
    const x = Math.cos(angle) * distance;
    const z = Math.sin(angle) * distance - 6;
    if (z > -2 && Math.abs(x) < 8) continue;
    const y = 6 + cloudRandom() * 16;
    const s = 3 + cloudRandom() * 4;
    for (let k = 0; k < 3; k += 1) {
      const puff = new THREE.Sprite(cloudMaterials[(i + k) % 3]);
      puff.position.set(x + (k - 1) * s * 0.45, y + (k === 1 ? s * 0.12 : 0), z + (cloudRandom() - 0.5) * 2);
      puff.scale.set(s * (k === 1 ? 1.3 : 1), s * (k === 1 ? 0.8 : 0.62), 1);
      scene.add(puff);
    }
  }
  // 우주가 시작되는 높이(100km)를 둥근 점선 고리로
  const karmanY = (KARMAN_KM * 1000) / M_PER_UNIT;
  const karman = new THREE.Mesh(new THREE.RingGeometry(7.9, 8, 96), new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.7, side: THREE.DoubleSide }));
  karman.rotation.x = -Math.PI / 2;
  karman.position.y = karmanY;
  scene.add(karman);

  /* ---- 로켓 ---- */
  const { rocket, stages } = createRocket();
  scene.add(rocket);
  const rocketTouch = new THREE.Mesh(new THREE.BoxGeometry(1.2, 5.4, 1.2), new THREE.MeshBasicMaterial());
  rocketTouch.visible = false;
  rocketTouch.position.y = 2.7;
  rocketTouch.userData.body = {
    id: "rocket",
    title: "🚀 3단 로켓",
    text: "아래 1단과 2단은 큰 연료통이에요. 연료를 다 쓰면 떼어 내서 가벼워지고, 맨 위 3단만 우주까지 올라가요.",
  };
  rocket.add(rocketTouch);

  // 불꽃: 바깥 주황 불꽃 속에 하얗게 뜨거운 심지, 노즐 끝에 빛 번짐. 원래 원뿔 하나 자리를 그대로 쓴다
  const flame = new THREE.Group();
  const fire = (radius, height, texture, y) => {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(radius, height, 32, 1, true),
      new THREE.MeshBasicMaterial({ map: texture, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    );
    cone.rotation.x = Math.PI; // 꼭짓점이 아래로
    cone.position.y = y;
    flame.add(cone);
  };
  fire(0.3, 1.6, flameTexture("rocket-flame", [[0, "#ffb040"], [0.45, "#ff6a1a"], [1, "#000000"]]), 0);
  fire(0.15, 0.9, flameTexture("rocket-core", [[0, "#fffbe8"], [0.5, "#ffd88a"], [1, "#000000"]]), 0.35);
  const nozzleGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  nozzleGlow.position.y = 0.7;
  nozzleGlow.scale.set(1.3, 0.9, 1);
  flame.add(nozzleGlow);
  rocket.add(flame);
  const flameLight = new THREE.PointLight(0xff9a40, 0, 9, 1.6); // 불꽃이 발사대와 로켓 아랫면을 주황빛으로 비춘다
  rocket.add(flameLight);

  // 작용·반작용 화살표: 가스는 아래로, 로켓은 위로
  const gasArrow = new THREE.ArrowHelper(new THREE.Vector3(0, -1, 0), new THREE.Vector3(1.2, 0.6, 0), 1.5, 0xff5470, 0.4, 0.28);
  const pushArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(1.2, 2.4, 0), 1.5, 0x5ad6ff, 0.4, 0.28);
  rocket.add(gasArrow, pushArrow);

  // 연기(희고 오래 남는다)와 불티(짧게 빛난다)
  const smoke = createPuffs(320, { color: 0xf4f1ec, size: 1.1 });
  const sparks = createPuffs(120, { color: 0xffa040, size: 0.45, blending: THREE.AdditiveBlending });
  scene.add(smoke.points, sparks.points);
  const nozzle = new THREE.Vector3();

  const dropped = []; // 떨어져 나간 단: { group, vy, life }

  const labels = {
    gas: createLabel(overlay, "가스를 아래로 밀어요", "shadow"),
    push: createLabel(overlay, "로켓이 위로 밀려요", "air"),
    plane: createLabel(overlay, "비행기가 나는 높이 (11km)", "low"),
    karman: createLabel(overlay, "우주의 시작 (100km)", "day"),
  };
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">🚀 로켓 계기판</p>
    <svg class="gauge" viewBox="0 0 200 30" role="img" aria-label="남은 연료">
      <rect width="200" height="30" fill="#0d1436"/>
      <text x="8" y="19" font-size="10" fill="#bfe8ff">연료</text>
      <rect x="38" y="10" width="154" height="10" rx="5" fill="#1e2a5c"/>
      <rect class="fuel" x="38" y="10" height="10" rx="5" fill="#4cf0c0"/>
    </svg>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const fuelBar = hud.querySelector(".fuel");
  const hudValue = hud.querySelector(".hud__value");
  const hudSub = hud.querySelector(".hud__sub");

  const follow = new THREE.Vector3();
  const anchor = new THREE.Vector3();
  let followed = 0; // 처음 화면에서 카메라를 위로 옮긴 거리
  let flight;
  let note = "";
  let time = 0;

  function reset() {
    flight = { height: 0, speed: 0, fuel: 1, stage: 0, hold: 0, state: "ready" };
    stages.forEach((s) => {
      s.group.position.set(0, 0, 0); // 떨어뜨리며 옮기고 돌린 것을 되돌려 다시 붙인다
      s.group.rotation.set(0, 0, 0);
      rocket.add(s.group);
    });
    rocket.position.set(0, 0, 0);
  }
  reset();

  function drop(index) {
    const s = stages[index];
    rocket.remove(s.group);
    s.group.position.copy(rocket.position);
    scene.add(s.group);
    dropped.push({ group: s.group, vy: flight.speed / M_PER_UNIT, life: 4, index });
  }

  return {
    scene,
    camera,
    controls,
    pickTargets: [rocketTouch],

    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      applyResponsiveFraming(camera, controls, width, height, framing);
      followed = 0; // 다음 프레임에 로켓 높이만큼 다시 옮긴다
    },

    update(dt, state) {
      const thrust = state.slider / 100;
      const t = state.paused ? 0 : dt * state.speed;
      time += t;
      const lowest = stages[flight.stage].bottom;

      if (t > 0) {
        if (flight.state === "ready" || flight.state === "flying") {
          const before = flight.height;
          Object.assign(flight, rocketStep(flight, thrust, t * TIME_SCALE));
          if (flight.height > 0) flight.state = "flying";
          if (before < 10 && flight.height >= 10) complete("lift");
          if (flight.stage < 2 && flight.fuel <= STAGE_AT[flight.stage]) {
            drop(flight.stage);
            flight.stage += 1;
            complete("stage");
          }
          if (flight.height >= KARMAN_KM * 1000) {
            flight.state = "space";
            complete("space");
          } else if (flight.state === "flying" && flight.speed < 0 && flight.fuel <= 0) flight.state = "falling";
        } else if ((flight.hold += t) > 3.5) {
          dropped.splice(0).forEach((d) => d.group.removeFromParent());
          reset();
        }
      }
      rocket.position.y = flight.height / M_PER_UNIT;

      // 떨어져 나간 단은 천천히 돌며 떨어진다
      for (const d of dropped) {
        d.vy -= 9.81 * t * 0.4;
        d.group.position.y += d.vy * t * 4;
        d.group.rotation.z += t * (d.index ? -0.8 : 0.6);
        d.group.position.x += t * (d.index ? 0.6 : -0.6);
      }

      // 하늘: 높이 올라갈수록 파란 하늘이 까매지고 별이 보인다
      const thin = THREE.MathUtils.clamp(flight.height / 60000, 0, 1);
      const deep = thin ** 1.15; // 지평선의 파란 띠는 더 오래 남는다
      skyU.top.value.copy(DAY[0]).lerp(SPACE[0], thin);
      skyU.horizon.value.copy(DAY[1]).lerp(SPACE[1], deep);
      skyU.bottom.value.copy(DAY[2]).lerp(SPACE[2], deep);
      skyU.exponent.value = 0.6 - 0.4 * thin;
      skyU.haze.value = 0.25 * (1 - thin);
      scene.fog.color.copy(skyU.horizon.value);
      hemi.intensity = 0.9 - 0.5 * thin;
      stars.visible = thin > 0.4;

      // 불꽃·연기·화살표: 분사 세기만큼
      const firing = flight.fuel > 0 && thrust > 0 && (flight.state === "ready" || flight.state === "flying");
      flame.visible = firing;
      flame.position.y = lowest - 0.8 * (0.5 + thrust);
      flame.scale.set(0.6 + thrust * 0.6, 0.5 + thrust + Math.sin(time * 40) * 0.08, 0.6 + thrust * 0.6);
      nozzleGlow.material.opacity = 0.75 + Math.sin(time * 33) * 0.15;
      flameLight.position.y = lowest - 0.4;
      flameLight.intensity = firing ? (3 + 5 * thrust) * (0.9 + Math.sin(time * 47) * 0.1) : 0;
      gasArrow.visible = pushArrow.visible = firing;
      gasArrow.position.y = lowest - 0.2;
      gasArrow.setLength(0.6 + thrust * 1.6, 0.4, 0.28);
      pushArrow.setLength(0.6 + thrust * 1.6, 0.4, 0.28);
      if (firing && t > 0) {
        nozzle.set(0, rocket.position.y + lowest - 0.3, 0);
        const air = 1 - thin; // 공기가 엷어지면 연기도 옅어진다
        smoke.burst(nozzle, Math.ceil(t * 50 * thrust * air), () => [(Math.random() - 0.5) * 2, -3 - Math.random() * 3, (Math.random() - 0.5) * 2], 2.6);
        sparks.burst(nozzle, Math.ceil(t * 60 * thrust), () => [(Math.random() - 0.5) * 1.6, -4 - Math.random() * 4, (Math.random() - 0.5) * 1.6], 0.35);
        // 발사대 가까이에서는 땅에 부딪힌 가스가 옆으로 뭉게뭉게 퍼진다
        const near = 1 - rocket.position.y / 4;
        if (near > 0) {
          smoke.burst(nozzle.set(0, 0.25, 0), Math.ceil(t * 70 * thrust * near), () => {
            const a = Math.random() * Math.PI * 2;
            const s = 2.5 + Math.random() * 3;
            return [Math.cos(a) * s, 0.3 + Math.random() * 0.9, Math.sin(a) * s];
          }, 3, 1.8);
        }
      }
      smoke.step(t, -0.15, 1.1, 0.25);
      sparks.step(t, 0, 0.5, 0.05);
      tower.userData.beacon.material.color.setHex(Math.sin(time * 4) > 0 ? 0xff3040 : 0x5a1018);

      // 화면은 남아 있는 로켓(가장 아래 단 기준)을 따라 올라간다. 돌려 본 각도와 확대는 그대로
      const desired = rocket.position.y + lowest;
      follow.set(0, desired - followed, 0);
      followed = desired;
      controls.target.add(follow);
      camera.position.add(follow);
      stars.position.y = controls.target.y;
      controls.update();

      // 계기판
      fuelBar.setAttribute("width", (154 * flight.fuel).toFixed(1));
      const km = flight.height / 1000;
      hudValue.textContent = `높이 ${km < 10 ? km.toFixed(1) : Math.round(km)}km · 시속 ${Math.round(Math.max(flight.speed, 0) * 3.6).toLocaleString("ko-KR")}km`;
      const next =
        flight.state === "space"
          ? "우주에 도착했어요! 하늘이 까맣게 보여요"
          : flight.state === "falling"
            ? "연료가 떨어져 더 못 올라가요. 조금 더 세게 쏴 볼까요?"
            : !canLift(thrust)
              ? flight.height > 0
                ? "미는 힘이 약해져서 점점 느려져요"
                : "미는 힘이 무게보다 약해서 떠오르지 못해요"
              : flight.stage === 0
                ? "가스를 내뿜는 힘으로 올라가요"
                : flight.stage === 1
                  ? "다 쓴 1단을 떼어 내서 가벼워졌어요"
                  : "2단도 떼어 내고 3단만 남았어요";
      if (next !== note) hudSub.textContent = note = next;
      hud.dataset.time = flight.state === "space" ? "sunset" : "day";

      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const show = !isZoomedOut(controls, 1.6);
      labels.gas.place(anchor.set(2.2, rocket.position.y + lowest - 0.6, 0), camera, width, height, show && firing);
      labels.push.place(anchor.set(2.2, rocket.position.y + 3.4, 0), camera, width, height, show && firing);
      labels.plane.place(anchor.set(-4, 11000 / M_PER_UNIT, 0), camera, width, height, show);
      labels.karman.place(anchor.set(-4, karmanY + 0.6, 0), camera, width, height, show);
    },
  };
}
