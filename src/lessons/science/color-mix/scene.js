import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { fbm, paintTexture, tileNoise, useStudioLight } from "../../../shared/three/look.js";
import { addLights, lightColorName, lightRecipe } from "../../../shared/optics.js";

const SCREEN = { z: -2.5, y: 3, w: 8, h: 5.4 }; // 흰 스크린 (가운데 높이, 너비, 높이)
const CENTER = new THREE.Vector2(0, 2.95); // 세 빛이 모이는 스크린 위 한 점
const RADIUS = 1.2; // 스크린에 맺힌 빛 동그라미 반지름
const SPREAD = 1.6; // 막대가 0일 때 동그라미 중심이 CENTER 에서 떨어진 거리: 서로 겹치지 않는다 (막대 13 넘게 모으면 겹치기 시작)
const LAMP_POWER = 3.4; // 흰 스크린 한가운데가 그 색으로 꽉 차게 밝도록 맞춘 세기
const FADE = 7; // 조명을 켜고 끌 때 1초에 밝기가 변하는 빠르기
const LAMPS = [
  { id: "r", name: "빨강", color: 0xff0000, css: "#ff3b30", angle: 210, at: [-2.7, 1.15, 3.2] },
  { id: "g", name: "초록", color: 0x00ff00, css: "#34d158", angle: 90, at: [0, 1.4, 3.7] },
  { id: "b", name: "파랑", color: 0x0000ff, css: "#3b82ff", angle: 330, at: [2.7, 1.15, 3.2] },
];
const PAIRS = [
  { ids: ["r", "g"], other: "b" },
  { ids: ["g", "b"], other: "r" },
  { ids: ["b", "r"], other: "g" },
];

/* 휴대폰 속 그림: 글자 하나가 화소 하나. 화소마다 빨강·초록·파랑 작은 점(부분 화소)이 켜지거나 꺼진다 */
const PICTURE = [
  "bbbbbbbbbbbbbbbb",
  "bbbbbbbbbbbbbbbb",
  "bbbbbbbbbbyyybbb",
  "bbbbbbbbbyyyyybb",
  "bbbbbbbbyyyyyyyb",
  "bbbbbbbbyyyyyyyb",
  "bbbbbbbbyyyyyyyb",
  "bbbbbbbbbyyyyybb",
  "bbbbbbbbbbyyybbb",
  "bbwwbbbbbbbbbbbb",
  "bwwwwwbbbbbbbbbb",
  "wwwwwwwbbbbbbbbb",
  "bwwwwwbbbbbbbbbb",
  "bbbbbbbbbbbbbbbb",
  "cccccccccccccccc",
  "cccccccccccccccc",
  "ccccccccwwcccccc",
  "cccccccccccccccc",
  "gggggccccccccccc",
  "ggggggggggcccccc",
  "gggggggggggggggg",
  "gggggggggggggrgg",
  "ggmgggggggggryrg",
  "gmymgggggggggrgg",
  "ggmgggggmggggggg",
  "gggggggmymgggggg",
  "ggggggggmggggggg",
  "gggggggggggggggg",
];
const PIC_W = PICTURE[0].length;
const PIC_H = PICTURE.length;
const PIXEL = {
  k: { r: 0, g: 0, b: 0 },
  r: { r: 1, g: 0, b: 0 },
  g: { r: 0, g: 1, b: 0 },
  b: { r: 0, g: 0, b: 1 },
  y: { r: 1, g: 1, b: 0 },
  c: { r: 0, g: 1, b: 1 },
  m: { r: 1, g: 0, b: 1 },
  w: { r: 1, g: 1, b: 1 },
};
const pixelAt = (px, py) => PICTURE[Math.floor(py)]?.[Math.floor(px)] ?? "k";
const PHONE = { w: 1.3, h: 2.42, sw: 1.16, sh: (1.16 * PIC_H) / PIC_W }; // 화면 너비 = 화소 16칸
const LENS_R = 0.42;
const LENS_PX = 3; // 돋보기 속에 보이는 화소 칸 수(지름): 약 3.5배 확대
// 돋보기가 스스로 둘러보는 곳 (화소 좌표): 해 → 하늘 → 구름 → 바다 → 풀밭 → 빨간 꽃 → 자홍 꽃
const TOUR = [
  [11.5, 5.5],
  [4.5, 3],
  [3.5, 11],
  [12, 15.5],
  [6.5, 21],
  [13.5, 21.5],
  [1.5, 23.5],
].map(([x, y]) => new THREE.Vector2(x, y));
const TOUR_MOVE = 1.3;
const TOUR_STAY = 2.2;
const DRAG_START_PX = 6;

