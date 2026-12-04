import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut, liftAbove } from "../../../shared/three/stage.js";
import { createPuffs, createSkyDome, fbm, paintTexture, seededRandom, tileNoise, useStudioLight } from "../../../shared/three/look.js";
import { crystalSizeMm, crystalSizeText, DEEP_UNTIL, glassFraction, igneousRock } from "../../../shared/earth.js";

/* 돌 접시에 담긴 마그마가 식으며 결정이 자란다. 결정 지도는 셰이더가 매 프레임 같은 식으로 그린다:
   칸마다 씨앗 하나(자리·생긴 시각은 칸 번호로 정해진 값), 씨앗에서 일정한 빠르기로 자라 먼저 닿은 결정이 그 점을 차지한다.
   그래서 막대를 앞뒤로 움직여도 같은 빠르기에서는 언제나 같은 암석이 된다 */

const SLAB = 4; // 돌 조각 한 변 (화면 단위)
const SLAB_MM = 120; // 돌 조각 한 변이 실제로 12cm
const SLAB_Y = 0.46; // 접시 안 마그마 면 높이
const GROW = 10; // 다 굳는 데 걸리는 화면 시간(초)
const HOLD = 7; // 다 굳은 돌을 들어 올려 보여 주는 시간
const REMELT = 1.6; // 다시 녹는 시간
const LIFT = 0.55; // 다 굳으면 접시 위로 들어 올리는 높이
const BIG_MM = 10; // "큰 결정" 미션: 결정이 1cm 넘게
const SUN_DIR = new THREE.Vector3(-0.55, 1, 0.6).normalize();

const BODIES = {
  magma: {
    id: "magma",
    title: "🔥 마그마",
    text: "땅속에서 암석이 녹은 것이 마그마예요. 성분에 따라 약 700~1,200°C로 뜨거워요. 식으면서 그 속의 알갱이들이 줄을 서서 결정이 생겨요.",
  },
  granite: {
    id: "granite",
    title: "🪨 화강암",
    text: "밝은 마그마가 땅속 깊은 곳에서 천천히 식어 생겼어요. 분홍색·흰색 장석, 회색 유리 같은 석영, 까만 흑운모 결정이 맨눈으로 보일 만큼 커요. 북한산·설악산의 바위가 화강암이에요.",
  },
  gabbro: {
    id: "gabbro",
    title: "🪨 반려암",
    text: "어두운 마그마가 땅속 깊은 곳에서 천천히 식어 생겼어요. 회색 사장석과 까만 휘석 결정이 커서 알갱이가 잘 보여요. 현무암과 성분은 비슷하지만 결정 크기가 달라요.",
  },
  rhyolite: {
    id: "rhyolite",
    title: "🪨 유문암",
    text: "밝은 마그마가 땅 위로 흘러나와 빨리 식어 생겼어요. 화강암과 성분은 비슷하지만 결정이 아주 작아서 알갱이가 거의 보이지 않아요.",
  },
  basalt: {
    id: "basalt",
    title: "🪨 현무암",
    text: "어두운 용암이 땅 위에서 빨리 식어 생겼어요. 결정이 아주 작아 알갱이가 보이지 않고, 송송 뚫린 구멍은 용암 속 가스가 빠져나간 자리예요. 제주도 돌하르방이 현무암으로 만들어졌어요.",
  },
  obsidian: {
    id: "obsidian",
    title: "🖤 흑요석",
    text: "밝은 성분의 용암이 순식간에 식어 결정이 거의 없는 화산 유리예요. 유리 속에 아주 작은 광물 티끌이 흩어져 있어 까맣게 보여요. 얇은 가장자리는 빛이 비쳐요. 깨진 면이 유리처럼 날카로워서 옛날 사람들은 칼이나 화살촉으로 썼어요.",
  },
  glass: {
    id: "glass",
    title: "🖤 검은 화산 유리",
    text: "어두운 용암이 바닷물이나 공기에 닿아 순식간에 식으면 알갱이가 줄을 설 틈 없이 굳어 결정 없는 유리가 돼요. 바닷속에서 흘러나온 용암 겉면에서 볼 수 있어요.",
  },
  atoms: {
    id: "atoms",
    title: "🔍 줄 서는 알갱이",
    text: "광물을 이루는 아주 작은 알갱이(원자)들이 같은 모양을 되풀이하며 줄을 서면 결정이 돼요. 마그마 속에서는 이리저리 움직이다가, 식으면서 결정 가장자리에 하나씩 자리를 잡아요. 너무 빨리 식으면 줄을 서기 전에 멈춰 버려 유리가 돼요.",
  },
  amethyst: {
    id: "amethyst",
    title: "💜 자수정 정동",
    text: "암석 속 빈 구멍(현무암의 가스 구멍 같은 곳)에 광물이 녹은 물이 스며들어, 아주 오랜 세월 동안 석영 결정이 안쪽으로 천천히 자랐어요. 철 성분이 조금 섞인 석영이 보라색 자수정이에요. 끝이 뾰족한 육각기둥이 석영 결정의 모양이에요.",
  },
  salt: {
    id: "salt",
    title: "🧂 소금 결정",
    text: "소금 알갱이를 돋보기로 보면 작은 정육면체예요. 소금을 이루는 알갱이가 바둑판처럼 줄을 서기 때문이에요. 바닷물을 말려 얻는 굵은소금(천일염)에서도 네모난 모양을 찾아볼 수 있어요.",
  },
};

/* ---------------- 결정 셰이더 (돌 조각 윗면) ---------------- */

