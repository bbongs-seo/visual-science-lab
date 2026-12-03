import * as THREE from "three";
import {
  addTouchTarget,
  applyResponsiveFraming,
  createLabel,
  createOrbitControls,
  isZoomedOut,
  projectedRadius,
} from "../../../shared/three/stage.js";
import { createStars, createSun, loadTexture } from "../../../shared/three/space.js";
import { PLANETS } from "../../../shared/astro.js";

const SUN_RADIUS = 2.2;
const EARTH_YEAR_SECONDS = 20; // '보통' 속도에서 지구가 한 바퀴 도는 시간
// 실제 비율로는 행성이 점이 되므로 크기는 0.55제곱, 거리는 제곱근으로 줄여 순서와 차이만 살린다
const shownRadius = (size) => 0.28 * size ** 0.55;
const shownDistance = (au) => 4 + 3.4 * Math.sqrt(au);

const FACTS = {
  mercury: "태양에서 가장 가까운 행성이에요. 공기가 거의 없어서 낮에는 아주 뜨겁고 밤에는 아주 추워요.",
  venus: "지구와 크기가 가장 비슷한 행성이에요. 두꺼운 구름에 덮여 있어서 태양계에서 가장 뜨거워요.",
  earth: "우리가 사는 행성이에요. 물과 공기가 있어서 생물이 살 수 있어요.",
  mars: "흙에 철이 많아 붉게 보이는 행성이에요. 지구처럼 계절이 있어요.",
  jupiter: "태양계에서 가장 큰 행성이에요. 지름이 지구의 약 11배이고, 거대한 소용돌이 무늬가 있어요.",
  saturn: "얼음과 돌 조각으로 된 멋진 고리가 있는 행성이에요. 지름이 지구의 약 9배예요.",
  uranus: "누운 채로 굴러가듯 도는 청록색 행성이에요. 태양을 한 바퀴 도는 데 84년이 걸려요.",
  neptune: "태양에서 가장 먼 행성이에요. 바람이 아주 세게 부는 푸른 행성이에요.",
};

/** 목성·토성 같은 가스 행성의 가로 줄무늬 (캔버스로 그린다). 레슨을 다시 열어도 새로 만들지 않게 담아 둔다 */
const bands = new Map();
function bandTexture(base, seed) {
  if (bands.has(base)) return bands.get(base);
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const color = new THREE.Color(base);
  let s = seed;
  for (let y = 0; y < 256; y += 8) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const shade = 0.78 + ((s >>> 8) % 1000) / 2800;
    ctx.fillStyle = `#${color.clone().multiplyScalar(shade).getHexString()}`;
    ctx.fillRect(0, y, 64, 8);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  bands.set(base, texture);
  return texture;
}