const rgbCss = ({ r, g, b }, alpha = 1) => `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, ${alpha})`;

/** 어두운 무대 바닥: 길게 이어진 짙은 나무 널빤지 */
function floorTexture() {
  const noise = tileNoise(83, 32);
  return paintTexture("color-mix-floor", {
    size: 512,
    repeat: 4,
    pixel(u, v) {
      const plank = Math.floor(v * 8);
      const grain = fbm(noise, u * 32 + plank * 9, v * 256, 4);
      const seam = (v * 8) % 1 < 0.03 ? 0.4 : 1;
      const tone = (0.7 + 0.08 * ((plank * 37) % 5)) * (0.65 + 0.6 * grain) * seam;
      return [62 * tone, 44 * tone, 34 * tone];
    },
  });
}

/** 무대 조명: 스탠드 위에 앞(+z)을 비추는 둥근 통. 몸통 띠와 렌즈가 켜지면 제 색으로 빛난다 */
function createLamp(lamp) {
  const group = new THREE.Group();
  const [x, y, z] = lamp.at;
  group.position.set(x, 0, z);
  const metal = new THREE.MeshStandardMaterial({ color: 0x2a2e3a, metalness: 0.8, roughness: 0.35 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xc8cdd8, metalness: 1, roughness: 0.2 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.07, 32), metal);
  base.position.y = 0.035;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, y - 0.22, 12), chrome);
  pole.position.y = (y - 0.22) / 2 + 0.07;
  const yoke = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.03, 8, 24, Math.PI), chrome);
  yoke.position.y = y;
  yoke.rotation.z = Math.PI;
  group.add(base, pole, yoke);

  const head = new THREE.Group();
  head.position.y = y;
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.24, 0.62, 32), metal);
  can.rotation.x = Math.PI / 2;
  const glow = new THREE.MeshStandardMaterial({ color: lamp.color, emissive: lamp.color, emissiveIntensity: 0, roughness: 0.3 });
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.262, 0.022, 10, 40), glow);
  band.position.z = -0.12;
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.035, 10, 40), chrome);
  bezel.position.z = 0.31;
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.25, 32), glow);
  lens.position.z = 0.315;
  const cap = new THREE.Mesh(new THREE.CircleGeometry(0.24, 32), metal);
  cap.position.z = -0.31;
  cap.rotation.y = Math.PI;
  head.add(can, band, bezel, lens, cap);
  group.add(head);

  // 손가락으로 누르기 쉽게 조명 둘레에 보이지 않는 큰 공을 둔다
  const touch = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 8), new THREE.MeshBasicMaterial());
  touch.visible = false;
  touch.position.y = y - 0.15;
  group.add(touch);
  return { group, head, glow, touch };
}

const BEAM_VERTEX = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vView;
  varying float vAlong;
  void main() {
    vAlong = position.z;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vView = normalize(cameraPosition - world.xyz);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

// 빛줄기: 가장자리로 갈수록, 조명에서 멀어질수록 옅어지는 원뿔. 더하기 섞기라 겹친 빛줄기도 색이 더해진다
const BEAM_FRAGMENT = /* glsl */ `
  uniform vec3 color;
  uniform float strength;
  varying vec3 vNormalW;
  varying vec3 vView;
  varying float vAlong;
  void main() {
    float facing = abs(dot(normalize(vNormalW), normalize(vView)));
    float a = strength * pow(facing, 1.6) * mix(1.0, 0.0, pow(vAlong, 0.7));
    gl_FragColor = vec4(color * a, 1.0);
    #include <colorspace_fragment>
  }
`;

function createBeam(color) {
  const geometry = new THREE.ConeGeometry(1, 1, 48, 1, true);
  geometry.translate(0, -0.5, 0); // 꼭짓점을 원점(조명)에
  geometry.rotateX(-Math.PI / 2); // 밑면이 +z 쪽 (lookAt 방향)
  const uniforms = { color: { value: new THREE.Color(color) }, strength: { value: 0 } };
  const beam = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: BEAM_VERTEX,
      fragmentShader: BEAM_FRAGMENT,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  beam.userData.uniforms = uniforms;
  return beam;
}

/** 무대 옆 주름진 커튼 */
function createCurtain(width, height) {
  const geometry = new THREE.PlaneGeometry(width, height, 64, 1);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i += 1) position.setZ(i, Math.sin(position.getX(i) * 9) * 0.1);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0x2b1d4d, roughness: 0.92 }));
}

