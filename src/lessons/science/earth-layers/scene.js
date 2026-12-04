import * as THREE from "three";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut } from "../../../shared/three/stage.js";
import { createStars, loadTexture } from "../../../shared/three/space.js";
import { createPuffs, useStudioLight } from "../../../shared/three/look.js";
import { DEEPEST_HOLE_KM, depthAtDrawn, drawnRadius, EARTH_LAYERS, layerAt, temperatureAt } from "../../../shared/earth.js";

const R = 3; // 화면 속 지구 반지름
const AUTO_SPEED = 5; // 스스로 내려갈 때 1초에 막대 몇 칸(%)
const BOTTOM_REST = 2.5; // 한가운데에서 쉬었다가 다시 북극에서 시작하는 시간(초)
const SUN_DIR = new THREE.Vector3(-0.8, 0.7, 1.1).normalize();
const LABEL_ANGLE = THREE.MathUtils.degToRad(-38); // 층 이름표는 자른 면의 오른쪽 아래에 줄지어 선다

// 층 경계의 화면 반지름 (겉 = 1)
const BOUNDARY = EARTH_LAYERS.map((layer) => drawnRadius(layer.bottom));

const BODIES = {
  crust: {
    id: "crust",
    title: "🪨 지각",
    text: "우리가 사는 단단한 암석 껍질이에요. 대륙에서는 약 35km, 바다 밑에서는 5~10km 두께라서 지구 전체로 보면 사과 껍질보다 얇아요. 사람이 판 가장 깊은 구멍(약 12km)도 지각을 다 뚫지 못했어요.",
  },
  mantle: {
    id: "mantle",
    title: "🔥 맨틀",
    text: "깊이 약 35km부터 2,900km까지, 지구 부피의 대부분을 차지하는 뜨거운 암석층이에요. 고체지만 1년에 몇 cm씩 아주 천천히 흘러요. 이 움직임이 땅덩어리를 밀어 지진과 화산을 일으켜요.",
  },
  outer: {
    id: "outer",
    title: "🌊 외핵",
    text: "깊이 약 2,900km부터 5,100km까지. 철과 니켈이 녹은 액체예요. 이 액체 금속이 흐르면서 나침반 바늘이 북쪽을 가리키게 하는 지구 자석의 힘을 만들어요.",
  },
  inner: {
    id: "inner",
    title: "⚪ 내핵",
    text: "깊이 약 5,100km부터 지구 한가운데(6,371km)까지. 약 5,000°C가 넘어 태양 표면만큼 뜨겁지만, 위에서 누르는 힘(압력)이 너무 세서 녹지 못하고 단단한 고체예요.",
  },
};

const FACE_VERTEX = /* glsl */ `
  varying vec2 vP;
  void main() {
    vP = position.xy / ${R.toFixed(1)};
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// 자른 면: 반지름에 따라 층 색을 칠하고, 맨틀은 천천히 소용돌이치고 외핵은 빠르게 흐른다
const FACE_FRAGMENT = /* glsl */ `
  uniform float time;
  uniform float probeR;
  uniform vec3 bounds; // 지각 아래, 맨틀 아래, 외핵 아래 경계의 반지름
  varying vec2 vP;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float s = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) {
      s += a * noise(p);
      p *= 2.03;
      a *= 0.5;
    }
    return s;
  }

  void main() {
    float r = length(vP);
    float angle = atan(vP.y, vP.x);
    vec3 c;
    if (r > bounds.x) {
      float n = fbm(vP * 70.0);
      c = mix(vec3(0.33, 0.27, 0.22), vec3(0.62, 0.53, 0.42), n);
    } else if (r > bounds.y) {
      float t = (r - bounds.y) / (bounds.x - bounds.y);
      float swirl = fbm(vec2(angle * 2.5 + sin(r * 9.0 + time * 0.08) * 0.6, r * 7.0 - time * 0.05));
      float grain = fbm(vP * 40.0);
      c = mix(vec3(1.0, 0.5, 0.16), vec3(0.5, 0.15, 0.07), smoothstep(0.0, 1.0, t));
      c *= 0.72 + 0.5 * swirl + 0.12 * grain;
    } else if (r > bounds.z) {
      float t = (r - bounds.z) / (bounds.y - bounds.z);
      float flow = fbm(vec2(angle * 5.0 + time * 0.35, r * 16.0 + sin(angle * 3.0 + time * 0.5)));
      c = mix(vec3(1.0, 0.82, 0.36), vec3(1.0, 0.6, 0.16), t) * (0.82 + 0.36 * flow);
    } else {
      float t = r / bounds.z;
      float crystal = fbm(vP * 30.0);
      c = mix(vec3(1.0, 1.0, 0.94), vec3(1.0, 0.88, 0.56), t) * (0.94 + 0.1 * crystal);
    }
    // 층 경계마다 가는 어두운 선
    float edge = min(min(abs(r - bounds.x), abs(r - bounds.y)), abs(r - bounds.z));
    c *= mix(0.5, 1.0, smoothstep(0.0, 0.006, edge));
    // 드릴이 지나는 깊이를 따라 빛나는 선
    c += vec3(0.35, 0.95, 1.0) * (1.0 - smoothstep(0.0, 0.007, abs(r - probeR))) * step(0.004, probeR);
    gl_FragColor = vec4(pow(c, vec3(2.2)), 1.0);
    #include <colorspace_fragment>
  }
