import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { createSkyDome, fbm, paintTexture, seededRandom, tileNoise, useStudioLight } from "../../../shared/three/look.js";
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
const RAIN_COUNT = 140;
const TILE = LAYER_H * 2; // 질감 한 장이 덮는 크기: 세로로 두 층이라 층 경계마다 줄이 맞는다
const KIND = { gravel: "gravel", sand: "sand", mud: "mud", sand2: "sand", mud2: "mud", gravel2: "gravel" };
const GRAIN_SIZE = { gravel: 0.22, sand: 0.13, mud: 0.08 }; // 가라앉는 알갱이 크기: 자갈 > 모래 > 진흙

/** 받침이 있으면 "이", 없으면 "가" (자갈이, 모래가) */
const iGa = (word) => ((word.charCodeAt(word.length - 1) - 0xac00) % 28 ? "이" : "가");

/* ---------------- 절차적 질감 ---------------- */

/** 지층 단면 질감(밝은 회색 바탕, 층 색은 재질 색으로 곱한다) */
function strataTexture(kind) {
  const size = kind === "gravel" ? 512 : 256; // 자갈만 돌멩이 모양이 보이도록 크게 그린다
  return paintTexture(`fossil-${kind}`, {
    size,
    pixel(u, v) {
      const noise = strataNoise;
      let t;
      if (kind === "mud") {
        // 진흙: 매끈하고 얇은 수평 결(엽리)이 겹겹이
        t = 0.82 + 0.1 * fbm(noise, u * 6, v * 6, 4) + 0.05 * Math.sin(v * Math.PI * 2 * 22 + fbm(noise, u * 3, v * 3, 2) * 4);
      } else if (kind === "sand") {
        // 모래: 고운 알갱이와 비스듬한 사층리
        t = 0.8 + 0.1 * fbm(noise, u * 10, v * 10, 3) + 0.018 * Math.sin((u * 0.6 + v) * Math.PI * 2 * 9 + fbm(noise, u * 4, v * 4, 2) * 3);
        t += (grainRandom() - 0.5) * 0.22;
      } else {
        // 자갈 사이를 채운 굵은 모래
        t = 0.7 + 0.12 * fbm(noise, u * 12, v * 12, 3) + (grainRandom() - 0.5) * 0.25;
      }
      const c = Math.min(255, t * 255);
      return [c, c * 0.98, c * 0.95];
    },
    paint: kind === "gravel" ? paintPebbles : null,
  });
}
const strataNoise = tileNoise(41, 32);
const grainRandom = seededRandom(77);