const CRYSTAL_GLSL = /* glsl */ `
  uniform float uTau;     // 흐른 정도 0~1 (1이면 다 굳었다)
  uniform float uCell;    // 결정 하나의 대표 크기 (윗면 너비 = 1)
  uniform float uFreeze;  // 이 시각에 아직 녹아 있는 곳은 그대로 유리로 굳는다 (1보다 크면 유리 없음)
  uniform float uDark;    // 0 밝은 마그마, 1 어두운 마그마
  uniform float uVesicle; // 가스 구멍 정도 (현무암)
  uniform float uTime;

  float cxHash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float cxNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(cxHash(i), cxHash(i + vec2(1.0, 0.0)), f.x), mix(cxHash(i + vec2(0.0, 1.0)), cxHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float cxFbm(vec2 p) {
    float s = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      s += a * cxNoise(p);
      p = p * 2.03 + 11.0;
      a *= 0.5;
    }
    return s / 0.9375;
  }

  // 결정 지도: 둘레 5×5 칸의 씨앗 가운데 가장 먼저 닿는 결정을 고른다.
  // 결정은 저마다 기운 방향의 길쭉한 네모로 자라 서로 부딪치는 곳에서 멈춘다.
  // x = 닿은 시각, y = 결정 번호(0~1), z = 둘째로 빠른 결정과의 시각 차(작으면 경계), w = 결정 방향
  vec4 cxGrains(vec2 p) {
    vec2 i = floor(p);
    float a1 = 9.0;
    float a2 = 9.0;
    float id = 0.0;
    float dir = 0.0;
    for (int y = -2; y <= 2; y++) {
      for (int x = -2; x <= 2; x++) {
        vec2 c = i + vec2(float(x), float(y));
        vec2 h = vec2(cxHash(c), cxHash(c + 17.17));
        vec2 s = c + 0.1 + 0.8 * h;
        float t0 = 0.5 * cxHash(c + 7.31);
        float ang = cxHash(c + 29.3) * 3.1416;
        float aspect = 1.0 + 1.3 * cxHash(c + 5.9);
        vec2 d = p - s;
        vec2 q = vec2(cos(ang) * d.x + sin(ang) * d.y, -sin(ang) * d.x + cos(ang) * d.y);
        float a = t0 + max(abs(q.x) / aspect, abs(q.y)) * 0.75;
        if (a < a1) {
          a2 = a1;
          a1 = a;
          id = cxHash(c + 3.17);
          dir = ang;
        } else if (a < a2) {
          a2 = a;
        }
      }
    }
    return vec4(a1, id, a2 - a1, dir);
  }

  // 광물 색(sRGB)과 거칠기. 밝은 마그마: 석영·장석(분홍·흰)·흑운모 / 어두운 마그마: 사장석·휘석·감람석
  vec4 cxMineral(float id, float dark) {
    vec4 light = id < 0.3 ? vec4(0.5, 0.51, 0.54, 0.12)
      : id < 0.64 ? vec4(0.84, 0.6, 0.5, 0.32)
      : id < 0.93 ? vec4(0.88, 0.87, 0.83, 0.32)
      : vec4(0.05, 0.045, 0.04, 0.1);
    vec4 deep = id < 0.45 ? vec4(0.6, 0.62, 0.62, 0.3)
      : id < 0.9 ? vec4(0.09, 0.1, 0.085, 0.22)
      : vec4(0.36, 0.45, 0.14, 0.18);
    return mix(light, deep, dark);
  }

  vec3 cxSurface(out vec3 emit, out float rough) {
    vec2 p = vUv / uCell;
    vec4 g = cxGrains(p);
    float px = length(fwidth(p)); // 화면 한 점이 결정 몇 개 너비인가
    float fine = smoothstep(0.3, 1.1, px); // 1이면 결정이 화면 한 점보다 작아 낱낱이 보이지 않는다
    float limit = min(uTau, uFreeze);
    float mottle = cxFbm(vUv * 9.0);

    // 굳은 곳: 결정이 크면 낱낱이, 작으면 고르게 퍼진 평균으로 (경계가 깜빡이지 않게)
    float solidSharp = step(g.x, limit);
    float solidSoft = smoothstep(0.15, 0.95, limit + (mottle - 0.5) * 0.25);
    float solid = mix(solidSharp, solidSoft, fine);

    vec4 m = cxMineral(g.y, uDark);
    vec3 grain = m.rgb * (0.82 + 0.3 * cxHash(vec2(g.y * 91.0, 3.0)));
    vec2 q = vec2(cos(g.w) * p.x + sin(g.w) * p.y, -sin(g.w) * p.x + cos(g.w) * p.y);
    // 장석의 쌍정 줄무늬, 석영 속 잔 무늬
    float feldspar = step(0.3, g.y) * step(g.y, 0.93) * (1.0 - uDark);
    grain *= 1.0 - feldspar * 0.07 * step(0.0, sin(q.y * 38.0));
    grain *= 0.94 + 0.12 * cxNoise(p * 14.0);
    // 결정 경계는 가늘고 어둡게
    grain *= mix(0.55, 1.0, smoothstep(0.0, 0.025, g.z));

    vec3 avg = mix(vec3(0.66, 0.58, 0.55), vec3(0.15, 0.15, 0.15), uDark);
    float speck = cxNoise(vUv * 260.0);
    avg *= 0.82 + 0.36 * speck * (0.6 + 0.4 * mottle);
    vec3 crystal = mix(grain, avg, fine);
    float crystalRough = mix(m.a, 0.45, fine);

    // 아직 녹은 곳: 흐르는 무늬로 빛나고, 식을수록 붉게 어두워진다
    float T = 1.0 - limit * 0.75;
    float flow = cxFbm(vUv * 5.0 + vec2(uTime * 0.06, -uTime * 0.04) + cxFbm(vUv * 3.0 - uTime * 0.03));
    vec3 hot = mix(vec3(0.42, 0.04, 0.0), vec3(1.0, 0.3, 0.03), smoothstep(0.3, 0.7, flow)) + vec3(1.0, 0.72, 0.25) * smoothstep(0.68, 0.9, flow) * T;
    // 겉이 식어 생긴 검붉은 얇은 껍질이 떠다닌다 (식을수록 넓어진다)
    float crust = smoothstep(0.6 - limit * 0.3, 0.7 - limit * 0.3, cxFbm(vUv * 7.0 + vec2(-uTime * 0.05, uTime * 0.035)));
    vec3 meltEmit = hot * (0.45 + 0.75 * T) * (1.0 - 0.88 * crust);

    // 녹은 채로 굳어 버린 곳: 결정 없는 검은 유리. 흐르던 결이 희미하게 남는다
    float glassy = step(uFreeze, uTau) * (1.0 - solid);
    vec3 glassCol = mix(vec3(0.02, 0.02, 0.025), vec3(0.09, 0.09, 0.1), smoothstep(0.3, 0.95, sin(vUv.y * 46.0 + vUv.x * 12.0 + flow * 7.0)) * 0.6);

    float melt = (1.0 - solid) * (1.0 - glassy);
    vec3 col = crystal * solid + glassCol * glassy + vec3(0.07, 0.035, 0.03) * melt;
    rough = crystalRough * solid + 0.05 * glassy + 0.95 * melt;

    // 막 자라는 결정 가장자리는 밝게, 굳은 결정·유리도 뜨거운 동안은 붉게 달아오른다
    float heat = pow(max(1.0 - uTau, 0.0), 1.6);
    float front = (1.0 - smoothstep(0.0, 0.03, abs(g.x - uTau))) * step(g.x, uFreeze) * (1.0 - fine) * step(uTau, 0.999);
    emit = meltEmit * melt + vec3(1.0, 0.32, 0.05) * heat * 0.5 * (solid + glassy) + vec3(1.0, 0.75, 0.3) * front * 1.6 * heat;

    // 현무암의 가스 구멍: 굳은 곳에 송송
    vec2 vp = vUv * 26.0;
    vec2 vi = floor(vp);
    vec2 vh = vec2(cxHash(vi + 41.0), cxHash(vi + 63.0));
    float vr = 0.12 + 0.2 * vh.y;
    float vd = length(fract(vp) - 0.3 - 0.4 * vh);
    float hole = (1.0 - smoothstep(vr * 0.8, vr, vd)) * step(cxHash(vi + 9.0), 0.5) * uVesicle * (1.0 - melt);
    col = mix(col, vec3(0.015), hole);
    rough = mix(rough, 0.9, hole);

    return pow(col, vec3(2.2));
  }
`;