/** 휴대폰 화면 그림: 화소 한 칸을 캔버스 한 점으로 그리고 확대할 때 흐려지지 않게 둔다 */
function pictureTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = PIC_W;
  canvas.height = PIC_H;
  const ctx = canvas.getContext("2d");
  PICTURE.forEach((row, j) => {
    [...row].forEach((ch, i) => {
      ctx.fillStyle = rgbCss(PIXEL[ch]);
      ctx.fillRect(i, j, 1, 1);
    });
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}

/** 돋보기 속 모습: 가운데 (px, py) 둘레 화소를 크게 그려 빨강·초록·파랑 부분 화소가 하나하나 보이게 한다 */
function createLensView() {
  const SIZE = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const CHANNELS = [
    ["r", "#ff2a1a", "rgba(255, 60, 40, 0.13)"],
    ["g", "#1aff3a", "rgba(60, 255, 80, 0.11)"],
    ["b", "#2a5bff", "rgba(60, 100, 255, 0.16)"],
  ];
  let last = "";

  return {
    texture,
    draw(px, py) {
      const key = `${px.toFixed(2)},${py.toFixed(2)}`;
      if (key === last) return;
      last = key;
      const cell = SIZE / LENS_PX;
      const x0 = SIZE / 2 - px * cell;
      const y0 = SIZE / 2 - py * cell;
      ctx.fillStyle = "#06070b";
      ctx.fillRect(0, 0, SIZE, SIZE);
      const gap = cell * 0.05;
      const stripe = cell / 3;
      for (let j = Math.floor(py - LENS_PX / 2) - 1; j <= py + LENS_PX / 2 + 1; j += 1) {
        for (let i = Math.floor(px - LENS_PX / 2) - 1; i <= px + LENS_PX / 2 + 1; i += 1) {
          if (i < 0 || j < 0 || i >= PIC_W || j >= PIC_H) continue; // 화면 밖은 검은 테두리
          const color = PIXEL[pixelAt(i, j)];
          CHANNELS.forEach(([id, lit, dim], k) => {
            const on = color[id] > 0.5;
            ctx.shadowBlur = on ? cell * 0.22 : 0;
            ctx.shadowColor = lit;
            ctx.fillStyle = on ? lit : dim;
            ctx.beginPath();
            ctx.roundRect(x0 + i * cell + k * stripe + gap, y0 + j * cell + gap * 1.6, stripe - gap * 2, cell - gap * 3.2, stripe * 0.3);
            ctx.fill();
          });
        }
      }
      ctx.shadowBlur = 0;
      // 유리 느낌: 왼쪽 위 반짝임과 가장자리 그늘
      const shine = ctx.createRadialGradient(SIZE * 0.32, SIZE * 0.28, 0, SIZE * 0.32, SIZE * 0.28, SIZE * 0.4);
      shine.addColorStop(0, "rgba(255, 255, 255, 0.22)");
      shine.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = shine;
      ctx.fillRect(0, 0, SIZE, SIZE);
      const edge = ctx.createRadialGradient(SIZE / 2, SIZE / 2, SIZE * 0.36, SIZE / 2, SIZE / 2, SIZE * 0.5);
      edge.addColorStop(0, "rgba(0, 0, 0, 0)");
      edge.addColorStop(1, "rgba(0, 0, 0, 0.55)");
      ctx.fillStyle = edge;
      ctx.fillRect(0, 0, SIZE, SIZE);
      texture.needsUpdate = true;
    },
  };
}

/** 스크린 위 점 (x, y) 를 3D 위치로 */
const onScreen = (target, x, y) => target.set(x, y, SCREEN.z + 0.06);

export function createScene({ canvas, overlay, complete, signal, pause }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x07080f);
  // 방 조명 반사는 금속에만 준다. scene.environment 로 두면 흰 스크린까지 회색으로 밝혀 색 빛이 흐려진다
  useStudioLight(scene);
  const studio = scene.environment;
  scene.environment = null;
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
  const controls = createOrbitControls(camera, canvas, { minDistance: 5, maxDistance: 30 });
  controls.maxPolarAngle = Math.PI / 2 - 0.05; // 바닥 아래로는 내려가지 않게
  controls.minAzimuthAngle = -1.2; // 스크린 뒤로 돌아가면 빛이 보이지 않는다
  controls.maxAzimuthAngle = 1.2;
  const framing = {
    direction: new THREE.Vector3(0.1, 0.3, 1).normalize(),
    wideTargetX: -0.9,
    narrowTargetX: -2.4,
    wideDistance: 13,
    narrowDistance: 23,
    targetY: 2.1,
    narrowTargetY: 3.6, // 좁은 화면에서는 위쪽 정보판 아래 빈자리로 장면을 내린다
  };
  const WIDE_VIEW = framing.direction.clone();
  // 세로로 긴 화면에서는 오른쪽 앞에서 비스듬히 본다: 왼쪽 앞 휴대폰과 오른쪽 뒤 스크린이 가로로 덜 벌어져 함께 들어온다
  const NARROW_VIEW = new THREE.Vector3(0.45, 0.4, 1).normalize();

  /* ---- 어두운 무대: 아주 약한 빛만 두어야 색 빛이 또렷하다 ---- */
  scene.add(new THREE.HemisphereLight(0x7a88c0, 0x120e1a, 0.1));
  // 조명들이 선 무대 앞쪽만 위에서 은은하게 비춘다. 원뿔이 스크린에 닿지 않게 앞쪽 바닥을 겨눈다
  const stageLight = new THREE.SpotLight(0xffe2b8, 2.2, 0, 0.55, 0.9, 0);
  stageLight.position.set(-1, 7.5, 6);
  stageLight.target.position.set(-1, 0, 3);
  scene.add(stageLight, stageLight.target);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40),
    new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.55, metalness: 0, envMapIntensity: 0.4 })
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(40, 14), new THREE.MeshStandardMaterial({ color: 0x0e1020, roughness: 0.95 }));
  wall.position.set(0, 7, -3.4);
  scene.add(wall);
  for (const side of [-1, 1]) {
    const curtain = createCurtain(2.6, 7);
    curtain.position.set(side * 5.9, 3.5, -2.9);
    scene.add(curtain);
  }

  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(SCREEN.w, SCREEN.h),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 0 })
  );
  screen.position.set(0, SCREEN.y, SCREEN.z);
  screen.userData.body = {
    id: "screen",
    title: "⬜ 흰 스크린",
    text: "흰 스크린은 들어온 빛을 거의 모두 되비춰요. 그래서 빛이 겹친 곳에서는 더해진 빛이 그대로 눈에 들어와 노랑·청록·자홍·하양으로 보여요.",
  };
  const frameMaterial = new THREE.MeshStandardMaterial({ color: 0x1c1f2c, metalness: 0.6, roughness: 0.4 });
  const frame = new THREE.Mesh(new RoundedBoxGeometry(SCREEN.w + 0.3, SCREEN.h + 0.3, 0.12, 3, 0.05), frameMaterial);
  frame.position.set(0, SCREEN.y, SCREEN.z - 0.08);
  scene.add(screen, frame);
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, SCREEN.y - SCREEN.h / 2, 0.1), frameMaterial);
    leg.position.set(side * (SCREEN.w / 2 - 0.4), (SCREEN.y - SCREEN.h / 2) / 2, SCREEN.z - 0.08);
    scene.add(leg);
  }

  /* ---- 세 조명 ---- */
  const lamps = LAMPS.map((info) => {
    const model = createLamp(info);
    scene.add(model.group);
    const spot = new THREE.SpotLight(info.color, 0, 0, 0.2, 0.12, 0);
    spot.position.set(...info.at);
    scene.add(spot, spot.target);
    const beam = createBeam(info.color);
    beam.position.set(...info.at);
    scene.add(beam);
    const direction = THREE.MathUtils.degToRad(info.angle);
    return { ...info, ...model, spot, beam, dir: new THREE.Vector2(Math.cos(direction), Math.sin(direction)), on: true, level: 0, spotAt: new THREE.Vector2() };
  });
  const lampById = Object.fromEntries(lamps.map((lamp) => [lamp.id, lamp]));

  /* ---- 휴대폰과 돋보기 ---- */
  const phone = new THREE.Group();
  phone.position.set(-5.4, 0, 2);
  phone.rotation.y = 0.42;
  phone.scale.setScalar(1.45); // 화소 점이 잘 보이게 실제보다 크게
  const pedestal = new THREE.Mesh(new RoundedBoxGeometry(1.5, 0.7, 1, 3, 0.08), new THREE.MeshStandardMaterial({ color: 0x3a3f55, roughness: 0.6 }));
  pedestal.position.y = 0.35;
  const device = new THREE.Group();
  device.position.set(0, 0.7 + PHONE.h / 2 + 0.02, 0);
  device.rotation.x = -0.12; // 받침에 비스듬히 기대 세운다
  const body = new THREE.Mesh(
    new RoundedBoxGeometry(PHONE.w, PHONE.h, 0.1, 4, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x15171f, metalness: 0.7, roughness: 0.3 })
  );
  const picture = pictureTexture();
  const display = new THREE.Mesh(new THREE.PlaneGeometry(PHONE.sw, PHONE.sh), new THREE.MeshBasicMaterial({ map: picture }));
  display.position.z = 0.052;
  const pixelBody = {
    id: "pixels",
    title: "📱 휴대폰 화면",
    text: "화면은 빨강·초록·파랑의 아주 작은 점이 촘촘히 모여 있어요. 노란 해는 빨강과 초록 점만, 하얀 구름은 세 점이 모두 켜져 있어요. 점이 너무 작아서 멀리서는 섞인 한 가지 색으로 보여요.",
  };
  display.userData.body = pixelBody;
  device.add(body, display);
  phone.add(pedestal, device);
  scene.add(phone);

  const lensView = createLensView();
  // 이 레슨만 쓰는 캔버스 그림은 떠날 때 함께 돌려준다 (disposeScene 은 재질만 지운다)
  signal.addEventListener("abort", () => {
    picture.dispose();
    lensView.texture.dispose();
  });
  const magnifier = new THREE.Group();
  const lens = new THREE.Mesh(new THREE.CircleGeometry(LENS_R, 64), new THREE.MeshBasicMaterial({ map: lensView.texture }));
  lens.userData.body = pixelBody;
  const brass = new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 1, roughness: 0.28 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(LENS_R + 0.03, 0.045, 14, 64), brass);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.75, 20), new THREE.MeshStandardMaterial({ color: 0x5a2f1c, roughness: 0.5 }));
  handle.position.set(0.52, -0.52, 0);
  handle.rotation.z = Math.PI / 4;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 16), brass);
  neck.position.set(0.34, -0.34, 0);
  neck.rotation.z = Math.PI / 4;
  const lensTouch = new THREE.Mesh(new THREE.CircleGeometry(LENS_R + 0.2, 24), new THREE.MeshBasicMaterial());
  lensTouch.visible = false;
  magnifier.add(lens, ring, neck, handle, lensTouch);
  device.add(magnifier);
  // 돋보기를 끌 때 손가락이 가리키는 곳을 찾는 휴대폰 화면 크기의 보이지 않는 넓은 판
  const dragPlane = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  dragPlane.visible = false;
  dragPlane.position.z = 0.052;
  device.add(dragPlane);

  /* ---- 화면 위 글씨 ---- */
  // 겹친 곳 이름표는 작고 반투명하게: 이름표가 정작 봐야 할 색을 가리지 않게 한다
  const regionLabel = (text) => {
    const label = createLabel(overlay, text);
    Object.assign(label.el.style, {
      padding: "2px 9px",
      fontSize: "13px",
      color: "#ffffff",
      background: "rgba(6, 8, 18, 0.5)",
      border: "1.5px solid rgba(255, 255, 255, 0.8)",
      boxShadow: "none",
    });
    return label;
  };
  const labels = {
    pairs: PAIRS.map(() => regionLabel("")),
    white: regionLabel("하양"),
    lens: createLabel(overlay, "", "season"),
    off: lamps.map(() => createLabel(overlay, "눌러서 켜기", "low")),
  };
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">🎨 빛 섞기 무대</p>
    <div class="hud__actions">
      ${LAMPS.map((lamp) => `<button type="button" class="hud__btn" data-lamp="${lamp.id}" aria-pressed="true" style="min-height:38px;padding:4px 2px;font-size:14px;white-space:nowrap">${lamp.name}</button>`).join("")}
    </div>
    <svg class="gauge" viewBox="0 0 200 44" role="img" aria-label="켜진 빛과 겹친 곳의 색">
      <rect width="200" height="44" fill="#0d1436"/>
      ${LAMPS.map((lamp, i) => `<circle class="mix__${lamp.id}" cx="${20 + i * 38}" cy="22" r="12"/>`).join("")}
      <text x="39" y="27" font-size="14" fill="#8fa0d8" text-anchor="middle">+</text>
      <text x="77" y="27" font-size="14" fill="#8fa0d8" text-anchor="middle">+</text>
      <text x="115" y="27" font-size="14" fill="#8fa0d8" text-anchor="middle">=</text>
      <rect class="mix__result" x="128" y="8" width="64" height="28" rx="14"/>
      <text class="mix__name" x="160" y="27" font-size="13" font-weight="700" text-anchor="middle"></text>
    </svg>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const hudValue = hud.querySelector(".hud__value");
  const hudSub = hud.querySelector(".hud__sub");
  const lampButtons = [...hud.querySelectorAll("[data-lamp]")];
  const mixResult = hud.querySelector(".mix__result");
  const mixName = hud.querySelector(".mix__name");

  function toggle(lamp) {
    lamp.on = !lamp.on;
    refreshButtons();
  }
  function refreshButtons() {
    lampButtons.forEach((button) => {
      const lamp = lampById[button.dataset.lamp];
      button.setAttribute("aria-pressed", String(lamp.on));
      button.style.borderColor = lamp.on ? lamp.css : "rgba(150, 160, 190, 0.45)";
      button.style.background = lamp.on ? `${lamp.css}55` : "rgba(16, 20, 38, 0.85)";
      button.style.color = lamp.on ? "#ffffff" : "#8f97b4";
      hud.querySelector(`.mix__${lamp.id}`).setAttribute("fill", lamp.on ? lamp.css : "#232a4a");
    });
  }
  lampButtons.forEach((button) => button.addEventListener("click", () => toggle(lampById[button.dataset.lamp]), { signal }));
  refreshButtons();

  /* ---- 누르기: 조명은 켜고 끄고, 돋보기는 끌어 옮긴다 (OrbitControls 보다 먼저 받으려고 capture 단계) ---- */
  const stage = canvas.parentElement;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const local = new THREE.Vector3();
  let press = null;
  let drag = null; // { id, x, y, moved }
  let lensDragged = false;

  const aim = (event) => {
    const rect = canvas.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
  };

  stage.addEventListener(
    "pointerdown",
    (event) => {
      if (event.target !== canvas || !event.isPrimary) return;
      press = { x: event.clientX, y: event.clientY };
      aim(event);
      if (!raycaster.intersectObject(lensTouch, false).length) return;
      controls.enabled = false;
      canvas.setPointerCapture(event.pointerId);
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
      stage.classList.add("is-dragging");
    },
    { capture: true, signal }
  );

  canvas.addEventListener(
    "pointermove",
    (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      if (!drag.moved) {
        if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < DRAG_START_PX) return;
        drag.moved = true;
        pause(); // 놓은 곳에 그대로 있어야 화소를 차분히 들여다볼 수 있다
      }
      aim(event);
      const hit = raycaster.intersectObject(dragPlane, false)[0];
      if (!hit) return;
      display.worldToLocal(local.copy(hit.point));
      lensAt.set(
        THREE.MathUtils.clamp((local.x / PHONE.sw + 0.5) * PIC_W, 0.5, PIC_W - 0.5),
        THREE.MathUtils.clamp((0.5 - local.y / PHONE.sh) * PIC_H, 0.5, PIC_H - 0.5)
      );
      lensDragged = true;
    },
    { signal }
  );

  const release = (event) => {
    if (drag && event.pointerId === drag.id) {
      drag = null;
      controls.enabled = true;
      stage.classList.remove("is-dragging");
      return;
    }
    // 끌지 않고 짧게 누른 조명은 켜고 끈다
    if (!press || event.type !== "pointerup") return;
    const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y);
    press = null;
    if (moved > 8) return;
    aim(event);
    const hit = raycaster.intersectObjects(lamps.map((lamp) => lamp.touch), false)[0];
    if (hit) toggle(lamps.find((lamp) => lamp.touch === hit.object));
  };
  canvas.addEventListener("pointerup", release, { signal });
  canvas.addEventListener("pointercancel", release, { signal });

  /* ---- 빛 동그라미 놓기 ---- */
  const target = new THREE.Vector3();
  let slider = null;
  let spread = SPREAD;

  function layout(value) {
    slider = value;
    spread = SPREAD * (1 - value / 100);
    for (const lamp of lamps) {
      lamp.spotAt.copy(lamp.dir).multiplyScalar(spread).add(CENTER);
      onScreen(target, lamp.spotAt.x, lamp.spotAt.y);
      target.z = SCREEN.z;
      lamp.spot.target.position.copy(target);
      lamp.spot.target.updateMatrixWorld();
      const distance = lamp.spot.position.distanceTo(target);
      lamp.spot.angle = Math.atan(RADIUS / distance);
      lamp.head.lookAt(target);
      lamp.beam.lookAt(target);
      lamp.beam.scale.set(RADIUS, RADIUS, distance);
    }
  }

  // 두 빛만 겹친 곳의 가운데: 세 번째 빛이 켜져 있으면 그 빛 반대쪽으로 비켜난 곳 (두 원 안, 세 번째 원 밖)
  const pairSpot = new THREE.Vector2();
  function pairPoint(pair) {
    const [a, b] = pair.ids.map((id) => lampById[id]);
    if (a.spotAt.distanceTo(b.spotAt) >= RADIUS * 2 * 0.96) return null;
    const other = lampById[pair.other];
    let t = spread / 2; // 두 원 중심의 가운데
    if (other.on) {
      const from = Math.max(0, RADIUS - spread);
      const to = (spread + Math.sqrt(Math.max(0, 4 * RADIUS * RADIUS - 3 * spread * spread))) / 2;
      if (to - from < 0.2) return null;
      t = (from + to) / 2;
    }
    return pairSpot.copy(other.dir).multiplyScalar(-t).add(CENTER);
  }

  /* ---- 정보판 ---- */
  let shownKey = "";
  function refreshHud() {
    const on = lamps.filter((lamp) => lamp.on);
    const apart = spread * Math.sqrt(3) >= RADIUS * 2;
    const key = `${on.map((lamp) => lamp.id).join("")}|${apart}|${slider >= 90}`;
    if (key === shownKey) return;
    shownKey = key;
    const mixed = addLights(Object.fromEntries(on.map((lamp) => [lamp.id, 1])));
    const name = lightColorName(mixed);
    mixResult.setAttribute("fill", rgbCss(mixed));
    mixResult.setAttribute("stroke", name === "검정" ? "#3a4a86" : "none");
    mixName.textContent = name;
    mixName.setAttribute("fill", mixed.g > 0.5 || (mixed.r > 0.5 && mixed.b > 0.5) ? "#141414" : "#ffffff");
    hud.style.borderColor = name === "검정" ? "" : rgbCss(mixed, 0.75);
    hudValue.textContent = on.length === 0 ? "조명이 모두 꺼졌어요" : on.length === 1 ? `${on[0].name} 빛만 켰어요` : lightRecipe(mixed);
    hudSub.textContent =
      on.length === 0
        ? "빛이 없으면 흰 스크린도 검게 보여요"
        : on.length === 1
          ? "다른 조명도 켜서 빛을 겹쳐 보세요"
          : apart
            ? "아직 빛이 따로따로예요. 막대로 모아 보세요"
            : on.length === 3 && slider >= 90
              ? "세 빛이 한 곳에 모여 하얘졌어요"
              : "빛이 겹친 곳에서 색이 더해져요";
  }

  /* ---- 돋보기 둘러보기 ---- */
  const lensAt = TOUR[0].clone();
  let tourIndex = 0;
  let tourClock = 0;
  let lensPixel = "";
  let tourFrom = null;

  function moveLens() {
    magnifier.position.set((lensAt.x / PIC_W - 0.5) * PHONE.sw, (0.5 - lensAt.y / PIC_H) * PHONE.sh, 0.2);
    lensView.draw(lensAt.x, lensAt.y);
    const ch = pixelAt(lensAt.x, lensAt.y);
    if (ch !== lensPixel) {
      lensPixel = ch;
      labels.lens.el.textContent = `🔍 ${lightRecipe(PIXEL[ch])}`;
    }
    if (lensDragged && ch === "y") complete("zoom");
  }

  scene.traverse((object) => {
    if (object.material?.isMeshStandardMaterial && object !== screen) {
      object.material.envMap = studio;
      object.material.envMapIntensity *= 0.3;
    }
  });

  const anchor = new THREE.Vector3();
  const size = { width: 0, height: 0 };

  return {
    scene,
    camera,
    controls,
    pickTargets: [screen, display, lens],

    resize(width, height) {
      size.width = width;
      size.height = height;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      framing.direction.copy(width / height < 0.85 ? NARROW_VIEW : WIDE_VIEW);
      applyResponsiveFraming(camera, controls, width, height, framing);
      // 좁은 화면에서는 그림 식(● + ● = 색)만 남기고 이름표도 줄여 장면을 덜 가린다
      hudValue.hidden = width < 560;
      for (const label of [...labels.pairs, labels.white]) {
        label.el.style.fontSize = width < 560 ? "11px" : "13px";
        label.el.style.padding = width < 560 ? "1px 6px" : "2px 9px";
      }
    },

    update(dt, state) {
      if (state.slider !== slider) layout(state.slider);

      // 조명은 켜고 끌 때 살짝 서서히 밝아지고 어두워진다
      for (const lamp of lamps) {
        lamp.level = THREE.MathUtils.clamp(lamp.level + (lamp.on ? 1 : -1) * FADE * dt, 0, 1);
        lamp.spot.intensity = LAMP_POWER * lamp.level;
        lamp.spot.visible = lamp.level > 0;
        lamp.beam.visible = lamp.level > 0;
        lamp.beam.userData.uniforms.strength.value = 0.1 * lamp.level;
        lamp.glow.emissiveIntensity = 0.15 + 2.4 * lamp.level;
      }
      refreshHud();

      // 돋보기: 아이가 옮기지 않으면 그림 곳곳을 차례로 둘러본다
      if (!state.paused && !drag) {
        tourClock += dt;
        if (tourClock > TOUR_STAY) {
          tourFrom ??= lensAt.clone(); // 아이가 옮겨 둔 곳에서도 이어서 출발한다
          const t = Math.min((tourClock - TOUR_STAY) / TOUR_MOVE, 1);
          lensAt.lerpVectors(tourFrom, TOUR[(tourIndex + 1) % TOUR.length], t * t * (3 - 2 * t));
          if (t >= 1) {
            tourIndex = (tourIndex + 1) % TOUR.length;
            tourClock = 0;
            tourFrom = null;
          }
        }
      }
      moveLens();

      const r = lampById.r.on;
      const g = lampById.g.on;
      const b = lampById.b.on;
      const overlapping = spread * Math.sqrt(3) < RADIUS * 2 * 0.9;
      if (r && g && !b && overlapping) complete("yellow");
      if (r && g && b && slider >= 90) complete("white");
      controls.update();

      const { width, height } = size;
      const show = !isZoomedOut(controls, 1.5);
      PAIRS.forEach((pair, i) => {
        const label = labels.pairs[i];
        const both = pair.ids.every((id) => lampById[id].on);
        const point = both ? pairPoint(pair) : null;
        if (point) {
          const mixed = addLights(Object.fromEntries(pair.ids.map((id) => [id, 1])));
          const name = lightColorName(mixed);
          if (label.el.textContent !== name) {
            label.el.textContent = name;
            label.el.style.borderColor = rgbCss(mixed);
          }
          label.place(onScreen(anchor, point.x, point.y), camera, width, height, show);
        } else {
          label.el.classList.remove("is-visible"); // 제자리에서 사라지게: 엉뚱한 곳으로 옮겨 가며 흐려지지 않는다
        }
      });
      const allOn = r && g && b && spread < RADIUS * 0.9;
      labels.white.place(onScreen(anchor, CENTER.x, CENTER.y), camera, width, height, show && allOn);
      labels.lens.place(anchor.set(0, LENS_R + 0.32, 0).applyMatrix4(magnifier.matrixWorld), camera, width, height, show);
      lamps.forEach((lamp, i) => {
        labels.off[i].place(anchor.set(lamp.at[0], lamp.at[1] + 0.75, lamp.at[2]), camera, width, height, show && !lamp.on);
      });
    },
  };
}