`;

const ATMOSPHERE_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vNormal = normalize(mat3(modelMatrix) * normal);
    vView = normalize(cameraPosition - world.xyz);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const ATMOSPHERE_FRAGMENT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    float rim = pow(1.0 - max(dot(vNormal, vView), 0.0), 3.0);
    gl_FragColor = vec4(vec3(0.35, 0.65, 1.0), rim * 0.9);
    #include <colorspace_fragment>
  }
`;

/** 한 조각(x>0, z>0 쪽 사분의 일)을 잘라 낸 공. 지도 그림이 제자리에 붙도록 가로 좌표를 고친다 */
function cutSphere(radius, widthSegments, heightSegments) {
  const start = Math.PI;
  const length = Math.PI * 1.5;
  const geometry = new THREE.SphereGeometry(radius, widthSegments, heightSegments, start, length);
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) uv.setX(i, (start + uv.getX(i) * length) / (Math.PI * 2));
  return geometry;
}

/** 드릴: 아래를 향한 뾰족한 날, 금속 몸통, 빛나는 고리 */
function createDrill() {
  const drill = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0xc8d0dc, metalness: 0.9, roughness: 0.25 });
  const bit = new THREE.MeshStandardMaterial({ color: 0xffc94d, metalness: 1, roughness: 0.2 });
  const glow = new THREE.MeshStandardMaterial({ color: 0x9ff8ff, emissive: 0x5cf0ff, emissiveIntensity: 2 });
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.3, 24), bit);
  tip.rotation.x = Math.PI;
  tip.position.y = 0.15;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.34, 24), metal);
  body.position.y = 0.47;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.025, 10, 32), glow);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.42;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), metal);
  cap.position.y = 0.64;
  drill.add(tip, body, ring, cap);
  return drill;
}

