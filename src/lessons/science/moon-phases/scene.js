import * as THREE from "three";
import {
  addTouchTarget,
  applyResponsiveFraming,
  createLabel,
  createOrbitControls,
  isZoomedOut,
  projectedRadius,
} from "../../../shared/three/stage.js";
import { createEarth, createMoon, createStars, createSun, SCALE } from "../../../shared/three/space.js";
import { lunarDayToPhase, moonPhaseName, moonPhasePath, phaseToLunarDay } from "../../../shared/astro.js";

const MOON_ORBIT_SPEED = 12; // '보통' 속도에서 초당 도는 각(도): 30초에 한 달
const EARTH_SPIN = 0.3;
const ORBIT = SCALE.moonDistance;
const MOON_RADIUS = SCALE.moonRadius * 1.5; // 밝은 반쪽이 보이게 조금 크게 (설명에 적어 둠)
const UP = new THREE.Vector3(0, 1, 0);

const SKY_SVG = `
  <svg class="gauge" viewBox="0 0 200 104" role="img" aria-label="지구에서 올려다본 달 모양">
    <rect width="200" height="104" fill="#0d1436"/>
    <circle cx="24" cy="20" r="1.2" fill="#fff" opacity="0.8"/>
    <circle cx="170" cy="30" r="1" fill="#fff" opacity="0.6"/>
    <circle cx="150" cy="86" r="1.3" fill="#fff" opacity="0.7"/>
    <circle cx="40" cy="80" r="0.9" fill="#fff" opacity="0.6"/>
    <circle cx="100" cy="52" r="38" fill="#262b48"/>
    <path class="phase__lit" fill="#f3ecd2"/>
  </svg>`;

function describe(day, phase) {
  const d = Math.round(day);
  const name = moonPhaseName(phase);
  if (name === "삭") return [`삭 · 음력 ${d}일`, "달이 해 쪽에 있어 밝은 면이 안 보여요"];
  if (d === 7 || d === 8) return [`상현달 · 음력 ${d}일`, "오른쪽 반이 밝아요"];
  if (d >= 14 && d <= 16) return [`보름달 · 음력 ${d}일`, "둥근 얼굴이 모두 밝아요 (추석 달!)"];
  if (d === 22 || d === 23) return [`하현달 · 음력 ${d}일`, "왼쪽 반이 밝아요"];
  const waxing = phase < 180;
  if (name === "보름달") return [`${name} · 음력 ${d}일`, waxing ? "거의 둥글어요. 곧 보름이에요" : "보름이 지나 왼쪽만 남기 시작해요"];
  return [`${name} · 음력 ${d}일`, waxing ? "오른쪽부터 점점 차올라요" : "왼쪽만 남으며 점점 줄어요"];
}