/** 윗면에 결정 지도를 그리는 재질: 조명·반사·그림자는 three.js 표준 재질 그대로 쓴다 */
function crystalMaterial(uniforms) {
  const material = new THREE.MeshPhysicalMaterial({ roughness: 0.5, clearcoat: 0, clearcoatRoughness: 0.06 });
  material.defines = { USE_UV: "" };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", `${CRYSTAL_GLSL}\nvoid main() {`)
      .replace("#include <map_fragment>", "#include <map_fragment>\nvec3 cxEmit;\nfloat cxRough;\ndiffuseColor.rgb = cxSurface(cxEmit, cxRough);")
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = cxRough;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += cxEmit;");
  };
  return material;
}

/* ---------------- 절차적 질감 ---------------- */

const stoneTexture = () =>
  paintTexture("cry-stone", {
    size: 256,
    repeat: 2,
    pixel: (() => {
      const noise = tileNoise(301, 16);
      return (u, v) => {
        const n = fbm(noise, u * 16, v * 16, 5);
        const c = 46 + n * 70;
        return [c, c * 0.95, c * 0.9];
      };
    })(),
  });

const slateTexture = () =>
  paintTexture("cry-slate", {
    size: 256,
    repeat: 5,
    pixel: (() => {
      const noise = tileNoise(302, 16);
      return (u, v) => {
        const n = fbm(noise, u * 16, v * 4, 4);
        const c = 26 + n * 34;
        return [c * 0.9, c * 0.95, c * 1.1];
      };
    })(),
  });

/** 정동 단면의 띠 무늬: 안쪽부터 흰 옥수, 푸른 회색 띠, 바깥 껍질 */
const agateTexture = () =>
  paintTexture("cry-agate", {
    size: 256,
    pixel(u) {
      const bands = [
        [0, [150, 110, 190]],
        [0.12, [232, 226, 238]],
        [0.3, [160, 172, 200]],
        [0.45, [228, 228, 232]],
        [0.58, [128, 140, 168]],
        [0.7, [196, 188, 180]],
        [0.8, [110, 92, 80]],
        [1, [84, 70, 60]],
      ];
      let i = 0;
      while (i < bands.length - 2 && u > bands[i + 1][0]) i += 1;
      const [a, ca] = bands[i];
      const [b, cb] = bands[i + 1];
      const t = Math.min(Math.max((u - a) / (b - a), 0), 1);
      const ripple = 0.94 + 0.06 * Math.sin(u * 90);
      return ca.map((c, k) => (c + (cb[k] - c) * t) * ripple);
    },
  });