/** 자갈: 둥근 돌멩이를 그림자와 빛을 넣어 그린다. 가장자리를 넘는 돌은 반대쪽에도 그려 이음매가 없다 */
function paintPebbles(ctx, size) {
  const random = seededRandom(5);
  for (let i = 0; i < 90; i += 1) {
    const r = size * (0.025 + random() ** 2 * 0.07);
    const x = random() * size;
    const y = random() * size;
    const tilt = random() * Math.PI;
    const tone = 170 + random() * 85;
    const hue = random();
    const base = `rgb(${tone + hue * 20}, ${tone - 4}, ${tone - 10 - hue * 18})`;
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        const px = x + dx;
        const py = y + dy;
        if (px < -r * 2 || px > size + r * 2 || py < -r * 2 || py > size + r * 2) continue;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(tilt);
        ctx.fillStyle = "rgba(40, 30, 20, 0.45)"; // 돌 아래 그늘
        ctx.beginPath();
        ctx.ellipse(r * 0.12, r * 0.18, r * 1.05, r * 0.78, 0, 0, Math.PI * 2);
        ctx.fill();
        const g = ctx.createRadialGradient(-r * 0.35, -r * 0.3, r * 0.1, 0, 0, r);
        g.addColorStop(0, "rgba(255, 255, 255, 0.9)");
        g.addColorStop(0.25, base);
        g.addColorStop(1, `rgb(${tone * 0.55}, ${tone * 0.52}, ${tone * 0.5})`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(0, 0, r, r * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }
}

/** 바닥 암반: 금이 간 어두운 바위 */
function bedrockTexture() {
  const noise = tileNoise(9, 32);
  return paintTexture("fossil-bedrock", {
    size: 256,
    pixel(u, v) {
      const n = fbm(noise, u * 8, v * 8, 5);
      const crack = 1 - 0.5 * Math.exp(-(((n - 0.5) / 0.012) ** 2));
      const t = (0.6 + 0.4 * fbm(noise, u * 16 + 3, v * 16 + 3, 3)) * crack;
      return [t * 255, t * 245, t * 232];
    },
  });
}

/** 동그랗게 번지는 점(알갱이·물방울용) */
const dotTexture = () =>
  paintTexture("fossil-dot", {
    size: 64,
    paint(ctx, size) {
      const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.55, "rgba(255,255,255,0.85)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    },
  });

/** 물속으로 비스듬히 내려오는 햇살 한 줄기 (위가 밝고 아래로 사라진다) */
const rayTexture = () =>
  paintTexture("fossil-ray", {
    size: 128,
    pixel(u, v) {
      const side = Math.sin(Math.PI * u) ** 3;
      const t = side * (1 - v) ** 1.6 * 255; // v=0 이 캔버스 위쪽 = 판의 위쪽
      return [t, t, t];
    },
  });

/** 지층 재질: 질감 좌표를 땅 기준 위치로 정해, 층이 쌓이거나 깎여 크기가 바뀌어도 무늬가 늘어나지 않는다 */
function strataMaterial(color, map, landY, lines = 0.35) {
  const material = new THREE.MeshStandardMaterial({ color, map, bumpMap: map, bumpScale: 2.2, roughness: 0.93 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.landY = landY;
    shader.uniforms.strataLines = { value: lines };
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "uniform float landY;\nvarying float vStrataY;\nvarying float vStrataSide;\nvoid main() {")
      .replace(
        "#include <uv_vertex>",
        `#include <uv_vertex>
        vec3 strataP = (modelMatrix * vec4(position, 1.0)).xyz;
        strataP.y -= landY + ${BASE.toFixed(3)};
        vec3 strataN = abs(normal);
        vMapUv = (strataN.y > 0.5 ? strataP.xz : (strataN.x > 0.5 ? strataP.zy : strataP.xy)) / ${TILE.toFixed(3)};
        vBumpMapUv = vMapUv;
        vStrataY = strataP.y;
        vStrataSide = 1.0 - strataN.y;`
      );
    // 옆면에서 층과 층이 닿는 경계(각 층의 바닥)를 살짝 어둡게: 줄무늬가 또렷하게 읽힌다
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", "uniform float strataLines;\nvarying float vStrataY;\nvarying float vStrataSide;\nvoid main() {")
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        float strataLine = 1.0 - smoothstep(0.0, 0.07, fract(vStrataY / ${LAYER_H.toFixed(3)}));
        diffuseColor.rgb *= 1.0 - vStrataSide * strataLines * strataLine;`
      );
  };
  return material;
}

/** 조개: 납작한 반구에 골을 낸 모양. 골마다 살짝 어둡게 칠한다 */
function createShell() {
  const geometry = new THREE.SphereGeometry(0.5, 48, 14, 0, Math.PI * 2, 0, Math.PI / 2);
  const pos = geometry.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const wave = Math.cos(Math.atan2(z, x) * 14);
    const ridge = 1 + 0.06 * wave; // 부채꼴 골
    pos.setXYZ(i, x * ridge, pos.getY(i) * 0.45, z * ridge * 0.85);
    const shade = 0.86 + 0.14 * wave;
    colors.set([shade, shade * 0.96, shade * 0.92], i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const shell = new THREE.Mesh(
    geometry,
    new THREE.MeshPhysicalMaterial({ color: 0xf2dcc0, vertexColors: true, roughness: 0.5, clearcoat: 0.6, clearcoatRoughness: 0.35 })
  );
  shell.castShadow = true;
  return shell;
}

/** 바다 밑바닥에서 흔들리는 해초 (한 덩어리로 묶어 한 번에 그린다) */
function createSeaweed() {
  const random = seededRandom(12);
  const blades = [];
  for (const [cx, cz] of [[-6.2, -4.1], [-3.4, -4.4], [0.6, -4.2], [3.2, -4.5], [6.4, -4.0]]) {
    for (let k = 0; k < 4; k += 1) {
      const h = 0.7 + random() * 0.8;
      const blade = new THREE.PlaneGeometry(0.11, h, 1, 7);
      blade.translate(0, h / 2, 0);
      blade.rotateY(random() * Math.PI);
      blade.translate(cx + (random() - 0.5) * 0.5, 0, cz + (random() - 0.5) * 0.4);
      blades.push(blade);
    }
  }
  const geometry = mergeGeometries(blades);
  const rest = geometry.attributes.position.array.slice();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0x3f9a62, roughness: 0.6, side: THREE.DoubleSide }));
  mesh.userData.sway = (time) => {
    const p = geometry.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) {
      const y = rest[i + 1];
      const bend = y * y * 0.18;
      p[i] = rest[i] + Math.sin(time * 1.4 + rest[i] * 1.7 + y * 1.6) * bend;
      p[i + 2] = rest[i + 2] + Math.cos(time * 1.1 + rest[i + 2] * 2.3 + y) * bend * 0.5;
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.computeVertexNormals();
  };
  return mesh;
}

export function createScene({ canvas, overlay, complete }) {
  const scene = new THREE.Scene();
  useStudioLight(scene, 0.45);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 400);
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

  // 하늘: 위는 맑은 파랑, 아래는 따뜻한 모래빛으로 번지는 전시장 같은 배경
  scene.add(createSkyDome({ top: 0x3f7fcf, horizon: 0xd6e6f1, bottom: 0x8ea6ba, exponent: 0.5, sunDir: [-0.45, 0.7, 0.55], sunGlow: 0.35, haze: 0.18, sunColor: 0xfff1d6 }));

  scene.add(new THREE.HemisphereLight(0xdce9ff, 0x4a3a2a, 0.75));
  const key = new THREE.DirectionalLight(0xfff4e2, 2.1);
  key.position.set(-7, 12, 9);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 40 });
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 3;
  scene.add(key, key.target);

  /* 솟아오를 때 함께 움직이는 땅 */
  const land = new THREE.Group();
  scene.add(land);
  const landY = { value: 0 }; // 지층 질감이 땅과 함께 움직이도록 셰이더에 넘긴다
  const bedrock = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2, 1.2, DEPTH), strataMaterial(0x6a5d52, bedrockTexture(), landY, 0));
  bedrock.position.set(0, BASE - 0.6, -DEPTH / 2);
  bedrock.castShadow = bedrock.receiveShadow = true;
  land.add(bedrock);
  // 전시대 받침: 단면 모형이 공중에 뜬 것처럼 보이지 않게
  const plinth = new THREE.Mesh(
    new RoundedBoxGeometry(HALF_W * 2 + 0.7, 0.45, DEPTH + 0.7, 3, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x2c2f3a, roughness: 0.35, metalness: 0.2 })
  );
  plinth.position.set(0, BASE - 1.2 - 0.2, -DEPTH / 2);
  plinth.receiveShadow = true;
  land.add(plinth);
  const trim = new THREE.Mesh(
    new THREE.BoxGeometry(HALF_W * 2 + 0.74, 0.05, DEPTH + 0.74),
    new THREE.MeshStandardMaterial({ color: 0xd8b878, roughness: 0.25, metalness: 0.85 })
  );
  trim.position.set(0, BASE - 1.2 - 0.02, -DEPTH / 2);
  land.add(trim);

  const layers = STRATA.map((s, i) => {
    const geometry = new THREE.BoxGeometry(HALF_W * 2, LAYER_H, DEPTH);
    geometry.translate(HALF_W, LAYER_H / 2, -DEPTH / 2); // 왼쪽 아래 모서리를 기준으로 늘리고 줄인다
    const tint = new THREE.Color(s.color).multiplyScalar(1.22);
    const mesh = new THREE.Mesh(geometry, strataMaterial(tint, strataTexture(KIND[s.id]), landY));
    mesh.position.set(-HALF_W, BASE + i * LAYER_H, 0);
    mesh.castShadow = mesh.receiveShadow = true;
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

  /* 바닷물: 위는 밝고 깊을수록 짙은 물, 반짝이며 일렁이는 수면, 비스듬한 햇살 */
  const seaGeometry = new THREE.BoxGeometry(HALF_W * 2, SEA_TOP - BASE, DEPTH);
  {
    const p = seaGeometry.attributes.position;
    const colors = new Float32Array(p.count * 3);
    const shallow = new THREE.Color(0x3aaaf0);
    const deep = new THREE.Color(0x123a8c);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i += 1) c.copy(deep).lerp(shallow, p.getY(i) > 0 ? 1 : 0).toArray(colors, i * 3);
    seaGeometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  }
  const sea = new THREE.Mesh(
    seaGeometry,
    new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false, roughness: 0.15, envMapIntensity: 0.4 })
  );
  sea.position.set(0, (SEA_TOP + BASE) / 2, -DEPTH / 2);
  sea.renderOrder = 4;
  scene.add(sea);

  const surfaceGeometry = new THREE.PlaneGeometry(HALF_W * 2, DEPTH, 64, 20);
  surfaceGeometry.rotateX(-Math.PI / 2);
  const surfaceRest = surfaceGeometry.attributes.position.array.slice();
  const surface = new THREE.Mesh(
    surfaceGeometry,
    new THREE.MeshStandardMaterial({ color: 0x5cc2ee, transparent: true, opacity: 0.55, roughness: 0.04, metalness: 0.2, envMapIntensity: 1.6, depthWrite: false })
  );
  surface.position.set(0, SEA_TOP + 0.01, -DEPTH / 2);
  surface.renderOrder = 5;
  scene.add(surface);

  const rays = new THREE.Group();
  const rayMaterial = new THREE.MeshBasicMaterial({ map: rayTexture(), color: 0xbfeaff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  for (const [x, w, tilt] of [[-5, 1.4, 0.32], [-1.2, 2, 0.3], [2.6, 1.2, 0.34], [5.8, 1.7, 0.28]]) {
    const ray = new THREE.Mesh(new THREE.PlaneGeometry(w, SEA_TOP - BASE + 0.6), rayMaterial);
    ray.position.set(x, (SEA_TOP + BASE) / 2 + 0.2, -DEPTH / 2 + 0.3);
    ray.rotation.z = tilt;
    rays.add(ray);
  }
  rays.renderOrder = 6;
  scene.add(rays);

  const seaweed = createSeaweed();
  scene.add(seaweed);

  const grainPos = new Float32Array(GRAIN_COUNT * 3);
  const grainGeometry = new THREE.BufferGeometry();
  grainGeometry.setAttribute("position", new THREE.BufferAttribute(grainPos, 3));
  const grainMaterial = new THREE.PointsMaterial({ size: 0.16, color: 0xd8b878, map: dotTexture(), transparent: true, depthWrite: false });
  const grains = new THREE.Points(grainGeometry, grainMaterial);
  for (let i = 0; i < GRAIN_COUNT; i += 1) grainPos.set([(Math.random() * 2 - 1) * HALF_W * 0.95, SEA_TOP - Math.random() * 5, -Math.random() * DEPTH * 0.9 - 0.1], i * 3);
  scene.add(grains);

  // 비바람: 솟아오른 땅이 깎이는 동안 빗줄기가 내린다
  const rainPos = new Float32Array(RAIN_COUNT * 6);
  const rainGeometry = new THREE.BufferGeometry();
  rainGeometry.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
  const rain = new THREE.LineSegments(rainGeometry, new THREE.LineBasicMaterial({ color: 0xe2f0ff, transparent: true, opacity: 0.55, depthWrite: false }));
  rain.frustumCulled = false;
  const rainSeeds = Array.from({ length: RAIN_COUNT }, () => [(Math.random() * 2 - 1) * HALF_W, Math.random() * 7, -Math.random() * DEPTH]);
  scene.add(rain);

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
  let wave = 0; // 물결·해초가 흔들리는 시계 (시간을 멈춰도 바다는 살아 있다)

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
      wave += dt;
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
      landY.value = land.position.y;

      // 조개: 둘째 층이 다 쌓이면 바닥까지 가라앉아 내려앉고, 묻힌 뒤 돌빛으로 바뀐다
      const per = DEPOSIT_END / STRATA.length;
      const sink = THREE.MathUtils.clamp((time - per * (SHELL_LANDS + 0.6)) / (per * 0.4), 0, 1);
      shell.position.set(SHELL_X, THREE.MathUtils.lerp(SEA_TOP - 0.6 - RISE * s.uplift, SHELL_Y + 0.02, sink), 0.02);
      shell.visible = time >= per * (SHELL_LANDS + 0.6);
      const harden = THREE.MathUtils.clamp((time - per * (SHELL_LANDS + 2)) / (DEPOSIT_END - per * (SHELL_LANDS + 2)), 0, 1);
      shell.material.color.copy(alive).lerp(stone, harden);
      shell.material.clearcoat = 0.6 * (1 - harden); // 살아 있을 땐 반들, 화석은 푸석

      // 바닷물은 솟아오를 때 빠지고, 알갱이는 쌓이는 동안만 가라앉는다
      const water = 1 - s.uplift;
      sea.material.opacity = 0.42 * water;
      sea.visible = s.uplift < 1;
      surface.visible = rays.visible = sea.visible;
      surface.material.opacity = 0.55 * water;
      rayMaterial.opacity = (0.16 + 0.06 * Math.sin(wave * 0.9)) * water;
      if (surface.visible) {
        const p = surfaceGeometry.attributes.position.array;
        for (let i = 0; i < p.length; i += 3) {
          const x = surfaceRest[i];
          const z = surfaceRest[i + 2];
          p[i + 1] = 0.05 * Math.sin(x * 1.3 + wave * 1.6) + 0.035 * Math.sin(z * 2.1 - wave * 1.2 + x * 0.4) + 0.02 * Math.sin((x + z) * 3.3 + wave * 2.4);
        }
        surfaceGeometry.attributes.position.needsUpdate = true;
        surfaceGeometry.computeVertexNormals();
      }

      // 해초는 지금 쌓인 층 위에서 흔들리고, 땅이 솟으면 사라진다
      const top = BASE + s.filled.reduce((a, b) => a + b, 0) * LAYER_H;
      seaweed.visible = s.uplift < 0.25;
      seaweed.position.y = top + land.position.y - 0.05;
      seaweed.scale.setScalar(1 - s.uplift * 4);
      if (seaweed.visible) seaweed.userData.sway(wave);

      const depositing = time < DEPOSIT_END;
      grains.visible = depositing && !state.paused;
      if (grains.visible) {
        const layer = Math.min(Math.floor((time / DEPOSIT_END) * STRATA.length), STRATA.length - 1);
        grainMaterial.color.setHex(STRATA[layer].color).multiplyScalar(1.3);
        grainMaterial.size = GRAIN_SIZE[KIND[STRATA[layer].id]];
        const floor = BASE + (layer + s.filled[layer]) * LAYER_H;
        for (let i = 0; i < GRAIN_COUNT; i += 1) {
          grainPos[i * 3 + 1] -= dt * state.speed * (1 + (i % 5) * 0.3);
          if (grainPos[i * 3 + 1] < floor) grainPos[i * 3 + 1] = SEA_TOP - Math.random() * 0.6;
        }
        grainGeometry.attributes.position.needsUpdate = true;
      }

      rain.visible = s.erosion > 0 && s.erosion < 1;
      if (rain.visible) {
        const ground = BASE + STRATA.length * LAYER_H + land.position.y;
        for (let i = 0; i < RAIN_COUNT; i += 1) {
          const seed = rainSeeds[i];
          seed[1] -= dt * 9;
          if (seed[1] < 0) seed[1] += 7;
          const y = ground + seed[1];
          rainPos.set([seed[0], y, seed[2], seed[0] + 0.08, y + 0.45, seed[2]], i * 6);
        }
        rainGeometry.attributes.position.needsUpdate = true;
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
