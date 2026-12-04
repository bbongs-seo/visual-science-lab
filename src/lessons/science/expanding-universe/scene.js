import * as THREE from "three";
import { applyResponsiveFraming, createLabel, createOrbitControls, liftAbove, projectedRadius } from "../../../shared/three/stage.js";
import { createSkyDome, paintTexture, seededRandom, useStudioLight } from "../../../shared/three/look.js";
import { createStars } from "../../../shared/three/space.js";
import { lightName, recessionSpeed, seenFrom, stretchedWavelength } from "../../../shared/cosmos.js";

const MAX = 3; // 우주 크기 막대 끝 (content.slider.max)
const GROW = 0.085; // 저절로 커질 때 1초에 늘어나는 비율. 곱으로 키워 화면 속 빠르기가 지금 거리에 비례한다 (약 13초에 3배)
const HOLD = 2.4; // 가장 커진 뒤 처음 크기로 돌아가기까지(초)
const FADE = 0.7; // 처음 크기로 돌아갈 때 어두워졌다 밝아지는 시간(초). 줄어드는 모습은 보여 주지 않는다
const EOK_PER_UNIT = 1 / 1.1; // 처음 크기에서 화면 1칸 = 억 광년
const ARROW_PER_UNIT = 0.17; // 멀어지는 빠르기 화살표 길이 (화면 거리에 비례)
const EMITTED_NM = 420; // 먼 은하가 처음 내보낸 빛의 파장 (보랏빛)
const WAVES = 9; // 빛 물결 개수: 공간과 함께 늘어나므로 개수는 그대로이고 파장만 길어진다
const WAVE_SAMPLES = 220;
const BALLOON_R = 2; // 처음 풍선 반지름(화면)
const BALLOON_CM = 10; // 처음 풍선 반지름(cm)
const BALLOON_ARCS = [0.5, 1]; // 기준 스티커에서 두 스티커까지 각도(rad): 1배와 2배 거리
const PULL_TALL = 0.7; // 세로 화면에서는 우주가 커지는 만큼 카메라를 조금 물려 1·2·3배 은하가 화면에 남게
const PULL_BALLOON = 0.6; // 풍선이 커져도 화면에 다 들어오게
const UP = new THREE.Vector3(0, 1, 0);
const REDDEST = new THREE.Color(1, 0.42, 0.3);

// 우리 은하(0)와 거리가 1 : 2 : 3 인 세 은하 (1억·2억·3억 광년). 오른쪽 위 정보판을 피해 퍼지게 둔다. 나머지 은하는 씨앗으로 흩뿌린다
const KEY_GALAXIES = [
  { at: [0, 0, 0], kind: "barred", size: 0.55 },
  { at: [0.75, 0.05, 0.65], dist: 1.1, kind: "spiral", size: 0.42 },
  { at: [-1, 0.1, 0.3], dist: 2.2, kind: "elliptical", size: 0.45 },
  { at: [1, -0.05, 0.12], dist: 3.3, kind: "flocculent", size: 0.48 }, // 오른쪽 위 정보판 아래로 가리지 않게 살짝 앞쪽
];
// 넓은 화면은 앞에서, 세로로 긴 화면은 옆(+x)에서 내려다봐 1·2·3배 은하가 화면 세로로 늘어서게 한다
const WIDE_VIEW = new THREE.Vector3(0, 1.1, 1).normalize();
const TALL_VIEW = new THREE.Vector3(1, 2, 0.12).normalize();
const KINDS = ["spiral", "flocculent", "elliptical", "barred", "spiral", "elliptical"];

const BODIES = {
  spiral: ["🌀 나선 은하", "소용돌이 팔에 젊고 푸른 별이 많은 은하예요."],
  flocculent: ["🌀 나선 은하", "솜털 같은 팔이 여러 갈래로 뻗은 나선 은하예요."],
  barred: ["🌀 막대 나선 은하", "가운데에 막대 모양으로 별이 모여 있고, 그 끝에서 팔이 뻗어 나와요. 우리 은하도 이런 모양이에요."],
  elliptical: ["🟠 타원 은하", "나이 든 붉은 별이 공처럼 둥글게 모인 은하예요."],
};
const ELSEWHERE = "이제 이 은하에서 바라봐요. 여기서 봐도 다른 은하들이 모두 멀어지죠? 우주에는 한가운데가 따로 없어요.";