const sparkleTexture = () =>
  paintTexture("cry-sparkle", {
    size: 64,
    paint(ctx, s) {
      const glow = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      glow.addColorStop(0, "rgba(255,255,255,1)");
      glow.addColorStop(0.2, "rgba(240,220,255,0.6)");
      glow.addColorStop(1, "rgba(200,160,255,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = "rgba(255,255,255,0.9)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(s / 2, 2);
      ctx.lineTo(s / 2, s - 2);
      ctx.moveTo(2, s / 2);
      ctx.lineTo(s - 2, s / 2);
      ctx.stroke();
    },
  });

/* ---------------- 물체 ---------------- */

/** 마그마를 담는 네모난 돌 접시 (가운데가 뚫린 둥근 네모를 위로 밀어 올린 모양) */
function createBasin() {
  const rounded = (w, r) => {
    const s = new THREE.Shape();
    const h = w / 2;
    s.moveTo(-h + r, -h);
    s.lineTo(h - r, -h);
    s.quadraticCurveTo(h, -h, h, -h + r);
    s.lineTo(h, h - r);
    s.quadraticCurveTo(h, h, h - r, h);
    s.lineTo(-h + r, h);
    s.quadraticCurveTo(-h, h, -h, h - r);
    s.lineTo(-h, -h + r);
    s.quadraticCurveTo(-h, -h, -h + r, -h);
    return s;
  };
  const shape = rounded(SLAB + 0.8, 0.4);
  shape.holes.push(rounded(SLAB + 0.12, 0.08));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 3, curveSegments: 6 });
  geometry.rotateX(-Math.PI / 2);
  const map = stoneTexture();
  const basin = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0x8a8078, map, bumpMap: map, bumpScale: 1.5, roughness: 0.9 }));
  basin.castShadow = true;
  basin.receiveShadow = true;
  // 접시 바닥 (돌 조각을 들어 올리면 보인다)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(SLAB + 0.2, SLAB + 0.2), new THREE.MeshStandardMaterial({ color: 0x3a2a24, roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.06;
  basin.add(floor);
  return basin;
}

