import * as THREE from "three";
import { createLabel, createOrbitControls } from "../../../shared/three/stage.js";
import { describeHour, starAltAz } from "../../../shared/astro.js";

const R = 50; // 하늘 둥근 지붕 반지름
const LOOK_ALT = 29; // 바라보는 높이(도): 북극성(37.5도)과 지평선이 함께 보이게
const BACKGROUND_STARS = 420;
const HOURS_PER_SECOND = 0.4; // '보통' 속도에서 1초에 24분
// 1월 중순 서울: 밤 9시의 항성시가 약 4.8시. 시간이 1시간 흐르면 항성시도 약 1시간 늘어난다
const lstAt = (hour) => 4.8 + (hour - 21) * 1.0027;

// 실제 별 자료 (적경 시, 적위 도)
const POLARIS = { ra: 2.53, dec: 89.26 };
const DIPPER = [
  { ra: 11.062, dec: 61.75 }, // 두베 (국자 끝)
  { ra: 11.031, dec: 56.38 }, // 메라크 (국자 끝)
  { ra: 11.897, dec: 53.69 },
  { ra: 12.257, dec: 57.03 },
  { ra: 12.9, dec: 55.96 },
  { ra: 13.399, dec: 54.93 },
  { ra: 13.792, dec: 49.31 },
];
const DIPPER_LINES = [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]];
const CASSIOPEIA = [
  { ra: 0.153, dec: 59.15 },
  { ra: 0.675, dec: 56.54 },
  { ra: 0.945, dec: 60.72 }, // 가운데 별
  { ra: 1.43, dec: 60.24 },
  { ra: 1.906, dec: 63.67 },
];
const CASSIOPEIA_LINES = [[0, 1], [1, 2], [2, 3], [3, 4]];

/** 높이·방위(도) → 하늘 지붕 위 점. 북쪽이 -z, 동쪽이 +x (북쪽을 보면 동쪽이 오른쪽) */
function skyPoint(alt, az, out, radius = R) {
  const a = THREE.MathUtils.degToRad(alt);
  const z = THREE.MathUtils.degToRad(az);
  return out.set(Math.sin(z) * Math.cos(a), Math.sin(a), -Math.cos(z) * Math.cos(a)).multiplyScalar(radius);
}

function dotTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.9)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

