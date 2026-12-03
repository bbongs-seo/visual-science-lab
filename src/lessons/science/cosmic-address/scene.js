import * as THREE from "three";
import { applyResponsiveFraming, createLabel, createOrbitControls } from "../../../shared/three/stage.js";
import { createEarth, createMoon, createPin, createStars, createSun, latLonToVector3 } from "../../../shared/three/space.js";
import { ADDRESS } from "../../../shared/cosmos.js";

const ZOOM = 7; // 한 단계 넘어갈 때 보여 주는 확대 배율 (실제는 수천~수만 배)
const TRANSITION = 1.4; // 넘어가는 데 걸리는 시간(초)
const KOREA = { lat: 36.5, lon: 127.8 };

/** 은하: 나선 팔에 점을 흩뿌린다 */
function galaxyPoints({ count, radius, arms, twist, seed, warm = 0.12 }) {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const c = new THREE.Color();
  let s = seed;
  const rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < count; i += 1) {
    const bulge = rand() < 0.18;
    const r = bulge ? rand() * radius * 0.18 : radius * (0.12 + 0.88 * rand() ** 0.8);
    const arm = Math.floor(rand() * arms) * ((Math.PI * 2) / arms);
    const a = arm + (r / radius) * twist + (rand() - 0.5) * (bulge ? Math.PI * 2 : 0.55);
    pos.set([Math.cos(a) * r, (rand() - 0.5) * radius * (bulge ? 0.12 : 0.04), Math.sin(a) * r], i * 3);
    c.setHSL(bulge ? warm : 0.6 - 0.1 * rand(), 0.55, bulge ? 0.75 : 0.7 + 0.2 * rand()).toArray(col, i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return new THREE.Points(geometry, new THREE.PointsMaterial({ size: radius * 0.018, vertexColors: true, transparent: true, depthWrite: false }));
}

const ring = (radius, opacity = 0.25) => {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(radius - 0.01, radius + 0.01, 128),
    new THREE.MeshBasicMaterial({ color: 0xbcd4ff, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
};

const touch = (radius, body) => {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 8), new THREE.MeshBasicMaterial());
  mesh.visible = false;
  mesh.userData.body = body;
  return mesh;
};

export function createScene({ canvas, overlay, complete }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 400);
  const controls = createOrbitControls(camera, canvas, { minDistance: 4, maxDistance: 30 });
  const framing = {
    direction: new THREE.Vector3(0, 0.5, 1).normalize(),
    wideTargetX: 0,
    narrowTargetX: 0,
    wideDistance: 11,
    narrowDistance: 17,
    targetY: 0,
    narrowTargetY: 1.2,
  };
  scene.add(createStars(31, 2000));
  scene.add(new THREE.HemisphereLight(0xffffff, 0x202840, 0.8));
  const key = new THREE.DirectionalLight(0xffffff, 1.4);
  key.position.set(-3, 5, 6);
  scene.add(key);
  const toCamera = framing.direction.clone();

  /* ---- 단계마다 장면 하나. here = 앞 단계가 이 장면 속 어디에 들어 있는지 ---- */
  const levels = ADDRESS.map(() => ({ group: new THREE.Group(), here: new THREE.Vector3(), touches: [], labels: [] }));
  const label = (level, text, position, modifier = "season") => levels[level].labels.push({ label: createLabel(overlay, text, modifier), position });

  // 0. 대한민국: 지구를 가까이, 우리나라가 앞을 보게
  {
    const earth = createEarth(3, toCamera);
    const korea = latLonToVector3(KOREA.lat, KOREA.lon, 1).normalize();
    earth.mesh.quaternion.setFromUnitVectors(korea, toCamera);
    const pin = createPin(latLonToVector3(KOREA.lat, KOREA.lon, 3), { height: 0.35 });
    earth.mesh.add(pin);
    const home = touch(0.6, { id: "home", title: "🏠 우리 집, 대한민국", text: "우리 우주 주소의 첫 줄이에요. 대한민국은 지구의 북반구, 아시아 대륙 동쪽 끝에 있어요." });
    home.position.copy(latLonToVector3(KOREA.lat, KOREA.lon, 3.1));
    earth.mesh.add(home);
    levels[0].group.add(earth.mesh, earth.atmosphere);
    levels[0].touches.push(home);
    levels[0].korea = home;
    label(0, "우리 집 · 대한민국", () => home.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.7, 0)), "day");
  }
  // 1. 지구와 달
  {
    const earth = createEarth(0.9, toCamera);
    const moon = createMoon(0.25);
    moon.position.set(3.4, 0, -1.2);
    levels[1].group.add(earth.mesh, earth.atmosphere, moon, ring(3.6));
    levels[1].touches.push(touch(1, { id: "earth", title: "🌏 지구", text: "지름이 약 1만 3천 km인 둥근 행성이에요. 달이 지구 둘레를 약 한 달에 한 번 돌아요." }));
    label(1, "지구", () => new THREE.Vector3(0, 1.3, 0), "day");
    label(1, "달", () => moon.position.clone().add(new THREE.Vector3(0, 0.55, 0)));
  }
  // 2. 태양계: 지구는 세 번째 궤도 위
  {
    const sun = createSun(0.55);
    levels[2].group.add(sun.group);
    const radii = [0.9, 1.3, 1.7, 2.1, 2.8, 3.4, 3.9, 4.3];
    const colors = [0x9c9690, 0xe8c27a, 0x4f8fe0, 0xc8553a, 0xd9b48a, 0xe6d29a, 0x9fe0e8, 0x4a6fe0];
    radii.forEach((r, i) => {
      const a = i === 2 ? 0.45 : i * 1.9 + 0.6; // 지구는 태양 앞 오른쪽에 두어 이름표가 겹치지 않게
      const planet = new THREE.Mesh(new THREE.SphereGeometry(i === 4 || i === 5 ? 0.16 : 0.08, 16, 12), new THREE.MeshStandardMaterial({ color: colors[i] }));
      planet.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      levels[2].group.add(ring(r, 0.18), planet);
      if (i === 2) levels[2].here.copy(planet.position);
    });
    const earthTouch = touch(0.5, { id: "solar-earth", title: "🌏 세 번째 행성, 지구", text: "태양에서 세 번째로 가까운 행성이에요. 태양 둘레를 1년에 한 바퀴 돌아요." });
    earthTouch.position.copy(levels[2].here);
    levels[2].touches.push(earthTouch);
    label(2, "지구는 여기", () => levels[2].here.clone().add(new THREE.Vector3(0, 0.45, 0)), "day");
    label(2, "태양", () => new THREE.Vector3(0, 0.95, 0));
  }
  // 3. 이웃 별들: 가운데 태양과 둘레 별들 (5광년·10광년 원)
  {
    const sun = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffd34d }));
    levels[3].group.add(sun, ring(2, 0.2), ring(4, 0.15));
    const stars = [
      ["알파 센타우리", 1.7, 0.6, 0xfff0c0],
      ["바너드별", 2.4, 2.3, 0xff8a5a],
      ["시리우스", 3.5, 4.1, 0xdfefff],
      ["", 3.1, 5.2, 0xffffff],
      ["", 3.8, 1.5, 0xffd0a0],
      ["", 2.9, 3.4, 0xff9a7a],
      ["", 3.9, 2.8, 0xcfe0ff],
    ];
    for (const [name, r, a, color] of stars) {
      const star = new THREE.Mesh(new THREE.SphereGeometry(name ? 0.11 : 0.07, 12, 8), new THREE.MeshBasicMaterial({ color }));
      star.position.set(Math.cos(a) * r, (Math.sin(a * 3) * 0.4), Math.sin(a) * r);
      levels[3].group.add(star);
      if (name) label(3, name, () => star.position.clone().add(new THREE.Vector3(0, 0.4, 0)), "low");
    }
    levels[3].touches.push(touch(0.5, { id: "sun-star", title: "☀️ 별 하나, 태양", text: "태양도 밤하늘의 별과 같은 별이에요. 가장 가까운 이웃 별(알파 센타우리)까지 빛으로 4년이 넘게 걸려요." }));
    label(3, "태양", () => new THREE.Vector3(0, 0.45, 0), "day");
  }
  // 4. 우리 은하: 태양은 바깥쪽 팔에
  {
    const galaxy = galaxyPoints({ count: 6000, radius: 4.4, arms: 4, twist: 4.2, seed: 5 });
    levels[4].group.add(galaxy);
    levels[4].here.set(2.35, 0, 1.0);
    const marker = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.22, 32), new THREE.MeshBasicMaterial({ color: 0xffd34d, side: THREE.DoubleSide }));
    marker.rotation.x = -Math.PI / 2;
    marker.position.copy(levels[4].here);
    levels[4].group.add(marker);
    const sunTouch = touch(0.6, { id: "milkyway-sun", title: "☀️ 태양은 여기", text: "태양은 우리 은하 한가운데에서 빛으로 약 2만 6천 년 떨어진 바깥쪽 팔에 있어요. 우리 은하에는 별이 수천억 개 있어요." });
    sunTouch.position.copy(levels[4].here);
    levels[4].touches.push(sunTouch);
    label(4, "태양은 여기!", () => levels[4].here.clone().add(new THREE.Vector3(0, 0.5, 0)), "day");
    label(4, "우리 은하 중심", () => new THREE.Vector3(0, 0.6, 0));
  }
  // 5. 국부 은하군
  {
    const milky = galaxyPoints({ count: 1600, radius: 0.9, arms: 4, twist: 4.2, seed: 5 });
    milky.position.set(-1.6, 0, 0.6);
    const andromeda = galaxyPoints({ count: 2600, radius: 1.5, arms: 2, twist: 5, seed: 11 });
    andromeda.position.set(2, 0.4, -0.8);
    andromeda.rotation.set(0.8, 0, 0.5);
    const triangulum = galaxyPoints({ count: 700, radius: 0.55, arms: 2, twist: 4, seed: 17 });
    triangulum.position.set(2.6, -0.7, 1.6);
    levels[5].group.add(milky, andromeda, triangulum);
    levels[5].here.copy(milky.position);
    const andromedaTouch = touch(1.4, { id: "andromeda", title: "🌌 안드로메다 은하", text: "우리 은하의 큰 이웃 은하예요. 빛으로 약 250만 년 떨어져 있고, 아주 먼 훗날 우리 은하와 만나 합쳐질 거예요." });
    andromedaTouch.position.copy(andromeda.position);
    levels[5].touches.push(andromedaTouch);
    label(5, "우리 은하", () => milky.position.clone().add(new THREE.Vector3(0, 0.6, 0)), "day");
    label(5, "안드로메다 은하", () => andromeda.position.clone().add(new THREE.Vector3(0, 1, 0)));
    label(5, "삼각형자리 은하", () => triangulum.position.clone().add(new THREE.Vector3(0, 0.5, 0)), "low");
  }

  // 투명도를 바꿀 수 있게 재질을 기억해 둔다
  levels.forEach((level) => {
    level.materials = [];
    level.group.traverse((o) => {
      if (!o.material || !o.visible) return;
      o.material.transparent = true;
      level.materials.push([o.material, o.material.opacity]);
    });
    level.group.visible = false;
    scene.add(level.group);
  });
  const setOpacity = (level, k) => {
    level.group.visible = k > 0.01;
    level.materials.forEach(([m, base]) => (m.opacity = base * k));
  };

  /* ---- 정보판 ---- */
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">🏠 우리 우주 주소</p>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>
    <p class="hud__sub address"></p>`;
  overlay.append(hud);
  const hudValue = hud.querySelector(".hud__value");
  const hudSub = hud.querySelector(".hud__sub");
  const hudAddress = hud.querySelector(".address");

  const pickTargets = [];
  let current = 0; // 지금 보이는(또는 떠나는) 단계
  let move = null; // { from, to, e }
  const anchor = new THREE.Vector3();

  function settle(index) {
    current = index;
    move = null;
    levels.forEach((level, i) => {
      level.group.position.set(0, 0, 0);
      level.group.scale.setScalar(1);
      setOpacity(level, i === index ? 1 : 0);
    });
    pickTargets.splice(0, pickTargets.length, ...levels[index].touches); // 숨은 단계의 물체는 눌리지 않게
    const a = ADDRESS[index];
    hudValue.textContent = a.name;
    hudSub.textContent = a.size;
    hudAddress.textContent = ADDRESS.slice(0, index + 1)
      .map((x) => x.name)
      .reverse()
      .join(" › ");
    hud.dataset.time = index >= 4 ? "sunset" : "day";
    if (a.id === "milkyway") complete("milkyway");
    if (a.id === "localgroup") complete("localgroup");
  }
  settle(0);

  /** 넘어가는 중: 바깥 단계는 ZOOM 배 크기에서 1배로, 안쪽 단계는 바깥 단계의 here 로 줄어든다 */
  function place(e) {
    const outer = levels[Math.max(move.from, move.to)];
    const inner = levels[Math.min(move.from, move.to)];
    const ease = e * e * (3 - 2 * e);
    const s = THREE.MathUtils.lerp(ZOOM, 1, ease);
    outer.group.scale.setScalar(s);
    outer.group.position.copy(outer.here).multiplyScalar(-s).addScaledVector(outer.here, ease);
    inner.group.scale.setScalar(THREE.MathUtils.lerp(1, 1 / ZOOM, ease));
    inner.group.position.copy(outer.here).multiplyScalar(ease);
    setOpacity(inner, 1 - THREE.MathUtils.smoothstep(ease, 0.35, 0.95));
    setOpacity(outer, THREE.MathUtils.smoothstep(ease, 0.05, 0.6));
  }

  return {
    scene,
    camera,
    controls,
    pickTargets,

    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      applyResponsiveFraming(camera, controls, width, height, framing);
    },

    update(dt, state) {
      const target = Math.round(state.slider);
      if (!move && target !== current) {
        move = { from: current, to: current + Math.sign(target - current), t: 0 };
        pickTargets.length = 0;
      }
      if (move) {
        move.t = Math.min(move.t + dt / TRANSITION, 1);
        const outward = move.to > move.from;
        place(outward ? move.t : 1 - move.t);
        if (move.t >= 1) settle(move.to); // 여러 단계를 한 번에 옮겼으면 다음 프레임에 이어서 간다
      }
      controls.update();

      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      levels.forEach((level, i) =>
        level.labels.forEach(({ label: l, position }) => {
          l.place(i === current && !move ? position() : anchor.set(0, -999, 0), camera, width, height, i === current && !move);
        })
      );
    },
  };
}