export function createScene({ canvas, overlay, complete }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 600);
  const controls = createOrbitControls(camera, canvas, { minDistance: 6, maxDistance: 90 });
  const framing = {
    direction: new THREE.Vector3(0, 1, 0.95).normalize(),
    wideTargetX: 0,
    narrowTargetX: 0,
    wideDistance: 40,
    narrowDistance: 34, // 좁은 화면은 고른 행성 쪽을 따라간다
    targetY: 0,
    narrowTargetY: 5, // 좁은 화면은 태양계를 조금 아래로 내려 오른쪽 위 정보판과 덜 겹치게
  };

  scene.add(createStars(29, 2200));
  scene.add(new THREE.AmbientLight(0x8899cc, 0.25));
  scene.add(new THREE.PointLight(0xfff1cf, 3.2, 0, 0));

  const sun = createSun(SUN_RADIUS);
  sun.mesh.userData.body = {
    id: "sun",
    title: "☀️ 태양",
    text: "태양계의 한가운데에서 스스로 빛과 열을 내는 별이에요. 지름이 지구의 약 109배예요.",
  };
  scene.add(sun.group);

  const orbitMaterial = new THREE.MeshBasicMaterial({ color: 0xbcd4ff, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false });
  const planets = PLANETS.map((p, i) => {
    const radius = shownRadius(p.size);
    const distance = shownDistance(p.distance);
    const material =
      p.id === "earth"
        ? new THREE.MeshStandardMaterial({ map: loadTexture("earth-day.webp"), roughness: 0.9 })
        : new THREE.MeshStandardMaterial({
            color: p.size > 3 ? 0xffffff : p.color,
            map: p.size > 3 ? bandTexture(p.color, i + 3) : null,
            roughness: 0.85,
          });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 32), material);
    mesh.userData.body = { id: p.id, title: `🪐 ${p.name}`, text: FACTS[p.id] };
    if (p.id === "saturn") {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(radius * 1.3, radius * 1.75, 64),
        new THREE.MeshBasicMaterial({ color: 0xd8c690, transparent: true, opacity: 0.7, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2 + 0.45;
      mesh.add(ring);
    }
    const touch = addTouchTarget(mesh, Math.max(radius * 1.6, 0.9));
    const orbit = new THREE.Mesh(new THREE.RingGeometry(distance - 0.03, distance + 0.03, 160), orbitMaterial);
    orbit.rotation.x = -Math.PI / 2;
    scene.add(mesh, orbit);
    // 처음 자리는 행성마다 다르게 흩어 놓는다
    return { ...p, mesh, touch, radius, orbitRadius: distance, angle: i * 2.1, label: createLabel(overlay, p.name, "season") };
  });

  // 고른 행성을 두르는 노란 고리
  const marker = new THREE.Mesh(
    new THREE.RingGeometry(1, 1.12, 64),
    new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })
  );
  marker.rotation.x = -Math.PI / 2;
  scene.add(marker);

  /* ---- 정보판: 지구와 크기 비교 (실제 비율) ---- */
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">🔭 지구와 비교하기</p>
    <svg class="gauge" viewBox="0 0 200 100" role="img" aria-label="지구와 고른 행성의 크기 비교">
      <rect width="200" height="100" fill="#0d1436"/>
      <circle class="cmp__earth" cy="50" fill="#4f8fe0"/>
      <circle class="cmp__planet" cy="50"/>
      <text class="cmp__earth-name" y="96" text-anchor="middle" font-size="10" fill="#e8f0ff">지구</text>
      <text class="cmp__planet-name" y="96" text-anchor="middle" font-size="10" fill="#e8f0ff"></text>
    </svg>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const $ = (s) => hud.querySelector(s);
  const hudValue = $(".hud__value");
  const hudSub = $(".hud__sub");

  function showCompare(p) {
    // 큰 쪽을 반지름 40 에 맞춘다
    const big = Math.max(p.size, 1);
    const earthR = (40 / big) * 1;
    const planetR = (40 / big) * p.size;
    const earthX = 8 + Math.max(earthR, 4);
    const planetX = Math.min(earthX + Math.max(earthR, 4) + 10 + planetR, 196 - planetR);
    $(".cmp__earth").setAttribute("cx", earthX.toFixed(1));
    $(".cmp__earth").setAttribute("r", Math.max(earthR, 1.2).toFixed(1));
    $(".cmp__earth-name").setAttribute("x", earthX.toFixed(1));
    $(".cmp__planet").setAttribute("cx", planetX.toFixed(1));
    $(".cmp__planet").setAttribute("r", Math.max(planetR, 1.2).toFixed(1));
    $(".cmp__planet").setAttribute("fill", `#${new THREE.Color(p.color).getHexString()}`);
    $(".cmp__planet-name").setAttribute("x", planetX.toFixed(1));
    $(".cmp__planet-name").textContent = p.name;
    const times = (n) => (n === 1 ? "지구와 같아요" : n > 1 ? `지구의 ${n}배` : `지구의 ${n}배 (더 작아요)`);
    hudValue.textContent = p.id === "earth" ? "지구 · 우리가 사는 행성" : `${p.name} · 지름이 ${times(p.size)}`;
    hudSub.textContent =
      p.id === "earth"
        ? "태양까지 거리를 1로 두고 견줘요"
        : `태양까지 거리는 지구의 ${p.distance}배, 한 바퀴에 ${p.year < 1 ? `${Math.round(p.year * 365)}일` : `${p.year}년`}`;
    hud.dataset.time = p.size > 5 ? "sunset" : "day";
  }

  const follow = new THREE.Vector3();
  const followBase = new THREE.Vector3();
  const anchor = new THREE.Vector3();
  let narrow = false;
  let selected = -1;

  return {
    scene,
    camera,
    controls,
    pickTargets: [sun.mesh, ...planets.map((p) => p.touch)],

    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      applyResponsiveFraming(camera, controls, width, height, framing);
      followBase.copy(controls.target);
      narrow = width / height < 0.85;
    },

    update(dt, state) {
      const index = Math.round(state.slider);
      if (index !== selected) {
        selected = index;
        showCompare(planets[index]);
        planets.forEach((p, i) => {
          p.label.el.classList.toggle("label--season", i !== selected);
          p.label.el.classList.toggle("label--day", i === selected);
        });
        const id = planets[index].id;
        if (id === "jupiter") complete("biggest");
        if (id === "venus") complete("twin");
        if (id === "neptune") complete("farthest");
      }

      if (!state.paused) {
        for (const p of planets) {
          p.angle += ((dt * state.speed) / (EARTH_YEAR_SECONDS * p.year)) * Math.PI * 2;
          p.mesh.rotation.y += dt * state.speed * 0.8;
        }
      }
      for (const p of planets) p.mesh.position.set(Math.cos(p.angle) * p.orbitRadius, 0, -Math.sin(p.angle) * p.orbitRadius);

      const chosen = planets[selected];
      marker.position.copy(chosen.mesh.position);
      marker.scale.setScalar(chosen.radius * 1.9 + 0.35);

      // 좁은 화면: 태양계 전체가 들어가지 않으므로 고른 행성 쪽으로 화면을 옮긴다 (돌려 본 각도는 그대로)
      if (narrow) {
        follow.copy(chosen.mesh.position).multiplyScalar(0.55).sub(followBase);
        follow.y = 0;
        follow.multiplyScalar(dt === 0 ? 1 : Math.min(1, dt * 2.5));
        followBase.add(follow);
        controls.target.add(follow);
        camera.position.add(follow);
      }
      controls.update();

      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const zoomedOut = isZoomedOut(controls, 1.5);
      for (const [i, p] of planets.entries()) {
        anchor.copy(p.mesh.position);
        // 이름표는 행성 바로 위에. 고른 행성과 큰 행성만 늘 보이고, 나머지는 줌 아웃하면 숨긴다
        const show = i === selected || (!zoomedOut && p.size > 3) || (!zoomedOut && !narrow);
        p.label.place(anchor, camera, width, height, show, -(projectedRadius(anchor, p.radius, camera, height) + 14));
      }
    },
  };
}