export function createScene({ canvas, overlay, complete }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 400);
  const controls = createOrbitControls(camera, canvas, { minDistance: 6, maxDistance: 40 });
  const framing = {
    direction: new THREE.Vector3(0, 1, 0.62).normalize(), // 거의 위에서 내려다본다
    wideTargetX: -1.2,
    narrowTargetX: 0,
    wideDistance: 15.5,
    narrowDistance: 23,
    targetY: 0,
  };

  scene.add(createStars(43));

  /* 해·지구·달을 한 묶음으로: 넓은 화면은 해가 왼쪽, 세로 화면은 해가 위쪽에 오게 통째로 돌린다 */
  const system = new THREE.Group();
  scene.add(system);

  const sun = createSun(SCALE.sunRadius);
  sun.group.position.set(-SCALE.sunDistance, 0, 0);
  sun.mesh.userData.body = {
    id: "sun",
    title: "☀️ 태양",
    text: "태양은 스스로 빛을 내요. 그 빛이 달에 닿아 반사되어 우리 눈에 들어오면 달이 보여요.",
  };
  system.add(sun.group);

  scene.add(new THREE.HemisphereLight(0xbfd6ff, 0x0a1020, 0.08));
  const sunLight = new THREE.DirectionalLight(0xfff1cf, 3.2);
  sunLight.position.set(-20, 0, 0);
  system.add(sunLight); // target 은 원점(지구)에 그대로

  // 햇빛 화살표: 해가 화면 밖에 있어도 빛이 어느 쪽에서 오는지 보이게
  [-4, -2, 0, 2, 4].forEach((z) => {
    const arrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(-9.2, 0, z), 2.6, 0xffd34d, 0.55, 0.32);
    arrow.line.material.transparent = true;
    arrow.line.material.opacity = 0.75;
    system.add(arrow);
  });

  const light = new THREE.Vector3(-1, 0, 0);
  const earth = createEarth(SCALE.earthRadius, light);
  const earthSun = earth.mesh.material.uniforms.sunDirection.value; // 지구 낮밤 셰이더의 햇빛 방향(세계 좌표)
  earth.mesh.userData.body = {
    id: "earth",
    title: "🌏 지구",
    text: "우리는 지구에서 달을 올려다봐요. 달이 지구 둘레 어디에 있느냐에 따라 달의 밝은 쪽이 보이는 만큼이 달라져요.",
  };
  system.add(earth.mesh, earth.atmosphere);

  const orbitLine = new THREE.Mesh(
    new THREE.RingGeometry(ORBIT - 0.015, ORBIT + 0.015, 160),
    new THREE.MeshBasicMaterial({ color: 0xbcd4ff, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false })
  );
  orbitLine.rotation.x = -Math.PI / 2;
  system.add(orbitLine);

  const moon = createMoon(MOON_RADIUS);
  moon.userData.body = {
    id: "moon",
    title: "🌙 달",
    text: "달은 언제나 햇빛을 받는 절반만 밝아요. 지구 둘레를 약 29.5일에 한 바퀴 돌면서, 지구에서 보이는 밝은 부분이 날마다 바뀌어요.",
  };
  system.add(moon);
  const moonTouch = addTouchTarget(moon, 0.9);

  // 지구에서 달을 바라보는 시선 (점선)
  const sightGeometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const sight = new THREE.Line(
    sightGeometry,
    new THREE.LineDashedMaterial({ color: 0xbcd4ff, dashSize: 0.22, gapSize: 0.16, transparent: true, opacity: 0.7 })
  );
  system.add(sight);

  /* ---- 화면 위 글씨 ---- */
  const labels = {
    moon: createLabel(overlay, "", "season"),
    sun: createLabel(overlay, "햇빛", "day"),
  };
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">🔭 지구에서 본 달</p>
    ${SKY_SVG}
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const lit = hud.querySelector(".phase__lit");
  const hudValue = hud.querySelector(".hud__value");
  const hudSub = hud.querySelector(".hud__sub");
  let shown = "";

  const anchor = new THREE.Vector3();
  const sightFrom = new THREE.Vector3();
  let phase = lunarDayToPhase(3);
  let label = "";

  return {
    scene,
    camera,
    controls,
    pickTargets: [moonTouch, earth.mesh, sun.mesh],

    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      system.rotation.y = width / height < 0.85 ? -Math.PI / 2 : 0;
      system.updateMatrixWorld(true);
      earthSun.copy(light).applyQuaternion(system.quaternion);
      applyResponsiveFraming(camera, controls, width, height, framing);
    },

    update(dt, state) {
      if (state.paused) {
        phase = lunarDayToPhase(state.slider);
        const day = Math.round(state.slider);
        if (day === 7 || day === 8) complete("half");
        if (day >= 14 && day <= 16) complete("full");
        if (moonPhaseName(phase) === "삭") complete("new");
      } else {
        phase = (phase + dt * MOON_ORBIT_SPEED * state.speed) % 360;
        earth.mesh.rotation.y += dt * EARTH_SPIN * state.speed;
        earth.drift(dt * 0.001);
        state.slider = Math.min(Math.round(phaseToLunarDay(phase)), 30);
      }

      /* 달 위치: 0도 = 태양 쪽, 위에서 보면 시계 반대 방향으로 돈다 */
      const a = THREE.MathUtils.degToRad(phase);
      moon.position.set(-Math.cos(a) * ORBIT, 0, Math.sin(a) * ORBIT);
      moon.rotation.y = a; // 늘 같은 얼굴을 지구 쪽으로
      sightFrom.copy(moon.position).setLength(SCALE.earthRadius * 1.08);
      anchor.copy(moon.position).setLength(ORBIT - MOON_RADIUS * 1.3);
      sightGeometry.setFromPoints([sightFrom, anchor]);
      sight.computeLineDistances();
      controls.update();

      const day = phaseToLunarDay(phase);
      const key = `${Math.round(day)}|${phase.toFixed(1)}`;
      if (key !== shown) {
        shown = key;
        lit.setAttribute("d", moonPhasePath(phase, 100, 52, 38));
        const [value, sub] = describe(day, phase);
        hudValue.textContent = value;
        hudSub.textContent = sub;
        hud.dataset.time = moonPhaseName(phase) === "보름달" ? "sunset" : "day";
        const name = moonPhaseName(phase);
        if (name !== label) labels.moon.el.textContent = label = name;
      }

      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const showLabels = !isZoomedOut(controls);
      // 이름표는 화면에서 달 바로 위에 띄운다 (궤도 바깥에 두면 좁은 화면에서 잘린다)
      anchor.copy(moon.position).applyMatrix4(system.matrixWorld);
      labels.moon.place(anchor, camera, width, height, showLabels, -(projectedRadius(anchor, MOON_RADIUS, camera, height) + 16));
      anchor.set(-7.9, 0, 5.3).applyMatrix4(system.matrixWorld);
      labels.sun.place(anchor, camera, width, height, showLabels);
    },
  };
}