/** 자수정 한 개: 육각기둥 + 뾰족한 육각뿔. 뿌리는 희고 끝으로 갈수록 진한 보라색 */
function amethystGeometry() {
  const prism = new THREE.CylinderGeometry(1, 1, 1, 6, 1);
  prism.translate(0, 0.5, 0);
  const tip = new THREE.ConeGeometry(1, 0.9, 6, 1);
  tip.translate(0, 1.45, 0);
  const parts = [prism, tip].map((g) => {
    const pos = g.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i += 1) {
      const t = Math.min(pos.getY(i) / 1.9, 1);
      colors.set([0.86 - 0.42 * t, 0.8 - 0.66 * t, 0.94 - 0.12 * t], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return g;
  });
  return mergeGeometries(parts);
}

/** 반으로 쪼갠 정동: 울퉁불퉁한 껍질, 띠 무늬 단면, 안쪽 가득 자란 자수정 */
function createGeode() {
  const R = 1.05;
  const group = new THREE.Group();
  const bowl = new THREE.Group();
  group.add(bowl);
  const noise = tileNoise(77, 8);

  // 껍질: 위쪽 반구(y ≥ 0)를 울퉁불퉁하게. 열린 쪽은 아래(y = 0 평면)
  const shellGeometry = new THREE.SphereGeometry(R, 56, 28, 0, Math.PI * 2, 0, Math.PI / 2);
  const pos = shellGeometry.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 1) {
    v.fromBufferAttribute(pos, i);
    const a = Math.atan2(v.z, v.x);
    const bump = 0.9 + 0.16 * fbm(noise, (a / (Math.PI * 2)) * 8 + 8, v.y * 4, 3);
    v.multiplyScalar(bump);
    v.y = Math.max(v.y, 0);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  shellGeometry.computeVertexNormals();
  const rind = stoneTexture();
  const shell = new THREE.Mesh(shellGeometry, new THREE.MeshStandardMaterial({ color: 0xb4a490, map: rind, bumpMap: rind, bumpScale: 2, roughness: 0.95 }));
  shell.castShadow = true;
  bowl.add(shell);
  const inside = new THREE.Mesh(
    new THREE.SphereGeometry(R * 0.84, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x3c1f5c, roughness: 0.6, side: THREE.BackSide })
  );
  bowl.add(inside);
  // 잘린 면: 바깥 껍질부터 안쪽까지 띠 무늬 (질감의 u 가 반지름 방향이 되게 고리 좌표를 고친다)
  const rimGeometry = new THREE.RingGeometry(R * 0.8, R * 1.0, 72, 6);
  const rimUv = rimGeometry.attributes.uv;
  const rimPos = rimGeometry.attributes.position;
  for (let i = 0; i < rimUv.count; i += 1) {
    const r = Math.hypot(rimPos.getX(i), rimPos.getY(i));
    rimUv.setXY(i, (r - R * 0.8) / (R * 0.2), 0.5);
  }
  const rim = new THREE.Mesh(rimGeometry, new THREE.MeshPhysicalMaterial({ map: agateTexture(), roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.15, side: THREE.DoubleSide }));
  rim.rotation.x = Math.PI / 2;
  bowl.add(rim);

  // 자수정: 안쪽 벽에서 가운데를 향해 자란다
  const COUNT = 240;
  const crystals = new THREE.InstancedMesh(
    amethystGeometry(),
    new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      color: 0xb47cff,
      roughness: 0.18,
      metalness: 0,
      clearcoat: 0.7,
      clearcoatRoughness: 0.05,
      emissive: 0x2a0650,
      emissiveIntensity: 0.6,
      flatShading: true,
    }),
    COUNT
  );
  const random = seededRandom(91);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const tips = [];
  const tint = new THREE.Color();
  for (let i = 0; i < COUNT; i += 1) {
    // 반구 안쪽 벽 위 한 점 (열린 면 가까이는 덜 자라게)
    const theta = random() * Math.PI * 2;
    const y = 0.04 + Math.sqrt(random()) * 0.92;
    const ring = Math.sqrt(1 - y * y);
    v.set(Math.cos(theta) * ring, y, Math.sin(theta) * ring).multiplyScalar(R * 0.84);
    dir.copy(v).normalize().negate();
    dir.x += (random() - 0.5) * 0.35;
    dir.z += (random() - 0.5) * 0.35;
    dir.y += (random() - 0.5) * 0.25;
    dir.normalize();
    q.setFromUnitVectors(up, dir);
    const length = 0.1 + random() * 0.14;
    const width = 0.06 + random() * 0.05;
    scale.set(width, length, width);
    m.compose(v, q, scale);
    crystals.setMatrixAt(i, m);
    // 결정마다 빛을 받는 각도가 달라 밝기가 조금씩 다르다
    tint.setScalar(0.55 + random() * 0.6);
    crystals.setColorAt(i, tint);
    if (i % 30 === 0) tips.push(v.clone().addScaledVector(dir, length * 1.9));
  }
  crystals.userData.body = BODIES.amethyst;
  crystals.castShadow = true;
  bowl.add(crystals);

  // 반짝임
  const sparkMaterial = new THREE.SpriteMaterial({ map: sparkleTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  const sparkles = tips.map((p) => {
    const s = new THREE.Sprite(sparkMaterial);
    s.position.copy(p);
    s.scale.setScalar(0.22);
    bowl.add(s);
    return s;
  });
  const glow = new THREE.PointLight(0xb070ff, 3, 2.6, 2);
  glow.position.set(0, 0.25, 0);
  bowl.add(glow);

  // 열린 면이 카메라 쪽 비스듬히 위를 보게 눕힌다
  bowl.rotation.x = -(Math.PI / 2 + 0.8);
  bowl.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(shell);
  bowl.position.y = -box.min.y - 0.02;
  return { group, crystals, sparkles };
}

/** 접시에 놓인 소금 결정들 (정육면체) */
function createSalt() {
  const group = new THREE.Group();
  const dish = new THREE.Mesh(
    new THREE.CylinderGeometry(0.8, 0.62, 0.14, 48),
    new THREE.MeshPhysicalMaterial({ color: 0x2b4f8a, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1 })
  );
  dish.position.y = 0.07;
  dish.castShadow = true;
  dish.receiveShadow = true;
  group.add(dish);
  const material = new THREE.MeshPhysicalMaterial({ color: 0xf4f8ff, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08, transparent: true, opacity: 0.93, emissive: 0x2a3550, emissiveIntensity: 0.3 });
  const cubes = [
    [0, 0, 0.32, 0.4],
    [0.36, 0.22, 0.2, -0.3],
    [-0.34, 0.18, 0.18, 0.9],
    [0.18, -0.36, 0.16, 0.2],
    [-0.22, -0.3, 0.13, -0.6],
    [0.46, -0.12, 0.1, 0.5],
  ];
  const pickables = [];
  for (const [x, z, small, turn] of cubes) {
    const size = small * 1.3;
    const cube = new THREE.Mesh(new RoundedBoxGeometry(size, size, size, 2, size * 0.08), material);
    cube.position.set(x, 0.14 + size / 2, z);
    cube.rotation.y = turn;
    cube.castShadow = true;
    cube.userData.body = BODIES.salt;
    group.add(cube);
    pickables.push(cube);
  }
  return { group, pickables };
}

/* ---------------- 돋보기 속 알갱이 ---------------- */

const LENS_R = 0.8;
const SPACING = 0.15;
const MAX_ATOMS = 140;

/** 돋보기 안 알갱이 자리: 결정마다 기운 바둑판을 깔고, 어느 결정에 먼저 닿는지로 나눈다.
   천천히 식으면 결정 하나가 렌즈를 가로질러 자라고, 빨리 식으면 작은 결정 셋이 만나 경계가 생긴다 */
function buildLattice(grainCount, out) {
  const random = seededRandom(grainCount * 31 + 7);
  const grains =
    grainCount === 1
      ? [{ x: -0.95, y: -0.55, angle: 0.18, t0: 0.1 }]
      : [
          { x: -0.5, y: 0.35, angle: 0.5, t0: 0.08 },
          { x: 0.45, y: 0.4, angle: -0.35, t0: 0.18 },
          { x: 0.05, y: -0.5, angle: 0.05, t0: 0.12 },
        ];
  const arriveAt = (g, x, y) => g.t0 + Math.hypot(x - g.x, y - g.y) * (grainCount === 1 ? 0.42 : 0.6);
  let n = 0;
  grains.forEach((g, gi) => {
    const c = Math.cos(g.angle);
    const s = Math.sin(g.angle);
    for (let i = -14; i <= 14; i += 1) {
      for (let j = -14; j <= 14; j += 1) {
        if (n >= MAX_ATOMS) return;
        const x = g.x + (i * c - j * s) * SPACING;
        const y = g.y + (i * s + j * c) * SPACING;
        if (Math.hypot(x, y) > LENS_R - 0.08) continue;
        const mine = arriveAt(g, x, y);
        if (grains.some((o, oi) => oi !== gi && arriveAt(o, x, y) < mine)) continue;
        // 다른 결정의 알갱이와 너무 붙은 경계 자리는 비운다
        let crowded = false;
        for (let k = 0; k < n && !crowded; k += 1) {
          if (out.grain[k] !== gi && Math.hypot(out.tx[k] - x, out.ty[k] - y) < SPACING * 0.8) crowded = true;
        }
        if (crowded) continue;
        const a = random() * Math.PI * 2;
        const r = SPACING * (0.25 + random() * 0.5);
        out.tx[n] = x;
        out.ty[n] = y;
        out.mx[n] = x + Math.cos(a) * r;
        out.my[n] = y + Math.sin(a) * r;
        out.arrive[n] = mine;
        out.grain[n] = gi;
        out.phase[n] = random() * Math.PI * 2;
        out.kind[n] = (i + j) & 1;
        n += 1;
      }
    }
  });
  out.count = n;
}

function createLens() {
  const group = new THREE.Group();
  const back = new THREE.Mesh(
    new THREE.CircleGeometry(LENS_R + 0.04, 56),
    new THREE.MeshBasicMaterial({ color: 0x0a1230, transparent: true, opacity: 0.9 })
  );
  back.userData.body = BODIES.atoms;
  group.add(back);
  const brass = new THREE.MeshStandardMaterial({ color: 0xd9a84a, metalness: 1, roughness: 0.28 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(LENS_R + 0.07, 0.07, 16, 72), brass);
  group.add(rim);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.9, 20), new THREE.MeshStandardMaterial({ color: 0x5a2e1c, roughness: 0.45 }));
  handle.position.y = -(LENS_R + 0.62);
  group.add(handle);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.14, 20), brass);
  collar.position.y = -(LENS_R + 0.18);
  group.add(collar);
  // 유리에 비친 빛 한 줄기
  const glare = new THREE.Mesh(
    new THREE.RingGeometry(LENS_R * 0.72, LENS_R * 0.8, 40, 1, 1.9, 0.9),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  glare.position.z = 0.06;
  group.add(glare);

  const atoms = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.058, 14, 10),
    new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.05, emissive: 0x222222 }),
    MAX_ATOMS
  );
  const gold = new THREE.Color(0xffc94d);
  const blue = new THREE.Color(0x66c8ff);
  for (let i = 0; i < MAX_ATOMS; i += 1) atoms.setColorAt(i, i % 2 ? blue : gold);
  atoms.position.z = 0.03;
  atoms.frustumCulled = false;
  group.add(atoms);

  const lattice = {
    count: 0,
    tx: new Float32Array(MAX_ATOMS),
    ty: new Float32Array(MAX_ATOMS),
    mx: new Float32Array(MAX_ATOMS),
    my: new Float32Array(MAX_ATOMS),
    arrive: new Float32Array(MAX_ATOMS),
    grain: new Uint8Array(MAX_ATOMS),
    phase: new Float32Array(MAX_ATOMS),
    kind: new Uint8Array(MAX_ATOMS),
  };
  return { group, back, atoms, lattice, colors: [gold, blue] };
}