/** 은하 사진 같은 질감: 검은 바탕에 빛을 더해 그려 겹쳐 놓으면 은은하게 빛난다 */
function galaxyTexture(kind) {
  return paintTexture(`expand-galaxy-${kind}`, {
    size: 256,
    paint(ctx, size) {
      const c = size / 2;
      const random = seededRandom(kind.length * 131 + 7);
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, size, size);
      ctx.globalCompositeOperation = "lighter";
      const glow = (x, y, r, rgb, alpha) => {
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(${rgb},${alpha})`);
        g.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      };

      if (kind === "elliptical") {
        ctx.save();
        ctx.translate(c, c);
        ctx.scale(1, 0.72);
        glow(0, 0, c * 0.96, "255,196,150", 0.42);
        glow(0, 0, c * 0.55, "255,222,180", 0.6);
        glow(0, 0, c * 0.2, "255,246,225", 0.95);
        ctx.restore();
        for (let i = 0; i < 260; i += 1) {
          const r = random() ** 1.6 * c * 0.8;
          const a = random() * Math.PI * 2;
          glow(c + Math.cos(a) * r, c + Math.sin(a) * r * 0.72, 2 + random() * 2, "255,226,190", 0.35);
        }
        return;
      }

      const arms = kind === "flocculent" ? 4 : 2;
      const twist = kind === "flocculent" ? 4.2 : 5;
      const start = kind === "barred" ? 0.3 : 0.08; // 막대 나선 은하는 막대 끝에서 팔이 시작된다
      glow(c, c, c * 0.95, "120,150,255", 0.2);
      for (let i = 0; i < 2400; i += 1) {
        const t = random() ** 0.85;
        const r = (start + (0.92 - start) * t) * c;
        const arm = Math.floor(random() * arms) * ((Math.PI * 2) / arms);
        const a = arm + t * twist + (random() - 0.5) * (kind === "flocculent" ? 0.9 : 0.55) * (1 - t * 0.4);
        const pink = random() < 0.06; // 별이 태어나는 분홍 구름
        const rgb = pink ? "255,120,170" : t < 0.25 ? "255,226,190" : "170,200,255";
        glow(c + Math.cos(a) * r, c + Math.sin(a) * r, pink ? 3.5 : 1.6 + random() * 2.4, rgb, pink ? 0.5 : 0.32);
      }
      if (kind === "barred") {
        for (let i = 0; i < 400; i += 1) {
          const x = (random() - 0.5) * 2 * c * 0.32;
          glow(c + x, c + (random() - 0.5) * c * 0.1, 2 + random() * 2, "255,220,175", 0.35);
        }
      }
      glow(c, c, c * 0.36, "255,214,160", 0.55);
      glow(c, c, c * 0.12, "255,250,236", 1);
    },
  });
}

/** 둥근 빛 번짐 (은하 둘레의 은은한 빛, 멀리 있는 작은 은하들) */
const softGlow = () =>
  paintTexture("expand-soft-glow", {
    size: 64,
    paint(ctx, size) {
      const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.25, "rgba(255,255,255,0.45)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    },
  });

const glowMaterial = (map, opacity = 1) =>
  new THREE.MeshBasicMaterial({ map, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

/** 빛의 파장(nm)에 맞는 대략적인 색. 붉은빛보다 길면(적외선) 어두운 자줏빛으로 흐려진다 */
const SPECTRUM = [
  [380, 0x7a3cff],
  [440, 0x5068ff],
  [480, 0x30b4ff],
  [530, 0x4ce07a],
  [578, 0xf5e43a],
  [605, 0xff9a2a],
  [660, 0xff3b2a],
  [750, 0xa0141e],
  [900, 0x40101c],
];
const spectrumA = new THREE.Color();
const spectrumB = new THREE.Color();
function spectrumColor(nm, out) {
  const i = SPECTRUM.findIndex(([w]) => w >= nm);
  if (i <= 0) return out.set(SPECTRUM[i === 0 ? 0 : SPECTRUM.length - 1][1]);
  const [w0, c0] = SPECTRUM[i - 1];
  const [w1, c1] = SPECTRUM[i];
  return out.copy(spectrumA.set(c0)).lerp(spectrumB.set(c1), (nm - w0) / (w1 - w0));
}

/** 화살표: 굵은 막대와 뾰족한 머리. 길이는 scale.y 대신 setLength 로 바꿔 머리 크기는 그대로 둔다 */
function createArrow(material) {
  const group = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1, 8).translate(0, 0.5, 0), material);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.22, 14).translate(0, 0.11, 0), material);
  group.add(shaft, head);
  return {
    group,
    set(from, dir, length) {
      group.position.copy(from);
      group.quaternion.setFromUnitVectors(UP, dir);
      shaft.scale.y = Math.max(length - 0.2, 0.01);
      head.position.y = shaft.scale.y;
    },
  };
}

/** 두 줄 이름표: 거리와 빠르기를 위아래로 */
function twoLineLabel(overlay, modifier) {
  const label = createLabel(overlay, "", modifier);
  Object.assign(label.el.style, { whiteSpace: "pre", textAlign: "center", borderRadius: "14px" });
  return label;
}

const eokText = (eok) => `${Number(eok.toFixed(1))}억 광년`;
const speedText = (kms) => `초속 ${(Math.round(kms / 100) * 100).toLocaleString("ko-KR")}km`;

export function createScene({ canvas, overlay, complete, signal }) {
  const scene = new THREE.Scene();
  useStudioLight(scene, 0.6);
  scene.add(createSkyDome({ top: 0x05071a, horizon: 0x0d0f2e, bottom: 0x04050f, exponent: 0.7 }));
  scene.add(createStars(43, 2600));
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 400);
  const controls = createOrbitControls(camera, canvas, { minDistance: 3, maxDistance: 45 });
  controls.maxTargetRadius = 30; // 기준 은하를 따라 멀리 옮겨 가도 화면을 잃지 않게
  const framing = {
    direction: WIDE_VIEW.clone(),
    wideTargetX: 1.1,
    narrowTargetX: 0.4, // 옆에서 볼 때 +x 가 화면 아래쪽: 더 멀리 가는 3배 은하 쪽으로 조금 비켜 본다
    wideDistance: 12.5,
    narrowDistance: 18,
    targetY: 0,
  };
  scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x1a1030, 0.7));
  const key = new THREE.DirectionalLight(0xffffff, 2);
  key.position.set(-5, 8, 7);
  scene.add(key);

  /* ---- 은하들: 처음 크기의 자리(at)만 기억하고, 화면 자리는 늘 at × 우주 크기 ---- */
  const random = seededRandom(2024);
  const spots = KEY_GALAXIES.map(({ at, dist }) => (dist ? new THREE.Vector3(...at).setLength(dist) : new THREE.Vector3()));
  const extras = [];
  while (extras.length < 17) {
    const p = new THREE.Vector3((random() - 0.5) * 13, (random() - 0.5) * 0.9, -5 + random() * 8);
    const near = [...spots, ...extras].some((q) => q.distanceTo(p) < 1);
    if (!near && p.length() > 1.4) extras.push(p); // 1.1 거리의 은하가 우리 은하에서 가장 가깝게
  }
  const galaxyGroup = new THREE.Group();
  scene.add(galaxyGroup);
  const glowMap = softGlow();
  const galaxies = [...spots, ...extras].map((at, i) => {
    const kind = KEY_GALAXIES[i]?.kind ?? KINDS[i % KINDS.length];
    const size = KEY_GALAXIES[i]?.size ?? 0.26 + random() * 0.2;
    const group = new THREE.Group();
    const map = galaxyTexture(kind);
    let disc;
    if (kind === "elliptical") {
      // 타원 은하는 공 모양이라 어느 쪽에서 봐도 둥글게 (늘 카메라를 보는 스프라이트)
      disc = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      disc.scale.set(size * 2, size * 2, 1);
    } else {
      disc = new THREE.Mesh(new THREE.PlaneGeometry(size * 2, size * 2).rotateX(-Math.PI / 2), glowMaterial(map));
      disc.rotation.set((random() - 0.5) * 0.9, random() * Math.PI * 2, (random() - 0.5) * 0.9, "YXZ");
    }
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color: kind === "elliptical" ? 0xffc89a : 0x9fb6ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.setScalar(size * 3.2);
    const touch = new THREE.Mesh(new THREE.SphereGeometry(Math.max(size, 0.55), 12, 8), new THREE.MeshBasicMaterial());
    touch.visible = false;
    const [title, text] = BODIES[kind];
    touch.userData.body =
      i === 0
        ? { id: "milkyway", title: "🏠 우리 은하", text: "태양계가 들어 있는 우리 은하예요. 여기서 보면 다른 은하들이 모두 멀어지고, 먼 은하일수록 더 빨리 멀어져요. 아주 가까운 이웃 은하들은 중력으로 묶여 있어 멀어지지 않아요." }
        : { id: `galaxy-${i}`, title, text: `${text} ${ELSEWHERE}` };
    touch.userData.index = i;
    group.add(halo, disc, touch);
    galaxyGroup.add(group);
    return { at: at.toArray(), size, group, touch, tint: [disc.material, halo.material] };
  });

  // 멀리 있는 작은 은하들: 점으로만 보이지만 함께 멀어지며 우주를 채운다
  const dustCount = 260;
  const dustAt = new Float32Array(dustCount * 3);
  const dustColor = new Float32Array(dustCount * 3);
  const c = new THREE.Color();
  for (let i = 0; i < dustCount; i += 1) {
    const r = 2 + random() ** 0.6 * 13;
    const a = random() * Math.PI * 2;
    dustAt.set([Math.cos(a) * r, (random() - 0.5) * 4 - 0.6, Math.sin(a) * r * 0.8 - 2], i * 3);
    c.setHSL(random() < 0.5 ? 0.08 : 0.62, 0.5, 0.55 + random() * 0.2).toArray(dustColor, i * 3);
  }
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute("position", new THREE.BufferAttribute(dustAt.slice(), 3));
  dustGeometry.setAttribute("color", new THREE.BufferAttribute(dustColor, 3));
  const dust = new THREE.Points(
    dustGeometry,
    new THREE.PointsMaterial({ map: glowMap, size: 0.36, vertexColors: true, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  galaxyGroup.add(dust);

  // 기준 은하 표시: 바닥에 깔린 노란 고리
  const homeRing = new THREE.Mesh(
    new THREE.RingGeometry(0.78, 0.86, 64).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
  );
  const homePulse = homeRing.clone();
  homePulse.material = homeRing.material.clone();
  galaxyGroup.add(homeRing, homePulse);

  // 멀어지는 빠르기 화살표와, 1·2·3배 거리 은하까지 점선
  const arrowMaterial = new THREE.MeshBasicMaterial({ color: 0xffc27a, transparent: true, opacity: 0.85, depthWrite: false });
  const arrows = galaxies.map(() => {
    const arrow = createArrow(arrowMaterial);
    galaxyGroup.add(arrow.group);
    return arrow;
  });
  const lineMaterial = new THREE.LineDashedMaterial({ color: 0xbcd4ff, dashSize: 0.22, gapSize: 0.16, transparent: true, opacity: 0.6 });
  const lines = [0, 1, 2].map(() => {
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), lineMaterial);
    galaxyGroup.add(line);
    return line;
  });

  // 먼 은하에서 기준 은하로 오는 빛: 공간과 함께 물결 사이가 늘어난다
  const wavePositions = new Float32Array(WAVE_SAMPLES * 2 * 3);
  const waveGeometry = new THREE.BufferGeometry();
  waveGeometry.setAttribute("position", new THREE.BufferAttribute(wavePositions, 3));
  const waveIndex = [];
  for (let i = 0; i < WAVE_SAMPLES - 1; i += 1) waveIndex.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  waveGeometry.setIndex(waveIndex);
  const waveMaterial = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const wave = new THREE.Mesh(waveGeometry, waveMaterial);
  wave.frustumCulled = false;
  galaxyGroup.add(wave);

  /* ---- 풍선 모형: 반지름이 우주 크기에 비례해 커지고, 스티커는 크기가 그대로 ---- */
  const balloon = new THREE.Group();
  balloon.visible = false;
  scene.add(balloon);
  const skin = new THREE.Mesh(
    new THREE.SphereGeometry(1, 72, 48),
    new THREE.MeshPhysicalMaterial({ color: 0xff4d6d, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.6, sheenColor: 0xffb0c0, transparent: true, opacity: 0.94 })
  );
  skin.userData.body = {
    id: "balloon",
    title: "🎈 풍선 모형",
    text: "풍선을 불면 붙여 둔 스티커 사이가 모두 벌어져요. 스티커는 커지지 않고 사이의 고무만 늘어나요. 은하는 그대로이고 은하 사이 공간이 늘어나는 우주와 같아요.",
  };
  const knot = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.26, 20), skin.material);
  knot.rotation.x = Math.PI;
  const string = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(new THREE.CatmullRomCurve3([0, -0.6, -1.4, -2.4].map((y, i) => new THREE.Vector3(Math.sin(i * 1.7) * 0.18, y, 0))).getPoints(40)),
    new THREE.LineBasicMaterial({ color: 0xf2e6d8, transparent: true, opacity: 0.8 })
  );
  balloon.add(skin, knot, string);
  const surface = new THREE.Group(); // 반지름 1 기준으로 그리고 풍선 크기만큼 키우는 것들 (스티커 사이 호)
  balloon.add(surface);

  // 기준 스티커는 카메라 쪽, 두 스티커는 같은 큰 원 위 1배·2배 각도에
  const front = WIDE_VIEW.clone();
  const tiltAxis = new THREE.Vector3(1, -0.35, 0).normalize().cross(front).normalize();
  // 두 스티커는 서로 반대쪽으로 두어 거리 이름표가 겹치지 않게
  const stickerDirs = [front.clone(), ...BALLOON_ARCS.map((t, k) => front.clone().applyAxisAngle(tiltAxis, k ? -t : t))];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < 40 && stickerDirs.length < 16; i += 1) {
    const y = 1 - ((i + 0.5) / 40) * 2;
    const d = new THREE.Vector3(Math.cos(golden * i) * Math.sqrt(1 - y * y), y, Math.sin(golden * i) * Math.sqrt(1 - y * y));
    if (d.y > -0.75 && stickerDirs.every((q) => q.angleTo(d) > 0.42)) stickerDirs.push(d); // 매듭 둘레는 비운다
  }
  const stickers = stickerDirs.map((dir, i) => {
    const sticker = new THREE.Group();
    const backing = new THREE.Mesh(new THREE.CircleGeometry(0.22, 32), new THREE.MeshStandardMaterial({ color: i === 0 ? 0x2a2140 : 0x101a3a, roughness: 0.5 }));
    const art = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), glowMaterial(galaxyTexture(KINDS[i % KINDS.length])));
    art.position.z = 0.004;
    sticker.add(backing, art);
    if (i === 0) {
      const rim = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.27, 40), new THREE.MeshBasicMaterial({ color: 0xffd34d }));
      sticker.add(rim);
    }
    sticker.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    balloon.add(sticker);
    return { sticker, dir };
  });
  // 스티커 사이에 그은 줄: 풍선과 함께 늘어나고 굵어진다 (고무에 그린 펜 자국처럼)
  const arcMaterial = new THREE.MeshBasicMaterial({ color: 0xfff0c0 });
  const arcs = BALLOON_ARCS.map((_, k) => {
    const to = stickerDirs[k + 1];
    const points = Array.from({ length: 41 }, (_, j) => front.clone().lerp(to, j / 40).normalize().multiplyScalar(1.006));
    surface.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 48, 0.007, 6), arcMaterial));
    return { mid: points[20].clone().normalize(), angle: front.angleTo(to) };
  });

  /* ---- 이름표·정보판 ---- */
  const labels = {
    home: createLabel(overlay, "", "day"),
    milky: createLabel(overlay, "우리 은하", "low"),
    marks: [0, 1, 2].map(() => twoLineLabel(overlay, "season")),
    wave: twoLineLabel(overlay, "warm"),
    sticker: createLabel(overlay, "기준 스티커", "day"),
    arcs: arcs.map(() => createLabel(overlay, "", "season")),
  };

  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place"></p>
    <div class="hud__actions">
      <button type="button" class="hud__btn" data-act="balloon">🎈 풍선</button>
      <button type="button" class="hud__btn" data-act="home" hidden>🏠 우리 은하</button>
    </div>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const hudPlace = hud.querySelector(".hud__place");
  const hudValue = hud.querySelector(".hud__value");
  const hudSub = hud.querySelector(".hud__sub");
  const balloonButton = hud.querySelector('[data-act="balloon"]');
  const homeButton = hud.querySelector('[data-act="home"]');

  const pickTargets = galaxies.map((g) => g.touch);
  let scale = 1;
  let home = 0;
  let marked = []; // 기준 은하에서 가까운 은하와 그 2배·3배쯤 먼 은하
  let ballooning = false;
  let grownSinceHome = 0; // 다른 은하로 옮긴 뒤 우주가 커진 만큼
  let grownInBalloon = 0;
  let hold = 0;
  let restart = -1; // 처음 크기로 돌아가는 중이면 0~2×FADE, 아니면 -1
  let phase = 0;
  const follow = new THREE.Vector3(); // 카메라가 기준 은하를 따라 옮겨 간 만큼
  const framedTarget = new THREE.Vector3(); // 화면 크기에 맞춘 처음 중심 (정보판을 피해 조금 비켜 있다)
  let tall = false;
  let pulled = 1; // 처음 거리에서 카메라를 물린 배율
  const size = { width: 0, height: 0 };

  function describe() {
    if (ballooning) {
      hudPlace.textContent = "🎈 풍선 모형";
      hudValue.textContent = "스티커 사이가 벌어져요";
      hudSub.textContent = "스티커는 그대로, 고무만 늘어나요";
    } else {
      hudPlace.textContent = home === 0 ? "🔭 우리 은하에서 보면" : "🔭 다른 은하에서 보면";
      hudValue.textContent = "모든 은하가 멀어져요";
      hudSub.textContent = home === 0 ? "먼 은하일수록 더 빨리, 빛은 더 붉게" : "여기서 봐도 똑같아요. 우주에는 한가운데가 없어요";
    }
    homeButton.hidden = ballooning || home === 0;
    hud.dataset.time = ballooning || home !== 0 ? "sunset" : "day";
  }

  /** 기준 은하에서 가장 가까운 은하, 그리고 그 거리의 2배·3배에 가장 가까운 은하 */
  function chooseMarked() {
    const from = galaxies[home].at;
    const others = galaxies
      .map((g, i) => ({ i, d: Math.hypot(...seenFrom(from, g.at, 1)) }))
      .filter(({ i }) => i !== home)
      .sort((a, b) => a.d - b.d);
    const near = others[0];
    const closest = (k, skip) => others.filter((o) => !skip.includes(o)).reduce((best, o) => (Math.abs(o.d / near.d - k) < Math.abs(best.d / near.d - k) ? o : best));
    const twice = closest(2, [near]);
    marked = [near, twice, closest(3, [near, twice])].map((o) => o.i);
  }

  function setHome(index) {
    if (index === home) return;
    home = index;
    grownSinceHome = 0;
    chooseMarked();
    describe();
  }

  function setBalloon(on) {
    ballooning = on;
    grownInBalloon = 0;
    galaxyGroup.visible = !on;
    balloon.visible = on;
    balloonButton.textContent = on ? "🌌 은하" : "🎈 풍선";
    pickTargets.splice(0, pickTargets.length, ...(on ? [skin] : galaxies.map((g) => g.touch)));
    describe();
  }

  balloonButton.addEventListener("click", () => setBalloon(!ballooning), { signal });
  homeButton.addEventListener("click", () => setHome(0), { signal });

  // 은하를 누르면 그 은하가 기준이 된다 (설명 카드는 공통 화면이 띄운다)
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let down = null;
  canvas.addEventListener("pointerdown", (event) => (down = { x: event.clientX, y: event.clientY }), { signal });
  canvas.addEventListener(
    "pointerup",
    (event) => {
      if (ballooning || !down || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 8) return;
      const rect = canvas.getBoundingClientRect();
      pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(galaxies.map((g) => g.touch), false)[0];
      if (hit) setHome(hit.object.userData.index);
    },
    { signal }
  );

  chooseMarked();
  describe();

  const homeAt = new THREE.Vector3();
  const desired = new THREE.Vector3();
  const delta = new THREE.Vector3();
  const anchor = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const side = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const point = new THREE.Vector3();
  const screenA = new THREE.Vector3();
  const screenB = new THREE.Vector3();
  const white = new THREE.Color(0xffffff);
  const tint = new THREE.Color();
  const waveColor = new THREE.Color();

  /** 처음 크기로 돌아가는 동안 장면 전체를 어둡게 했다 밝힌다 */
  function setFade(k) {
    galaxies.forEach((g) => {
      g.tint[0].opacity = k;
      g.tint[1].opacity = 0.35 * k;
    });
    dust.material.opacity = 0.9 * k;
    arrowMaterial.opacity = 0.85 * k;
    lineMaterial.opacity = 0.6 * k;
    homeRing.material.opacity = 0.85 * k;
    skin.material.opacity = 0.94 * k;
    balloon.visible = ballooning && k > 0.02;
  }

  function drawWave(fromIndex, dt) {
    from.fromArray(galaxies[fromIndex].at).multiplyScalar(scale);
    to.copy(homeAt);
    dir.subVectors(to, from);
    const length = dir.length();
    dir.normalize();
    side.crossVectors(UP, dir).normalize();
    // 은하 가장자리에서 가장자리까지만 잇는다
    from.addScaledVector(dir, galaxies[fromIndex].size * 0.9);
    const span = length - galaxies[fromIndex].size * 0.9 - galaxies[home].size * 0.9;
    const amp = 0.17;
    const width = 0.035;
    phase += dt * 0.9;
    for (let i = 0; i < WAVE_SAMPLES; i += 1) {
      const s = i / (WAVE_SAMPLES - 1);
      const angle = Math.PI * 2 * (WAVES * s - phase);
      point.copy(from).addScaledVector(dir, span * s).addScaledVector(side, amp * Math.sin(angle));
      tangent.copy(dir).multiplyScalar(span).addScaledVector(side, amp * Math.PI * 2 * WAVES * Math.cos(angle)).normalize();
      tangent.crossVectors(UP, tangent).normalize().multiplyScalar(width);
      wavePositions.set([point.x + tangent.x, point.y, point.z + tangent.z], i * 6);
      wavePositions.set([point.x - tangent.x, point.y, point.z - tangent.z], i * 6 + 3);
    }
    waveGeometry.attributes.position.needsUpdate = true;
    const nm = stretchedWavelength(EMITTED_NM, scale);
    spectrumColor(nm, waveColor);
    waveMaterial.color.copy(waveColor);
    return { nm, mid: point.copy(from).addScaledVector(dir, span * 0.5) };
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
      framing.direction.copy(camera.aspect < 1 ? TALL_VIEW : WIDE_VIEW);
      balloon.quaternion.setFromUnitVectors(WIDE_VIEW, framing.direction); // 기준 스티커가 늘 카메라 쪽을 보게
      tall = camera.aspect < 1;
      applyResponsiveFraming(camera, controls, width, height, framing);
      camera.position.sub(controls.target).multiplyScalar(pulled).add(controls.target);
      framedTarget.copy(controls.target);
      controls.target.add(follow);
      camera.position.add(follow);
    },

    update(dt, state) {
      const before = scale;
      if (state.paused) {
        if (state.slider !== scale) restart = -1;
        scale = state.slider;
        hold = 0;
      } else if (restart >= 0) {
        restart += dt;
        if (restart >= FADE && scale !== 1) scale = 1;
        if (restart >= FADE * 2) restart = -1;
      } else if (scale >= MAX) {
        hold += dt;
        if (hold > HOLD) {
          hold = 0;
          restart = 0;
        }
      } else {
        scale = Math.min(scale * Math.exp(GROW * dt * state.speed), MAX);
      }
      state.slider = scale;
      const fade = restart < 0 ? 1 : Math.abs(1 - restart / FADE);
      setFade(fade);

      const grown = Math.max(scale - before, 0);
      if (home !== 0 && !ballooning) grownSinceHome += grown;
      if (ballooning) grownInBalloon += grown;
      if (scale >= MAX - 1e-6) complete("max");
      if (grownSinceHome >= 0.3) complete("elsewhere");
      if (grownInBalloon >= 0.6 && scale >= 2) complete("balloon");

      // 카메라는 기준 은하를 따라간다 (풍선 모형에서는 풍선 한가운데)
      homeAt.fromArray(galaxies[home].at).multiplyScalar(scale);
      desired.copy(ballooning ? anchor.copy(framedTarget).negate() : homeAt); // 풍선은 화면 한가운데에
      delta.subVectors(desired, follow).multiplyScalar(1 - Math.exp(-dt * 4));
      follow.add(delta);
      controls.target.add(delta);
      camera.position.add(delta);
      // 아이가 확대·축소해 둔 거리는 그대로 두고 배율만큼만 물리거나 당긴다
      const pull = 1 + (ballooning ? PULL_BALLOON : tall ? PULL_TALL : 0) * (scale - 1);
      const nextPull = pulled + (pull - pulled) * (1 - Math.exp(-dt * 6));
      camera.position.sub(controls.target).multiplyScalar(nextPull / pulled).add(controls.target);
      pulled = nextPull;
      controls.update();

      const { width, height } = size;
      const radiusPx = (g) => projectedRadius(g.group.position, g.size, camera, height) * 0.8;
      const below = (g) => radiusPx(g) + 24;
      /** 이름표를 화면에서 (ox, oy) 쪽으로 은하 가장자리 바깥까지 밀어 둔다 */
      const beside = (label, position, r, ox, oy, visible) => {
        label.place(position, camera, width, height, visible);
        const push = r + 8 + (Math.abs(ox) * label.el.offsetWidth + Math.abs(oy) * label.el.offsetHeight) / 2;
        label.x += ox * push;
        label.y += oy * push;
        label.el.style.transform = `translate(${label.x.toFixed(1)}px, ${label.y.toFixed(1)}px) translate(-50%, -50%)`;
      };
      /** 기준 은하에서 position 쪽 화면 방향에 직각인 방향. sign > 0 이면 아래·왼쪽, < 0 이면 위·오른쪽 (오른쪽 위 정보판을 피한다) */
      const across = (position, sign, origin = homeAt) => {
        screenA.copy(origin).project(camera);
        screenB.copy(position).project(camera);
        const dx = (screenB.x - screenA.x) * width;
        const dy = (screenA.y - screenB.y) * height;
        const n = Math.hypot(dx, dy) || 1;
        const flip = Math.sign(dx + dy || 1) * sign; // (-dy, dx) 가 아래·왼쪽을 향하면 그대로
        return [(-dy / n) * flip, (dx / n) * flip];
      };
      const show = fade > 0.5;

      /* ---- 은하 ---- */
      galaxies.forEach((g, i) => {
        g.group.position.fromArray(g.at).multiplyScalar(scale);
        // 기준 은하에서 멀수록 빛이 붉게 (적색 이동)
        const d = Math.hypot(...seenFrom(galaxies[home].at, g.at, scale));
        tint.copy(white).lerp(REDDEST, THREE.MathUtils.smoothstep(d, 1.5, 13) * 0.85);
        g.tint[0].color.copy(tint);
        const arrow = arrows[i];
        arrow.group.visible = i !== home;
        if (i !== home) {
          dir.subVectors(g.group.position, homeAt).normalize();
          arrow.set(anchor.copy(g.group.position).addScaledVector(dir, g.size * 0.85), dir, ARROW_PER_UNIT * d);
        }
      });
      const dustPos = dustGeometry.attributes.position.array;
      for (let i = 0; i < dustAt.length; i += 1) dustPos[i] = dustAt[i] * scale;
      dustGeometry.attributes.position.needsUpdate = true;

      const pulse = (performance.now() / 1600) % 1;
      homeRing.position.copy(homeAt).y -= 0.05;
      homeRing.scale.setScalar(galaxies[home].size * 1.45);
      homePulse.position.copy(homeRing.position);
      homePulse.scale.setScalar(galaxies[home].size * (1.45 + pulse * 1.2));
      homePulse.material.opacity = (1 - pulse) * 0.6 * fade;

      marked.forEach((index, k) => {
        const g = galaxies[index];
        const geometry = lines[k].geometry;
        const ends = geometry.attributes.position;
        ends.setXYZ(0, homeAt.x, homeAt.y, homeAt.z);
        ends.setXYZ(1, g.group.position.x, g.group.position.y, g.group.position.z);
        ends.needsUpdate = true;
        lines[k].computeLineDistances();
        const eok = Math.hypot(...seenFrom(galaxies[home].at, g.at, scale)) * EOK_PER_UNIT;
        const label = labels.marks[k];
        const text = `${eokText(eok)}\n${speedText(recessionSpeed(eok))}`;
        if (label.el.textContent !== text) label.el.textContent = text;
        // 거리 이름표는 기준 은하에서 뻗는 선(과 화살표) 옆으로 비켜 둔다
        beside(label, g.group.position, radiusPx(g), ...across(g.group.position, 1), show && !ballooning);
      });

      const light = drawWave(marked[2], ballooning ? 0 : dt * state.speed);
      const waveText = `빛의 파장 ${scale.toFixed(1)}배\n${lightName(light.nm)}${light.nm >= 750 ? "(눈에 안 보여요)" : ""}`;
      if (labels.wave.el.textContent !== waveText) labels.wave.el.textContent = waveText;
      beside(labels.wave, light.mid, 14, ...across(light.mid, -1), show && !ballooning); // 물결 맞은편으로

      labels.home.el.textContent = home === 0 ? "🏠 우리 은하" : "🔭 여기서 보는 중";
      labels.home.place(homeAt, camera, width, height, show && !ballooning, -below(galaxies[home]));
      labels.milky.place(galaxies[0].group.position, camera, width, height, show && !ballooning && home !== 0, -below(galaxies[0]));
      // 우주가 작을 때는 이름표끼리 겹칠 수 있어 위로 비켜 쌓는다
      liftAbove(labels.marks[1], labels.marks[0]);
      liftAbove(labels.marks[2], labels.marks[0]);
      liftAbove(labels.wave, labels.marks[2]);
      liftAbove(labels.wave, labels.home);

      /* ---- 풍선 ---- */
      if (ballooning) {
        const radius = BALLOON_R * scale;
        skin.scale.setScalar(radius);
        surface.scale.setScalar(radius);
        knot.position.y = -radius - 0.08;
        string.position.y = -radius - 0.2;
        stickers.forEach(({ sticker, dir: d }) => sticker.position.copy(d).multiplyScalar(radius + 0.01));
        balloon.updateMatrixWorld();
        const homeSticker = balloon.localToWorld(from.copy(stickers[0].dir).multiplyScalar(radius));
        const stickerPx = projectedRadius(homeSticker, 0.27, camera, height);
        const other = balloon.localToWorld(to.copy(stickers[1].dir).multiplyScalar(radius));
        beside(labels.sticker, homeSticker, stickerPx, ...across(other, -1, homeSticker), show); // 호의 맞은편으로
        arcs.forEach((arc, k) => {
          const mid = balloon.localToWorld(to.copy(arc.mid).multiplyScalar(radius * 1.01));
          labels.arcs[k].el.textContent = `${Math.round(BALLOON_CM * scale * arc.angle)}cm`;
          beside(labels.arcs[k], mid, 6, ...across(mid, 1, homeSticker), show); // 호 옆으로 비켜
        });
      } else {
        labels.sticker.place(anchor, camera, width, height, false);
        labels.arcs.forEach((l) => l.place(anchor, camera, width, height, false));
      }
    },
  };
}