export function createScene({ canvas, overlay, complete }) {
  const scene = new THREE.Scene();
  useStudioLight(scene, 0.4);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 400);
  const controls = createOrbitControls(camera, canvas, { minDistance: 5, maxDistance: 30 });
  const framing = {
    direction: new THREE.Vector3(0.55, 0.7, 1.25).normalize(), // 한쪽 단면을 정면에 가깝게, 위에서 내려다보게
    wideTargetX: 0.9,
    narrowTargetX: 0.2,
    wideDistance: 11.5,
    narrowDistance: 17,
    targetY: -0.2,
    narrowTargetY: 0.6,
  };

  scene.add(createStars(71, 1600));
  scene.add(new THREE.HemisphereLight(0x9fc4ff, 0x1a1020, 0.5));
  const sun = new THREE.DirectionalLight(0xfff4e6, 2.4);
  sun.position.copy(SUN_DIR).multiplyScalar(20);
  scene.add(sun);

  // 겉: 실제 지구 사진. 지도가 가로로 이어지도록 같은 그림을 되풀이해 붙인다
  const map = loadTexture("earth-day.webp");
  map.wrapS = THREE.RepeatWrapping;
  const surface = new THREE.Mesh(cutSphere(R, 128, 96), new THREE.MeshStandardMaterial({ map, roughness: 0.85, metalness: 0 }));
  surface.userData.body = BODIES.crust;
  scene.add(surface);
  const atmosphere = new THREE.Mesh(
    cutSphere(R * 1.03, 96, 64),
    new THREE.ShaderMaterial({
      vertexShader: ATMOSPHERE_VERTEX,
      fragmentShader: ATMOSPHERE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  scene.add(atmosphere);

  // 자른 두 면: 층마다 반원 고리를 따로 만들어 누른 층을 알 수 있게 한다
  const faceUniforms = {
    time: { value: 0 },
    probeR: { value: 1 },
    bounds: { value: new THREE.Vector3(BOUNDARY[0], BOUNDARY[1], BOUNDARY[2]) },
  };
  const faceMaterial = new THREE.ShaderMaterial({ uniforms: faceUniforms, vertexShader: FACE_VERTEX, fragmentShader: FACE_FRAGMENT });
  const pickTargets = [surface];
  const radii = [1, ...BOUNDARY.slice(0, 3), 0];
  for (const side of [0, 1]) {
    // side 0: z=0 면(x>0 쪽 반원), side 1: x=0 면(z>0 쪽 반원)
    const face = new THREE.Group();
    EARTH_LAYERS.forEach((layer, i) => {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(radii[i + 1] * R, radii[i] * R, 160, 1, side ? Math.PI / 2 : -Math.PI / 2, Math.PI),
        faceMaterial
      );
      ring.userData.body = BODIES[layer.id];
      face.add(ring);
      pickTargets.push(ring);
    });
    if (side) face.rotation.y = Math.PI / 2;
    scene.add(face);
  }

  // 드릴과 지나온 구멍
  const drill = createDrill();
  drill.position.set(0.12, R, 0.12);
  scene.add(drill);
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.035, 1, 12),
    new THREE.MeshBasicMaterial({ color: 0x7cf0ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  scene.add(shaft);
  const sparks = createPuffs(160, { color: 0xffc46a, size: 0.05, blending: THREE.AdditiveBlending });
  scene.add(sparks.points);
  const sparkFrom = new THREE.Vector3();

  const labels = {
    drill: createLabel(overlay, "", "pin"),
    layers: EARTH_LAYERS.map((layer, i) => ({
      label: createLabel(overlay, layer.name, i === 0 ? "day" : "warm"),
      r: i === 0 ? 1.06 : (radii[i] + radii[i + 1]) / 2,
    })),
  };

  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">⛏️ 땅속 탐험 드릴</p>
    <svg class="gauge" viewBox="0 0 200 50" role="img" aria-label="지금 깊이의 온도">
      <defs><linearGradient id="earth-heat" x1="0" x2="1"><stop offset="0" stop-color="#7a5a40"/><stop offset="0.35" stop-color="#e0502a"/><stop offset="0.7" stop-color="#ffb43a"/><stop offset="1" stop-color="#fff4c8"/></linearGradient></defs>
      <rect width="200" height="50" fill="#0d1436"/>
      <text x="8" y="16" font-size="10" fill="#bfe8ff">온도</text>
      <text class="g-temp" x="192" y="16" font-size="10" fill="#ffe08a" text-anchor="end"></text>
      <rect x="8" y="24" width="184" height="12" rx="6" fill="#1e2a5c"/>
      <rect class="g-bar" x="8" y="24" height="12" rx="6" fill="url(#earth-heat)"/>
    </svg>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const gBar = hud.querySelector(".g-bar");
  const gTemp = hud.querySelector(".g-temp");
  const hudValue = hud.querySelector(".hud__value");
  const hudSub = hud.querySelector(".hud__sub");

  const anchor = new THREE.Vector3();
  const size = { width: 0, height: 0 };
  let shownDepth = -1;
  let rest = 0;
  let elapsed = 0;

  function showDepth(depth) {
    const rounded = Math.round(depth);
    if (rounded === shownDepth) return;
    shownDepth = rounded;
    const layer = layerAt(depth);
    const temp = temperatureAt(depth);
    hudValue.textContent = `깊이 ${rounded.toLocaleString("ko-KR")}km · ${layer.name}`;
    const hole = depth < EARTH_LAYERS[0].bottom ? ` · 사람이 판 가장 깊은 구멍은 약 ${DEEPEST_HOLE_KM}km` : "";
    hudSub.textContent = `${layer.stuff} · ${layer.state}${hole}`;
    gTemp.textContent = `약 ${(Math.round(temp / 100) * 100).toLocaleString("ko-KR")}°C`;
    gBar.setAttribute("width", Math.max(12, (184 * temp) / 5400).toFixed(1));
    hud.dataset.time = depth > 35 ? "sunset" : "day";
    labels.drill.el.textContent = `${rounded.toLocaleString("ko-KR")}km`;
    if (depth >= EARTH_LAYERS[0].bottom) complete("mantle");
    if (layer.id === "outer") complete("liquid");
  }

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
      const step = state.paused ? 0 : dt * state.speed;
      elapsed += dt;
      // 스스로 내려가다가 한가운데에서 잠깐 쉬고 다시 북극에서 시작한다
      if (!state.paused) {
        if (state.slider >= 100) {
          rest += step;
          if (rest > BOTTOM_REST) {
            state.slider = 0;
            rest = 0;
          }
        } else {
          state.slider = Math.min(100, state.slider + step * AUTO_SPEED);
        }
      }
      const r = 1 - state.slider / 100;
      const depth = depthAtDrawn(r);
      showDepth(depth);
      if (state.slider >= 99.5) complete("center");

      // 드릴은 자른 두 면이 만나는 모서리(북극 → 중심)를 따라 내려간다
      const y = Math.max(r * R, 0);
      drill.position.y = y;
      drill.rotation.y += step * 9;
      shaft.scale.y = Math.max(R - y, 0.001);
      shaft.position.set(0.12, (R + y) / 2, 0.12);
      faceUniforms.probeR.value = r;
      faceUniforms.time.value = elapsed;
      if (step > 0 && state.slider < 100 && Math.random() < 0.6) {
        sparks.burst(sparkFrom.set(0.12, y, 0.12), 3, () => {
          const a = Math.random() * Math.PI * 2;
          return [Math.cos(a) * 0.8, 0.4 + Math.random() * 0.8, Math.sin(a) * 0.8];
        }, 0.5);
      }
      sparks.step(dt, 3, 1.5);
      controls.update();

      const show = !isZoomedOut(controls, 1.7);
      labels.drill.place(anchor.set(0.12, y + 0.85, 0.12), camera, size.width, size.height, show);
      for (const { label, r: lr } of labels.layers) {
        label.place(anchor.set(lr * R * Math.cos(LABEL_ANGLE), lr * R * Math.sin(LABEL_ANGLE), 0.02), camera, size.width, size.height, show);
      }
    },
  };
}