const smoothstep = (a, b, x) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

/* ---------------- 장면 ---------------- */

export function createScene({ canvas, overlay, complete, signal }) {
  const scene = new THREE.Scene();
  useStudioLight(scene, 0.35);
  scene.fog = new THREE.Fog(0x0d1122, 16, 34);
  scene.add(createSkyDome({ top: 0x04060e, horizon: 0x161b30, bottom: 0x0d1122, exponent: 0.7 }));
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 400);
  const controls = createOrbitControls(camera, canvas, { minDistance: 5, maxDistance: 28 });
  controls.maxPolarAngle = 1.35; // 탁자 밑으로 내려가지 않게
  const framing = {
    direction: new THREE.Vector3(0, 0.82, 1).normalize(),
    wideTargetX: 0,
    narrowTargetX: 0,
    wideDistance: 11,
    narrowDistance: 16,
    targetY: 0.5,
    narrowTargetY: 0.7,
  };

  scene.add(new THREE.HemisphereLight(0x9fb4e0, 0x1a1410, 0.4));
  const key = new THREE.DirectionalLight(0xfff0dc, 2.3);
  key.position.copy(SUN_DIR).multiplyScalar(14);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 });
  key.shadow.bias = -0.0008;
  scene.add(key);
  const rimLight = new THREE.DirectionalLight(0x7aa0ff, 1.1);
  rimLight.position.set(5, 4, -9);
  scene.add(rimLight);
  const magmaLight = new THREE.PointLight(0xff7a2a, 0, 10, 2);
  magmaLight.position.set(0, 1.8, 0);
  scene.add(magmaLight);

  const tableMap = slateTexture();
  const table = new THREE.Mesh(
    new THREE.CircleGeometry(18, 72),
    new THREE.MeshStandardMaterial({ color: 0x8890a8, map: tableMap, bumpMap: tableMap, bumpScale: 0.6, roughness: 0.7 })
  );
  table.rotation.x = -Math.PI / 2;
  table.receiveShadow = true;
  scene.add(table);

  /* ---- 돌 접시와 돌 조각 ---- */
  scene.add(createBasin());
  const uniforms = {
    uTau: { value: 0 },
    uCell: { value: 0.1 },
    uFreeze: { value: 2 },
    uDark: { value: 0 },
    uVesicle: { value: 0 },
    uTime: { value: 0 },
  };
  const topMaterial = crystalMaterial(uniforms);
  const sideMaterial = new THREE.MeshStandardMaterial({ color: 0x6a5c54, map: stoneTexture(), roughness: 0.85 });
  // 상자 면 차례: +x, -x, +y(윗면), -y, +z, -z
  const slab = new THREE.Mesh(new THREE.BoxGeometry(SLAB, 0.22, SLAB), [sideMaterial, sideMaterial, topMaterial, sideMaterial, sideMaterial, sideMaterial]);
  slab.castShadow = true;
  slab.receiveShadow = true;
  slab.userData.body = BODIES.magma;
  scene.add(slab);

  const embers = createPuffs(90, { color: 0xffa040, size: 0.05, blending: THREE.AdditiveBlending });
  scene.add(embers.points);
  const emberFrom = new THREE.Vector3();

  /* ---- 돋보기 ---- */
  const lens = createLens();
  scene.add(lens.group);
  const atomMatrix = new THREE.Matrix4();

  /* ---- 정동과 소금 ---- */
  const geode = createGeode();
  scene.add(geode.group);
  const salt = createSalt();
  scene.add(salt.group);

  const pickTargets = [slab, lens.back, geode.crystals, ...salt.pickables];

  /* ---- 이름표·정보판 ---- */
  const labels = {
    rock: createLabel(overlay, "", "warm"),
    lens: createLabel(overlay, "🔍 알갱이 확대", "season"),
    geode: createLabel(overlay, "자수정 정동", "night"),
    salt: createLabel(overlay, "소금 결정", "low"),
  };

  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.innerHTML = `
    <p class="hud__place"></p>
    <div class="hud__actions" role="group" aria-label="마그마 색">
      <button type="button" class="hud__btn" data-dark="0" aria-pressed="true">밝은 마그마</button>
      <button type="button" class="hud__btn" data-dark="1" aria-pressed="false">어두운 마그마</button>
    </div>
    <p class="hud__value"></p>
    <svg class="gauge" viewBox="0 0 200 34" role="img" aria-label="굳은 정도">
      <defs><linearGradient id="crystals-cool" x1="0" x2="1"><stop offset="0" stop-color="#ffd166"/><stop offset="0.5" stop-color="#ff6a1a"/><stop offset="1" stop-color="#8a7f86"/></linearGradient></defs>
      <rect width="200" height="34" fill="#0d1436"/>
      <text x="8" y="13" font-size="10" fill="#bfe8ff">굳은 정도</text>
      <text class="g-text" x="192" y="13" font-size="10" fill="#ffe08a" text-anchor="end"></text>
      <rect x="8" y="19" width="184" height="9" rx="4.5" fill="#1e2a5c"/>
      <rect class="g-bar" x="8" y="19" height="9" rx="4.5" fill="url(#crystals-cool)"/>
    </svg>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const hudPlace = hud.querySelector(".hud__place");
  const hudValue = hud.querySelector(".hud__value");
  const hudSub = hud.querySelector(".hud__sub");
  const gBar = hud.querySelector(".g-bar");
  const gText = hud.querySelector(".g-text");
  const darkButtons = [...hud.querySelectorAll("[data-dark]")];

  /* ---- 상태 ---- */
  let cooling = -1;
  let dark = false;
  let rock = null;
  let latticeGrains = 0;
  let tau = 0;
  let phase = "grow"; // grow → hold(들어 올려 보여 주기) → remelt(다시 녹기) → grow
  let holdTime = 0;
  let lift = 0;
  let preview = false; // 막대·버튼으로 바꾼 뒤 멈춰 있는 동안 다 굳은 결과를 바로 보여 준다
  let paused = false;
  let elapsed = 0;
  let meltClock = 0;
  let shownPercent = -1;
  let shownRockText = "";
  const anchor = new THREE.Vector3();
  const camUp = new THREE.Vector3();
  const size = { width: 0, height: 0 };

  function applySettings(newCooling, newDark) {
    cooling = newCooling;
    dark = newDark;
    rock = igneousRock(cooling, dark);
    const glass = glassFraction(cooling);
    uniforms.uCell.value = crystalSizeMm(cooling) / SLAB_MM;
    // 유리가 많을수록 녹은 곳이 일찍 그대로 굳어 버린다
    uniforms.uFreeze.value = glass > 0 ? THREE.MathUtils.lerp(0.95, 0.05, glass) : 2;
    uniforms.uDark.value = dark ? 1 : 0;
    uniforms.uVesicle.value = dark && cooling >= DEEP_UNTIL ? 1 - glass : 0;
    sideMaterial.color.set(dark ? 0x3a3634 : 0x8a7a70);
    const grains = cooling < DEEP_UNTIL ? 1 : 3;
    if (grains !== latticeGrains) {
      latticeGrains = grains;
      buildLattice(grains, lens.lattice);
      lens.atoms.count = lens.lattice.count;
      for (let i = 0; i < lens.lattice.count; i += 1) lens.atoms.setColorAt(i, lens.colors[lens.lattice.kind[i]]);
      lens.atoms.instanceColor.needsUpdate = true;
    }
    darkButtons.forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.dark === "1") === dark)));
    const deep = cooling < DEEP_UNTIL;
    const isGlass = rock.group === "화산 유리";
    hudPlace.textContent = deep ? "🕳️ 땅속 깊은 곳의 마그마" : isGlass ? "💨 순식간에 식은 용암" : "🌋 땅 위로 흘러나온 용암";
    hudValue.textContent = `${rock.name} · ${isGlass ? "결정이 거의 없어요" : `결정 ${crystalSizeText(crystalSizeMm(cooling))}`}`;
    hudSub.textContent = deep ? "실제로는 수만 년 넘게 천천히 식어요" : isGlass ? "알갱이가 줄 설 틈 없이 굳어요" : "실제로는 며칠~몇 년 만에 식어요";
  }

  /** 다시 녹였다가 처음부터 굳힌다 */
  function restart() {
    phase = tau > 0 ? "remelt" : "grow";
    holdTime = 0;
  }

  /** 설정을 바꿨을 때: 멈춰 있으면 다 굳은 결과를 바로, 움직이는 중이면 다시 녹여서 굳히기 */
  function changed() {
    if (paused) {
      preview = true;
      tau = 1;
      phase = "hold";
      holdTime = 0;
    } else {
      restart();
    }
  }

  darkButtons.forEach((button) =>
    button.addEventListener(
      "click",
      () => {
        const wantDark = button.dataset.dark === "1";
        if (wantDark === dark) return;
        applySettings(cooling, wantDark);
        changed();
      },
      { signal }
    )
  );

  function updateLens(heat) {
    const L = lens.lattice;
    const limit = Math.min(tau, uniforms.uFreeze.value);
    const meltAmp = SPACING * 0.45 * (0.35 + 0.65 * heat);
    const solidAmp = SPACING * 0.07 * heat;
    for (let i = 0; i < L.count; i += 1) {
      const t = smoothstep(L.arrive[i], L.arrive[i] + 0.06, limit);
      const ph = L.phase[i];
      // 녹은 알갱이는 이리저리 흔들리고(유리로 굳으면 그 자리에 멈춘다), 줄 선 알갱이는 제자리에서 살짝 떤다
      const mx = L.mx[i] + Math.sin(meltClock * 3.1 + ph) * meltAmp;
      const my = L.my[i] + Math.cos(meltClock * 2.7 + ph * 1.7) * meltAmp;
      const sx = L.tx[i] + Math.sin(elapsed * 9 + ph) * solidAmp;
      const sy = L.ty[i] + Math.cos(elapsed * 8 + ph) * solidAmp;
      atomMatrix.makeTranslation(mx + (sx - mx) * t, my + (sy - my) * t, 0);
      lens.atoms.setMatrixAt(i, atomMatrix);
    }
    lens.atoms.instanceMatrix.needsUpdate = true;
  }

  function showProgress() {
    const percent = Math.round(tau * 100);
    if (percent === shownPercent) return;
    shownPercent = percent;
    gBar.setAttribute("width", Math.max(9, 184 * tau).toFixed(1));
    gText.textContent = percent >= 100 ? "다 굳었어요" : `식는 중 ${percent}%`;
    hud.dataset.time = percent >= 100 ? "day" : "sunset";
  }

  function layout(width, height) {
    // 좁은 화면에서는 정동과 소금을 접시 앞으로, 돋보기를 왼쪽으로 옮긴다: 양옆이 잘리지 않고 오른쪽 위 정보판에 가리지 않게
    const wide = THREE.MathUtils.clamp((width / height - 0.85) / 0.75, 0, 1);
    const lerp = (a, b) => THREE.MathUtils.lerp(a, b, wide);
    geode.group.position.set(lerp(-1.6, -4.6), 0, lerp(3.4, -0.7));
    salt.group.position.set(lerp(2.0, 4.1), 0, lerp(3.5, 1.2));
    lens.group.position.set(lerp(-1.3, 1.9), lerp(2.4, 2.7), lerp(-1.4, -0.6));
  }

  applySettings(0.25, false);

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
      layout(width, height);
      applyResponsiveFraming(camera, controls, width, height, framing);
    },

    update(dt, state) {
      paused = state.paused;
      if (state.slider / 100 !== cooling) {
        applySettings(state.slider / 100, dark);
        changed();
      }
      if (!paused && preview) {
        preview = false;
        restart();
      }
      const step = paused ? 0 : dt;
      elapsed += step;

      if (phase === "grow") {
        tau = Math.min(tau + step / GROW, 1);
        if (tau >= 1) {
          phase = "hold";
          holdTime = 0;
        }
      } else if (phase === "hold") {
        holdTime += step;
        if (holdTime > HOLD) phase = "remelt";
      } else {
        tau = Math.max(tau - step / REMELT, 0);
        if (tau <= 0) phase = "grow";
      }
      if (tau < uniforms.uFreeze.value) meltClock += step;

      // 다 굳으면 돌 조각을 들어 올려 비스듬히 세우고 매끈하게 간 면을 보여 준다
      const showing = phase === "hold" ? 1 : 0;
      lift += (showing - lift) * Math.min(1, (preview ? 12 : 2.2) * dt);
      slab.position.y = SLAB_Y - 0.11 + lift * LIFT;
      slab.rotation.x = lift * 0.2;
      topMaterial.clearcoat = lift;

      uniforms.uTau.value = tau;
      uniforms.uTime.value = elapsed;
      const finished = tau >= 1;
      if (finished) {
        if (crystalSizeMm(cooling) >= BIG_MM) complete("big");
        if (rock.id === "basalt") complete("basalt");
      }

      // 녹은 마그마의 빛: 녹은 곳이 남아 있는 동안만
      const melt = tau < uniforms.uFreeze.value ? 1 - tau : 0;
      const heat = Math.max(1 - tau, 0);
      magmaLight.intensity = 26 * melt * melt + 6 * heat * heat;
      if (step > 0 && melt > 0.15 && Math.random() < melt * 0.7) {
        emberFrom.set((Math.random() - 0.5) * SLAB * 0.9, slab.position.y + 0.12, (Math.random() - 0.5) * SLAB * 0.9);
        embers.burst(emberFrom, 1, () => [(Math.random() - 0.5) * 0.2, 0.5 + Math.random() * 0.6, (Math.random() - 0.5) * 0.2], 1.6);
      }
      embers.step(dt, -0.15, 0.6);

      slab.userData.body = tau < 0.35 && melt > 0.5 ? BODIES.magma : BODIES[rock.id];
      showProgress();

      // 돋보기는 늘 카메라를 마주 본다
      lens.group.quaternion.copy(camera.quaternion);
      updateLens(heat);

      // 자수정 반짝임
      geode.sparkles.forEach((s, i) => {
        const twinkle = Math.max(0, Math.sin(elapsed * 1.7 + i * 2.1));
        s.scale.setScalar(0.06 + 0.22 * twinkle ** 3);
      });

      controls.update();

      const near = !isZoomedOut(controls, 1.6);
      const rockText = finished ? rock.name : melt > 0.5 ? "🔥 녹은 마그마" : rock.group === "화산 유리" ? "유리로 굳는 중" : "결정이 자라는 중";
      if (rockText !== shownRockText) {
        shownRockText = rockText;
        labels.rock.el.textContent = rockText;
        labels.rock.el.classList.toggle("label--day", finished);
        labels.rock.el.classList.toggle("label--warm", !finished);
      }
      labels.rock.place(anchor.set(0, slab.position.y + 0.2, SLAB / 2 + 0.55), camera, size.width, size.height, true, 14);
      camUp.setFromMatrixColumn(camera.matrixWorld, 1);
      labels.lens.place(anchor.copy(lens.group.position).addScaledVector(camUp, LENS_R + 0.38), camera, size.width, size.height, near);
      labels.geode.place(anchor.copy(geode.group.position).setY(2.35), camera, size.width, size.height, near);
      labels.salt.place(anchor.copy(salt.group.position).setY(0.95), camera, size.width, size.height, near);
      liftAbove(labels.lens, labels.rock);
    },
  };
}