export function createScene({ canvas, overlay, complete, signal }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070d2a);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
  // 하늘은 제자리에서 올려다보는 장면이라 돌리기·확대는 끈다 (누르기는 그대로 된다)
  const controls = createOrbitControls(camera, canvas, { minDistance: 0.1, maxDistance: 1 });
  controls.enabled = false;
  const look = skyPoint(LOOK_ALT, 0, new THREE.Vector3(), 1);
  controls.target.copy(look);

  const dot = dotTexture();
  signal.addEventListener("abort", () => dot.dispose());
  const starMaterial = (size, color) =>
    new THREE.PointsMaterial({ size, sizeAttenuation: false, map: dot, color, transparent: true, depthWrite: false });

  /* ---- 별 ---- */
  const random = (() => {
    let s = 77;
    return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  })();
  const background = Array.from({ length: BACKGROUND_STARS }, () => ({ ra: random() * 24, dec: Math.asin(random() * 2 - 1) * (180 / Math.PI) }));
  const makePoints = (stars, size, color) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(stars.length * 3), 3));
    const points = new THREE.Points(geometry, starMaterial(size, color));
    points.frustumCulled = false;
    scene.add(points);
    return { stars, points, position: geometry.attributes.position };
  };
  const groups = [
    makePoints(background, 2.6, 0xc8d4ff),
    makePoints(DIPPER, 9, 0xfff6e0),
    makePoints(CASSIOPEIA, 9, 0xfff6e0),
    makePoints([POLARIS], 11, 0xfff2c0),
  ];

  const lineMaterial = new THREE.LineBasicMaterial({ color: 0x8fb0ff, transparent: true, opacity: 0.35 });
  const makeLines = (pairs) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pairs.length * 6), 3));
    const lines = new THREE.LineSegments(geometry, lineMaterial);
    lines.frustumCulled = false;
    scene.add(lines);
    return { pairs, position: geometry.attributes.position };
  };
  const dipperLines = makeLines(DIPPER_LINES);
  const cassLines = makeLines(CASSIOPEIA_LINES);

  // 북극성을 찾는 길잡이 점선 (별자리를 찾으면 나타난다)
  const guideMaterial = new THREE.LineDashedMaterial({ color: 0xffd34d, dashSize: 1, gapSize: 0.7, transparent: true, opacity: 0.9 });
  const makeGuide = () => {
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(1, 0, 0)]), guideMaterial);
    line.visible = false;
    line.frustumCulled = false;
    scene.add(line);
    return line;
  };
  const guides = { dipper: makeGuide(), cassiopeia: makeGuide() };

  // 누르기 쉬운 보이지 않는 공 (별자리마다 별 위에)
  const touch = (body, count, radius) =>
    Array.from({ length: count }, () => {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 8, 6), new THREE.MeshBasicMaterial());
      mesh.visible = false;
      mesh.userData.body = body;
      scene.add(mesh);
      return mesh;
    });
  const bodies = {
    dipper: { id: "dipper", title: "🥄 북두칠성", text: "국자 모양으로 늘어선 일곱 개의 밝은 별이에요. 국자 끝 두 별을 이은 거리의 5배만큼 늘이면 북극성이 있어요." },
    cassiopeia: { id: "cassiopeia", title: "👑 카시오페이아자리", text: "W(또는 M) 모양의 별자리예요. 북극성을 사이에 두고 북두칠성 반대편에 있어서, 북두칠성이 낮게 있을 때 북극성을 찾기 좋아요." },
    polaris: { id: "polaris", title: "⭐ 북극성", text: "언제나 북쪽 하늘에 있는 별이에요. 다른 별들이 이 별을 가운데 두고 도는 것처럼 보여요. 북극성이 있는 쪽이 북쪽이에요." },
  };
  const touches = {
    dipper: touch(bodies.dipper, DIPPER.length, 2.6),
    cassiopeia: touch(bodies.cassiopeia, CASSIOPEIA.length, 2.6),
    polaris: touch(bodies.polaris, 1, 3.2),
  };

  /* ---- 땅: 지평선 아래를 어두운 언덕으로 ---- */
  const ground = new THREE.Mesh(
    new THREE.SphereGeometry(R * 0.9, 48, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x04070f, side: THREE.BackSide })
  );
  scene.add(ground);
  const hills = new THREE.Shape();
  hills.moveTo(-60, -10);
  for (let x = -60; x <= 60; x += 6) hills.lineTo(x, 1.2 + Math.sin(x * 0.21) * 1.1 + Math.sin(x * 0.07) * 1.6);
  hills.lineTo(60, -10);
  const hillMesh = new THREE.Mesh(new THREE.ShapeGeometry(hills), new THREE.MeshBasicMaterial({ color: 0x060a16 }));
  hillMesh.position.z = -R * 0.85;
  scene.add(hillMesh);

  /* ---- 화면 위 글씨 ---- */
  const labels = {
    north: createLabel(overlay, "북쪽", "pole"),
    dipper: createLabel(overlay, "북두칠성", "season"),
    cassiopeia: createLabel(overlay, "카시오페이아", "season"),
    polaris: createLabel(overlay, "북극성", "day"),
  };
  const found = new Set();
  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place">🌌 1월 서울, 북쪽 하늘</p>
    <p class="hud__value"></p>
    <p class="hud__sub">국자 모양과 W 모양 별자리를 찾아 보세요</p>`;
  overlay.append(hud);
  const hudValue = hud.querySelector(".hud__value");
  const hudSub = hud.querySelector(".hud__sub");
  const SUBS = {
    dipper: "국자 끝 두 별을 이어 5배 늘이면 북극성!",
    cassiopeia: "W의 가운데 별에서 길을 따라가면 북극성!",
    polaris: "별들은 북극성을 가운데 두고 돌아요",
  };

  // 별자리를 누르면 이름표와 길잡이 선을 켠다 (설명 카드·미션은 공통 화면이 맡는다)
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let down = null;
  canvas.addEventListener("pointerdown", (event) => (down = { x: event.clientX, y: event.clientY }), { signal });
  canvas.addEventListener(
    "pointerup",
    (event) => {
      if (!down || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 8) return;
      const rect = canvas.getBoundingClientRect();
      pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      const id = raycaster.intersectObjects(Object.values(touches).flat(), false)[0]?.object.userData.body.id;
      if (id && !found.has(id)) {
        found.add(id);
        hudSub.textContent = SUBS[id];
      }
    },
    { signal }
  );

  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();
  let hour = 21;
  let shownHour = null;

  function place(group, lst) {
    group.stars.forEach((star, i) => {
      const { alt, az } = starAltAz(star.ra, star.dec, lst);
      skyPoint(alt, az, tmp);
      group.position.setXYZ(i, tmp.x, tmp.y, tmp.z);
    });
    group.position.needsUpdate = true;
  }
  const at = (group, i, out) => out.fromBufferAttribute(group.position, i);
  function placeLines(lines, group) {
    lines.pairs.forEach(([a, b], i) => {
      at(group, a, tmp);
      at(group, b, tmp2);
      lines.position.setXYZ(i * 2, tmp.x, tmp.y, tmp.z);
      lines.position.setXYZ(i * 2 + 1, tmp2.x, tmp2.y, tmp2.z);
    });
    lines.position.needsUpdate = true;
  }
  /** from 에서 북극성까지 잇는 점선 */
  function placeGuide(line, from) {
    at(groups[3], 0, tmp2);
    line.geometry.setFromPoints([from, tmp2]);
    line.computeLineDistances();
  }

  return {
    scene,
    camera,
    controls,
    pickTargets: [...touches.dipper, ...touches.cassiopeia, ...touches.polaris],

    resize(width, height) {
      camera.aspect = width / height;
      // 좁은 화면에서도 북두칠성과 카시오페이아가 양옆에 다 들어오게 가로로 약 80도를 본다
      const halfWide = THREE.MathUtils.degToRad(40);
      const half = Math.max(Math.atan(Math.tan(halfWide) / camera.aspect), THREE.MathUtils.degToRad(30));
      camera.fov = THREE.MathUtils.radToDeg(half * 2);
      // 세로로 긴 화면은 위아래로 많이 보이므로, 땅이 화면 아래 끝에만 걸리도록 시선을 올린다
      skyPoint(Math.max(LOOK_ALT, THREE.MathUtils.radToDeg(half) - 4), 0, look, 1);
      controls.target.copy(look);
      camera.position.set(0, 0, 0);
      camera.lookAt(look);
      camera.updateProjectionMatrix();
      controls.framedDistance = 1;
    },

    update(dt, state) {
      if (state.paused) hour = state.slider;
      else {
        hour += dt * HOURS_PER_SECOND * state.speed;
        if (hour > 26) hour = 19; // 새벽 2시가 넘으면 북두칠성이 화면 위로 벗어난다
        state.slider = Math.round(hour * 2) / 2;
      }
      const lst = lstAt(hour);
      groups.forEach((group) => place(group, lst));
      placeLines(dipperLines, groups[1]);
      placeLines(cassLines, groups[2]);
      Object.entries({ dipper: groups[1], cassiopeia: groups[2], polaris: groups[3] }).forEach(([id, group]) =>
        touches[id].forEach((mesh, i) => at(group, i, mesh.position))
      );

      // 길잡이: 북두칠성은 국자 끝(메라크→두베) 방향, 카시오페이아는 가운데 별에서
      guides.dipper.visible = found.has("dipper");
      if (guides.dipper.visible) placeGuide(guides.dipper, at(groups[1], 1, new THREE.Vector3()));
      guides.cassiopeia.visible = found.has("cassiopeia");
      if (guides.cassiopeia.visible) placeGuide(guides.cassiopeia, at(groups[2], 2, new THREE.Vector3()));

      if (state.slider !== shownHour) {
        shownHour = state.slider;
        hudValue.textContent = `${describeHour(state.slider % 24)}${state.slider % 1 ? " 30분" : ""}`;
      }

      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      skyPoint(7, 0, tmp);
      labels.north.place(tmp, camera, width, height);
      const centroid = (group) => {
        tmp.set(0, 0, 0);
        for (let i = 0; i < group.stars.length; i += 1) tmp.add(at(group, i, tmp2));
        return tmp.divideScalar(group.stars.length);
      };
      labels.dipper.place(centroid(groups[1]), camera, width, height, found.has("dipper"), -28);
      labels.cassiopeia.place(centroid(groups[2]), camera, width, height, found.has("cassiopeia"), -28);
      labels.polaris.place(at(groups[3], 0, tmp), camera, width, height, found.has("polaris"), -24);
    },
  };
}
