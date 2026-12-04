import * as THREE from "three";
import { applyResponsiveFraming, createLabel, createOrbitControls, isZoomedOut, liftAbove } from "../../../shared/three/stage.js";
import { createPuffs, createSkyDome, paintTexture, useStudioLight } from "../../../shared/three/look.js";
import { millionYearsText, OPEN_MA, oceanWidthKm, SPREAD_CM_PER_YEAR } from "../../../shared/earth.js";

/* 땅을 네모나게 잘라 낸 덩어리(앞면 z=0 이 자른 면). 가운데(x=0)가 해령이고, 남아메리카는 왼쪽, 아프리카는 오른쪽으로 멀어진다.
   남아메리카 서쪽 끝에는 해구가 있어 태평양 쪽 바다판(나스카판)이 대륙 밑으로 들어간다.
   모든 모양은 시간(uMa)만으로 정해지는 식이라 셰이더가 매 프레임 그린다: 막대를 앞뒤로 움직여도 똑같이 되돌아온다 */

const HALF_W = 11; // 땅 덩어리 절반 너비
const DEPTH = 5.5; // 앞뒤 길이
const BOTTOM = -5;
const SA_W = 4.2; // 남아메리카 너비 (해구 ~ 동쪽 해안)
const LAND = 0.3; // 대륙 평지 높이 (바닷물 높이 = 0)
const DRIFT_MAX = 4.6; // 지금까지 해령에서 한쪽 판이 움직인 화면 거리
const V = DRIFT_MAX / OPEN_MA; // 대서양 쪽 판의 빠르기 (화면 단위 / 백만 년)
const NAZCA_CM = 5; // 나스카판이 남아메리카 쪽으로 오는 빠르기(cm/년). 남아메리카와 합쳐 1년에 약 7cm씩 가까워진다
const VN = (V * NAZCA_CM) / SPREAD_CM_PER_YEAR;
const RIDGE_N = -12.5; // 나스카판이 생기는 태평양 쪽 해령 (화면 왼쪽 밖)
const TRENCH_Y = -1.75; // 해구 바닥
const DIP = 1.5; // 들어가는 판의 기울기
const BEND_L = 1.2; // 해구에서 판이 휘어지는 구간
const VOLCANO_P = 1.37; // 해구에서 화산까지: 들어간 판이 깊이 -2.9(약 100km 깊이로 친다)에 닿는 곳
const CRUST_BASE = -1.2; // 대륙 지각 바닥
const LITHO_BASE = -1.7; // 대륙판 바닥
const CRATER_Y = 1.32; // 맨 앞 화산 분화구 높이 (연기가 나오는 곳)
const AUTO_SPEED = 6; // 스스로 흐를 때 1초에 몇 백만 년
const REST = 3; // 지금에 닿으면 잠깐 쉬었다가 처음부터
const SUN_DIR = new THREE.Vector3(-5, 9, 7).normalize();

const bend = (z) => 0.42 * Math.sin(z * 0.8) + 0.16 * Math.sin(z * 1.9); // 해안선·해령이 함께 굽은 모양 (앞면 z=0 에서는 0)
const seaDepth = (age) => -(0.42 + 0.075 * Math.sqrt(Math.max(age, 0)));
const plateThick = (age) => 0.18 + 0.05 * Math.sqrt(Math.max(age, 0));
const nazcaAge = (u) => (u - RIDGE_N) / VN;
const slabTop = (p) => (p < BEND_L ? TRENCH_Y - (DIP * p * p) / (2 * BEND_L) : TRENCH_Y - DIP * (p - BEND_L / 2));

const glsl = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(v));
const CONSTANTS = Object.entries({ SA_W, LAND, V, VN, RIDGE_N, TRENCH_Y, DIP, BEND_L, VOLCANO_P, CRUST_BASE, LITHO_BASE, BOTTOM })
  .map(([name, value]) => `const float PL_${name} = ${glsl(value)};`)
  .join("\n");

/* 땅 모양: 위 JS 함수와 같은 식. u 는 굽은 해안선을 편 가로 좌표(판 좌표), z 는 앞뒤 */
const COMMON = /* glsl */ `
  uniform float uD; // 해령에서 한쪽 판이 움직인 화면 거리
  uniform float uMa; // 흐른 시간(백만 년)
  uniform float uFlow; // 맨틀 흐름 무늬 위치
  ${CONSTANTS}

  float plHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float plNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(plHash(i), plHash(i + vec2(1.0, 0.0)), f.x), mix(plHash(i + vec2(0.0, 1.0)), plHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float plFbm(vec2 p) {
    float s = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      s += a * plNoise(p);
      p = p * 2.03 + 17.0;
      a *= 0.5;
    }
    return s / 0.9375;
  }

  float plBend(float z) { return 0.42 * sin(z * 0.8) + 0.16 * sin(z * 1.9); }
  // 바다 밑바닥은 오래될수록 식어서 깊어지고, 판도 두꺼워진다
  float plSeaDepth(float age) { return -(0.42 + 0.075 * sqrt(max(age, 0.0))); }
  float plThick(float age) { return 0.18 + 0.05 * sqrt(max(age, 0.0)); }
  float plNazcaAge(float u) { return (u - PL_RIDGE_N) / PL_VN; }
  float plAtlanticAge(float u) { return min(abs(u), uD) / PL_V; }
  float plTrenchX() { return -uD - PL_SA_W; }
  float plSlabTop(float p) {
    return p < PL_BEND_L ? PL_TRENCH_Y - PL_DIP * p * p / (2.0 * PL_BEND_L) : PL_TRENCH_Y - PL_DIP * (p - 0.5 * PL_BEND_L);
  }
  float plSlabSlope(float p) { return PL_DIP * clamp(p / PL_BEND_L, 0.0, 1.0); }

  // 꼭대기가 오목한 화산 하나
  float plCone(vec2 d, float r, float h) {
    float k = length(d) / r;
    return h * pow(max(1.0 - k, 0.0), 1.4) - 0.35 * h * (1.0 - smoothstep(0.0, 0.2, k));
  }

  // 남아메리카: 해구 안쪽 벽, 안데스산맥, 해구와 나란히 줄지은 화산
  float plLandSA(float u, float z) {
    float q = u + uD;
    float p = q + PL_SA_W;
    float hills = PL_LAND + 0.12 * (plFbm(vec2(q * 1.2, z * 1.2)) - 0.3);
    float andes = 0.46 * exp(-pow((p - PL_VOLCANO_P - 0.1) / 0.6, 2.0)) * (0.55 + 0.7 * plFbm(vec2(q * 2.6 + 7.0, z * 1.8)));
    float cones = plCone(vec2(p - PL_VOLCANO_P, z), 0.85, 0.8)
      + plCone(vec2(p - PL_VOLCANO_P - 0.12, z + 2.2), 0.6, 0.5)
      + plCone(vec2(p - PL_VOLCANO_P + 0.06, z + 4.3), 0.7, 0.62);
    return mix(PL_TRENCH_Y + 0.05, hills + andes, smoothstep(0.0, 0.6, p)) + cones;
  }

  float plLandAF(float u, float z) {
    float q = u - uD;
    return PL_LAND + 0.14 * (plFbm(vec2(q * 1.1 + 31.0, z * 1.1)) - 0.3) + 0.18 * smoothstep(2.5, 6.0, q) * plFbm(vec2(q * 2.2, z * 2.2 + 5.0));
  }

  // 대서양 바닥: 해령 가운데 갈라진 골짜기. 결(작은 언덕)은 생긴 때를 따라 판과 함께 움직인다
  float plOceanFloor(float u, float z) {
    float age = plAtlanticAge(u);
    float h = plSeaDepth(age) + 0.06 * (plNoise(vec2((uMa - age) * 0.45, z * 1.4)) - 0.5);
    h -= 0.1 * exp(-u * u / 0.006);
    // 막 갈라진 땅은 아직 물 위의 골짜기(열곡)이고, 벌어질수록 바다 밑으로 내려간다
    return mix(PL_LAND - 0.14, h, smoothstep(0.0, 0.6, uD));
  }

  float plSurface(float u, float z) {
    float xT = plTrenchX();
    if (u < xT) {
      float age = plNazcaAge(u);
      float h = plSeaDepth(age) + 0.06 * (plNoise(vec2((uMa - age) * 0.45, z * 1.4 + 9.0)) - 0.5);
      float k = smoothstep(xT - 1.3, xT, u);
      return mix(h, PL_TRENCH_Y, k * k);
    }
    float sa = 1.0 - smoothstep(-uD - 0.9, -uD + 0.05, u);
    float af = smoothstep(uD - 0.05, uD + 0.9, u);
    float h = plOceanFloor(u, z);
    if (sa > 0.0) h = mix(h, plLandSA(u, z), sa);
    if (af > 0.0) h = mix(h, plLandAF(u, z), af);
    return h;
  }

  // 바다 밑바닥 암석의 나이 색: 갓 생긴 곳은 빨강, 오래될수록 파랑
  vec3 plAgeColor(float a) {
    vec3 c = mix(vec3(1.0, 0.34, 0.24), vec3(1.0, 0.62, 0.22), smoothstep(0.0, 20.0, a));
    c = mix(c, vec3(0.98, 0.86, 0.36), smoothstep(20.0, 45.0, a));
    c = mix(c, vec3(0.52, 0.82, 0.44), smoothstep(45.0, 75.0, a));
    c = mix(c, vec3(0.3, 0.68, 0.84), smoothstep(75.0, 105.0, a));
    return mix(c, vec3(0.42, 0.44, 0.86), smoothstep(105.0, 135.0, a));
  }
  // 암석이 굳을 때의 지구 자석 방향(줄무늬): 생긴 때(birth)마다 들쭉날쭉한 간격으로 뒤바뀐다
  float plPolarity(float birth) { return mod(floor(birth / 6.0 + 0.45 * sin(birth * 0.23)), 2.0); }
`;

/* ---------------- 땅 윗면: 평평한 판을 셰이더에서 들어 올린다 ---------------- */

const SURFACE_PARS = /* glsl */ `
  ${COMMON}
  varying vec3 vPlate; // 판 좌표 u, 높이, z
`;

const SURFACE_BEGIN = /* glsl */ `
  float plateU = position.x - plBend(position.z);
  float plateH = plSurface(plateU, position.z);
  vec3 transformed = vec3(position.x, plateH, position.z);
  vPlate = vec3(plateU, plateH, position.z);
`;

// 이웃한 높이로 기울기를 구해 빛이 비탈에 맞게 비친다
const SURFACE_NORMAL = /* glsl */ `
  float ne = 0.03;
  float hx = plSurface(position.x + ne - plBend(position.z), position.z) - plSurface(position.x - ne - plBend(position.z), position.z);
  float hz = plSurface(position.x - plBend(position.z + ne), position.z + ne) - plSurface(position.x - plBend(position.z - ne), position.z - ne);
  vec3 objectNormal = normalize(vec3(-hx, 2.0 * ne, -hz));
`;

const SURFACE_COLOR = /* glsl */ `
  vec3 plSurfaceColor(float u, float z, float h) {
    float xT = plTrenchX();
    bool sa = u < 0.0;
    float q = sa ? u + uD : u - uD;
    float n = plFbm(vec2(q * 5.0, z * 5.0));
    if (u < xT || abs(u) < uD) {
      float age = u < xT ? plNazcaAge(u) : plAtlanticAge(u);
      return plAgeColor(age) * (0.8 + 0.2 * plPolarity(uMa - age)) * (0.9 + 0.12 * n);
    }
    // 물에 잠긴 대륙 가장자리(대륙붕)
    if (h < 0.0) return mix(vec3(0.34, 0.38, 0.36), vec3(0.8, 0.74, 0.54), smoothstep(-0.7, 0.0, h)) * (0.9 + 0.15 * n);
    vec3 low = sa
      ? mix(vec3(0.18, 0.42, 0.18), vec3(0.36, 0.56, 0.24), n)
      : mix(vec3(0.56, 0.58, 0.28), vec3(0.84, 0.7, 0.44), smoothstep(0.35, 0.75, plFbm(vec2(q * 0.8 + 3.0, z * 0.8))));
    vec3 c = mix(vec3(0.92, 0.84, 0.6), low, smoothstep(0.02, 0.07, h));
    c = mix(c, vec3(0.52, 0.43, 0.36) * (0.85 + 0.3 * n), smoothstep(0.5, 0.78, h));
    c = mix(c, vec3(0.3, 0.27, 0.27) * (0.85 + 0.3 * n), smoothstep(0.9, 1.05, h));
    return mix(c, vec3(0.96, 0.97, 1.0), smoothstep(1.16, 1.24, h) * step(0.62, n + 0.3));
  }

  // 해령 꼭대기 틈과 맨 앞 화산 분화구는 마그마 빛으로 빛난다
  vec3 plSurfaceGlow(float u, float z) {
    float ridge = exp(-u * u / 0.004) * 0.8;
    float p = u + uD + PL_SA_W;
    float crater = 1.0 - smoothstep(0.05, 0.16, length(vec2(p - PL_VOLCANO_P, z)));
    return vec3(1.0, 0.36, 0.08) * (ridge + crater * 1.8);
  }
`;

/** 평평한 판 재질에 땅 모양 식을 넣는다. 그림자 재질에도 같은 모양을 넣어야 그림자가 맞는다 */
function shapeMaterial(material, uniforms, key, { color = false } = {}) {
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${SURFACE_PARS}`)
      .replace("#include <begin_vertex>", SURFACE_BEGIN);
    if (!color) return;
    shader.vertexShader = shader.vertexShader.replace("#include <beginnormal_vertex>", SURFACE_NORMAL);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${SURFACE_PARS}\n${SURFACE_COLOR}`)
      .replace("vec4 diffuseColor = vec4( diffuse, opacity );", "vec4 diffuseColor = vec4( pow(plSurfaceColor(vPlate.x, vPlate.z, vPlate.y), vec3(2.2)), opacity );")
      .replace("vec3 totalEmissiveRadiance = emissive;", "vec3 totalEmissiveRadiance = emissive + plSurfaceGlow(vPlate.x, vPlate.z);");
  };
  return material;
}

/* ---------------- 자른 면: 판·맨틀·마그마를 층마다 칠한다 ---------------- */

const FACE_VERTEX = /* glsl */ `
  ${COMMON}
  attribute float aTop; // 1 = 윗변(땅 높이로 올린다), 0 = 바닥
  attribute float aShade;
  varying vec3 vPlate;
  varying float vH;
  varying float vShade;
  void main() {
    float u = position.x - plBend(position.z);
    float h = plSurface(u, position.z);
    vec3 p = position;
    if (aTop > 0.5) p.y = max(h, 0.0); // 바다 위쪽은 바닷물 높이까지
    vPlate = vec3(u, p.y, position.z);
    vH = h;
    vShade = aShade;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const FACE_FRAGMENT = /* glsl */ `
  ${COMMON}
  varying vec3 vPlate;
  varying float vH;
  varying float vShade;

  // 맨틀 대류: 타원을 따라 도는 꼬리 달린 줄. 머리 쪽이 밝아 도는 방향이 보인다 (dir 1 = 시계 반대)
  float plStreak(vec2 at, vec2 c, vec2 r, float dir, float n) {
    vec2 e = (at - c) / r;
    float rho = max(length(e), 1e-4);
    float grad = length(e / r) / rho; // 타원 둘레까지 실제 거리로 바꿔 줄 굵기를 고르게
    float w = fract(dir * atan(e.y, e.x) / 6.28318 * n - uFlow);
    float head = smoothstep(0.0, 0.42, w) * (1.0 - smoothstep(0.42, 0.5, w));
    float outer = 1.0 - smoothstep(0.03, 0.06, abs(rho - 0.68) / grad);
    float inner = 1.0 - smoothstep(0.025, 0.05, abs(rho - 0.34) / grad);
    return (outer + 0.5 * inner) * head;
  }

  vec3 plMantle(float u, float y) {
    float xT = plTrenchX();
    float t = clamp((-y - 1.4) / 3.6, 0.0, 1.0);
    vec3 c = mix(vec3(0.96, 0.56, 0.25), vec3(0.62, 0.18, 0.09), t);
    c *= 0.86 + 0.22 * plFbm(vec2(u * 1.8, y * 2.4));
    // 해령 아래로 뜨거운 맨틀이 솟아오른다
    float plume = exp(-u * u / (0.25 + 0.12 * (y - PL_BOTTOM)));
    c = mix(c, vec3(1.0, 0.82, 0.45), plume * 0.55);
    vec2 at = vec2(u, y);
    float s = plStreak(at, vec2(5.5, -3.35), vec2(5.5, 1.35), -1.0, 7.0)
      + plStreak(at, vec2((xT + 0.3) * 0.5, -3.35), vec2(-(xT + 0.3) * 0.5, 1.35), 1.0, 5.0)
      + plStreak(at, vec2((PL_RIDGE_N + xT) * 0.5, -3.35), vec2((xT - PL_RIDGE_N) * 0.5, 1.35), -1.0, 5.0);
    return c + vec3(1.0, 0.93, 0.75) * s * 0.6;
  }

  vec3 plMagma(float y) {
    return mix(vec3(1.0, 0.42, 0.08), vec3(1.0, 0.86, 0.42), 0.5 + 0.5 * sin(y * 14.0 - uFlow * 30.0));
  }

  // 판의 자른 면: 맨 위 바다 지각(줄무늬), 그 아래 판의 나머지, 더 아래는 맨틀
  vec3 plPlate(float u, float y, float d, float age, float stretch) {
    float crust = 0.12 * stretch;
    float thick = plThick(age) * stretch;
    if (d > thick) return plMantle(u, y);
    vec3 c = d < crust
      ? plAgeColor(age) * (0.72 + 0.2 * plPolarity(uMa - age))
      : vec3(0.42, 0.35, 0.33) * (0.9 + 0.15 * plFbm(vec2(u * 6.0, y * 6.0)));
    float line = min(abs(d - crust), thick - d) / stretch;
    return c * mix(0.7, 1.0, smoothstep(0.0, 0.015, line));
  }

  vec3 plContinent(float u, float y, float z, float h, float xT) {
    bool sa = u < 0.0;
    float q = sa ? u + uD : u - uD;
    float p = u - xT;
    float d = h - y;
    if (sa) {
      // 해구에서 비스듬히 들어가는 바다판: 깊이 내려갈수록 맨틀에 데워진다
      float top = plSlabTop(p);
      float stretch = sqrt(1.0 + pow(plSlabSlope(p), 2.0));
      float ageT = plNazcaAge(xT);
      if (y <= top) {
        float age = ageT + p * stretch / PL_VN;
        vec3 c = plPlate(u, y, top - y, age, stretch);
        return mix(c, plMantle(u, y), 0.5 * (1.0 - smoothstep(PL_BOTTOM, -2.4, y)));
      }
    }
    float n = plFbm(vec2(q * 3.0, y * 5.0));
    vec3 c;
    if (y > PL_CRUST_BASE) {
      float bands = 0.5 + 0.5 * sin(y * 30.0 + plFbm(vec2(q * 1.4, y * 1.5)) * 7.0);
      c = (sa ? vec3(0.8, 0.64, 0.54) : vec3(0.82, 0.66, 0.5)) * (0.84 + 0.1 * bands + 0.14 * n);
      c = mix(c, vec3(0.66, 0.52, 0.38) * (0.9 + 0.2 * n), 1.0 - smoothstep(0.18, 0.24, d)); // 위쪽 퇴적층
      // 화산: 용암과 화산재가 번갈아 쌓인 층
      float coneK = abs(p - PL_VOLCANO_P) / 0.85;
      if (sa && coneK < 1.0 && d < 0.62 * (1.0 - coneK) && y > 0.4) {
        c = fract(d / 0.09) < 0.5 ? vec3(0.34, 0.3, 0.31) : vec3(0.58, 0.38, 0.28);
        c *= 0.9 + 0.15 * n;
      } else if (h > 0.0) {
        c = mix(c, sa ? vec3(0.3, 0.58, 0.26) : vec3(0.62, 0.6, 0.3), 1.0 - smoothstep(0.02, 0.04, d)); // 겉흙과 풀
      }
    } else if (y > PL_LITHO_BASE) {
      c = vec3(0.5, 0.4, 0.36) * (0.9 + 0.15 * n);
    } else {
      c = plMantle(u, y);
    }
    float line = min(abs(y - PL_CRUST_BASE), abs(y - PL_LITHO_BASE));
    c *= mix(0.72, 1.0, smoothstep(0.0, 0.015, line));

    // 들어간 판이 깊이 내려가면 물이 빠져나와 맨틀을 녹이고, 그 마그마가 화산까지 올라간다 (맨 앞 화산만 자른 면에 보인다)
    if (sa && z > -0.6) {
      float src = plSlabTop(PL_VOLCANO_P);
      if (y > src - 0.05 && y < h) {
        float axis = PL_VOLCANO_P + 0.07 * sin(y * 4.0 + 1.3) * (1.0 - smoothstep(src, 0.0, y));
        float w = mix(0.13, 0.045, smoothstep(src, -0.4, y));
        float dist = abs(p - axis);
        c = mix(c, vec3(1.0, 0.5, 0.15), 0.4 * (1.0 - smoothstep(w, w * 3.0, dist)));
        c = mix(c, plMagma(y), 1.0 - smoothstep(w * 0.75, w, dist));
      }
      float melt = length(vec2((p - PL_VOLCANO_P + 0.05) / 0.32, (y - src - 0.1) / 0.14));
      float chamber = length(vec2((p - PL_VOLCANO_P) / 0.42, (y + 0.55) / 0.16));
      c = mix(c, plMagma(y), 1.0 - smoothstep(0.8, 1.0, min(melt, chamber)));
    }
    return c;
  }

  void main() {
    float u = vPlate.x;
    float y = vPlate.y;
    float z = vPlate.z;
    float h = vH;
    float xT = plTrenchX();
    vec3 c;
    if (y > h) {
      c = mix(vec3(0.45, 0.8, 0.97), vec3(0.08, 0.3, 0.64), clamp(-y / 1.8, 0.0, 1.0));
      c += 0.3 * (1.0 - smoothstep(0.0, 0.035, -y)); // 물 표면에 반짝이는 선
    } else if (u < xT) {
      c = plPlate(u, y, h - y, plNazcaAge(u), 1.0);
    } else if (abs(u) < uD) {
      c = plPlate(u, y, h - y, plAtlanticAge(u), 1.0);
      // 해령 아래 마그마 방과 위로 난 틈
      float chamber = length(vec2(u / 0.24, (y - h + 0.34) / 0.1));
      float dike = (1.0 - smoothstep(0.025, 0.04, abs(u))) * step(h - 0.34, y);
      c = mix(c, plMagma(y), max(1.0 - smoothstep(0.8, 1.0, chamber), dike));
    } else {
      c = plContinent(u, y, z, h, xT);
    }
    c *= vShade * mix(0.78, 1.0, smoothstep(PL_BOTTOM, -1.0, y));
    gl_FragColor = vec4(pow(c, vec3(2.2)), 1.0);
    #include <colorspace_fragment>
  }
`;

/** 땅 덩어리 둘레의 네 면: 윗변 점은 셰이더가 땅 높이로 올린다. shade 는 면마다 밝기 (앞면이 가장 밝다) */
function skirtGeometry(edges) {
  const position = [];
  const top = [];
  const shade = [];
  const index = [];
  for (const { from, to, steps, light } of edges) {
    const base = position.length / 3;
    for (let i = 0; i <= steps; i += 1) {
      const x = from[0] + ((to[0] - from[0]) * i) / steps;
      const z = from[1] + ((to[1] - from[1]) * i) / steps;
      position.push(x, 0, z, x, BOTTOM, z);
      top.push(1, 0);
      shade.push(light, light);
      if (i) {
        const a = base + (i - 1) * 2;
        index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("aTop", new THREE.Float32BufferAttribute(top, 1));
  geometry.setAttribute("aShade", new THREE.Float32BufferAttribute(shade, 1));
  geometry.setIndex(index);
  return geometry;
}

/** 굽은 해안선을 따라 휜 상자 (누르는 자리) */
function bentBox(width, height, y) {
  const geometry = new THREE.BoxGeometry(width, height, DEPTH, 1, 1, 24);
  geometry.translate(0, y, -DEPTH / 2);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i += 1) p.setX(i, p.getX(i) + bend(p.getZ(i)));
  return geometry;
}

/** 판이 움직이는 방향을 보여 주는 납작한 화살표 */
function arrowGeometry(length, thick) {
  const head = thick * 1.25;
  const shape = new THREE.Shape([
    new THREE.Vector2(-length / 2, -thick / 2),
    new THREE.Vector2(length / 2 - head, -thick / 2),
    new THREE.Vector2(length / 2 - head, -thick),
    new THREE.Vector2(length / 2, 0),
    new THREE.Vector2(length / 2 - head, thick),
    new THREE.Vector2(length / 2 - head, thick / 2),
    new THREE.Vector2(-length / 2, thick / 2),
  ]);
  return new THREE.ShapeGeometry(shape);
}

function contactTexture() {
  return paintTexture("plates-contact", {
    size: 128,
    paint(ctx, size) {
      const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, "rgba(30, 36, 52, 0.5)");
      g.addColorStop(0.55, "rgba(30, 36, 52, 0.22)");
      g.addColorStop(1, "rgba(30, 36, 52, 0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    },
  });
}

const BODIES = {
  ridge: {
    id: "ridge",
    title: "🔥 해령 (발산형 경계)",
    text: "바닷속에 길게 이어진 산맥이에요. 맨틀이 올라오는 곳이라 갈라진 틈으로 마그마가 올라와 굳으면서 새 바다 밑바닥이 생겨요. 두 판이 서로 멀어지는 '발산형 경계'예요. 대서양 한가운데 해령은 아이슬란드에서 땅 위로 드러나 있어요.",
  },
  trench: {
    id: "trench",
    title: "🕳️ 해구 (수렴형 경계)",
    text: "바다판이 다른 판 밑으로 비스듬히 들어가는 곳에 생긴 깊은 바닷속 골짜기예요. 두 판이 가까워지는 '수렴형 경계'로, 무거운 바다판이 가벼운 대륙판 밑으로 들어가요. 가장 깊은 마리아나 해구는 깊이가 약 11km나 돼요.",
  },
  mantle: {
    id: "mantle",
    title: "🔄 맨틀 대류",
    text: "맨틀은 고체지만 아주 천천히 흘러요. 뜨거운 곳은 올라오고 식은 곳은 가라앉으며 빙글빙글 돌고(맨틀 대류), 그 위에 놓인 판도 함께 움직여요. 해구에서 식어 무거워진 바다판이 가라앉으며 판을 끌어당기는 힘도 보태요.",
  },
  volcano: {
    id: "volcano",
    title: "🌋 화산",
    text: "해구로 들어간 바다판이 깊이 약 100km에 이르면, 판에 들어 있던 물이 빠져나와 위쪽 맨틀을 녹여 마그마가 생겨요. 이 마그마가 올라와 해구와 나란히 화산이 줄지어 생겨요. 남아메리카 안데스산맥의 화산들이 이렇게 생겼어요.",
  },
  quake: {
    id: "quake",
    title: "💥 지진",
    text: "판과 판이 만나는 경계에서는 지진이 자주 일어나요. 해구 쪽에서는 들어가는 판을 따라 진원이 점점 깊어져 깊이 수백 km에서도 지진이 나요. 일본 동쪽 바다에도 이런 해구가 있어 일본은 지진과 화산이 많고, 판 경계에서 조금 떨어진 우리나라는 그보다 적어요.",
  },
  southAmerica: {
    id: "south-america",
    title: "🌎 남아메리카 대륙",
    text: "남아메리카판에 실려 1년에 몇 cm씩 서쪽으로 움직여요. 동쪽 해안선이 아프리카 서쪽 해안선과 퍼즐처럼 맞아서, 베게너는 두 대륙이 원래 붙어 있었다고 생각했어요(대륙 이동설).",
  },
  africa: {
    id: "africa",
    title: "🌍 아프리카 대륙",
    text: "아프리카판에 실려 남아메리카와 점점 멀어지고 있어요. 멀리 떨어진 두 대륙에서 같은 고생물(메소사우루스) 화석이 발견되는 것도 옛날에 붙어 있었다는 증거예요.",
  },
  seafloor: {
    id: "seafloor",
    title: "🧲 바다 밑바닥 줄무늬",
    text: "해령에서 새로 생긴 바다 밑바닥은 양쪽으로 조금씩 밀려나요. 그래서 해령에서 멀수록 암석이 오래됐어요(빨강 → 파랑). 줄무늬는 암석이 굳을 때의 지구 자석 방향이 기록된 것이라, 해령을 사이에 두고 양쪽이 거울처럼 똑같아요.",
  },
  nazca: {
    id: "nazca",
    title: "🌊 태평양 쪽 바다판 (나스카판)",
    text: "태평양 쪽 해령에서 생긴 바다판이에요. 1년에 약 7cm씩 남아메리카와 가까워져, 해구에서 대륙 밑 맨틀로 들어가요. 바다판은 대륙판보다 무거워서 밑으로 들어가요.",
  },
};

export function createScene({ canvas, overlay, complete }) {
  const scene = new THREE.Scene();
  useStudioLight(scene, 0.3);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 400);
  const controls = createOrbitControls(camera, canvas, { minDistance: 8, maxDistance: 60 });
  const framing = {
    direction: new THREE.Vector3(0.16, 0.48, 1).normalize(),
    wideTargetX: 0.4,
    narrowTargetX: 0,
    wideDistance: 19.5,
    narrowDistance: 52,
    targetY: -0.2,
    narrowTargetY: 0.6,
  };

  scene.add(createSkyDome({ top: 0x3d79c8, horizon: 0xd6e6f4, bottom: 0xbccddc, sunDir: SUN_DIR.toArray(), sunGlow: 0.4, haze: 0.2, sunColor: 0xfff2dc }));
  scene.add(new THREE.HemisphereLight(0xdce8ff, 0x3a2a1c, 0.9));
  const key = new THREE.DirectionalLight(0xfff4e6, 2.1);
  key.position.copy(SUN_DIR).multiplyScalar(30);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -14, right: 14, top: 10, bottom: -10, near: 10, far: 60 });
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 3;
  scene.add(key, key.target);

  const uniforms = { uD: { value: 0 }, uMa: { value: 0 }, uFlow: { value: 0 } };

  // 땅 윗면: 촘촘한 평면을 셰이더가 시간에 맞춰 들어 올린다
  const surfaceGeometry = new THREE.PlaneGeometry(HALF_W * 2, DEPTH, 440, 60);
  surfaceGeometry.rotateX(-Math.PI / 2);
  surfaceGeometry.translate(0, 0, -DEPTH / 2);
  const surface = new THREE.Mesh(surfaceGeometry, shapeMaterial(new THREE.MeshStandardMaterial({ roughness: 0.9 }), uniforms, "plates-surface", { color: true }));
  surface.customDepthMaterial = shapeMaterial(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), uniforms, "plates-surface-depth");
  surface.castShadow = surface.receiveShadow = true;
  surface.frustumCulled = false;
  scene.add(surface);

  // 바닷물: 바닥 줄무늬가 비쳐 보이게 맑게
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF_W * 2, DEPTH).rotateX(-Math.PI / 2).translate(0, 0, -DEPTH / 2),
    new THREE.MeshPhysicalMaterial({ color: 0x4aa8e8, transparent: true, opacity: 0.4, roughness: 0.08, clearcoat: 1, depthWrite: false })
  );
  scene.add(water);

  // 자른 면 네 개와 바닥
  const faces = new THREE.Mesh(
    skirtGeometry([
      { from: [-HALF_W, 0], to: [HALF_W, 0], steps: 440, light: 1 },
      { from: [HALF_W, 0], to: [HALF_W, -DEPTH], steps: 60, light: 0.8 },
      { from: [-HALF_W, -DEPTH], to: [-HALF_W, 0], steps: 60, light: 0.8 },
      { from: [HALF_W, -DEPTH], to: [-HALF_W, -DEPTH], steps: 220, light: 0.6 },
    ]),
    new THREE.ShaderMaterial({ uniforms, vertexShader: FACE_VERTEX, fragmentShader: FACE_FRAGMENT, side: THREE.DoubleSide })
  );
  faces.frustumCulled = false;
  scene.add(faces);
  const bottom = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF_W * 2, DEPTH).rotateX(Math.PI / 2).translate(0, BOTTOM, -DEPTH / 2),
    new THREE.MeshBasicMaterial({ color: 0x3a120a })
  );
  scene.add(bottom);
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF_W * 3, DEPTH * 3.4),
    new THREE.MeshBasicMaterial({ map: contactTexture(), transparent: true, depthWrite: false })
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.set(0, BOTTOM - 0.4, -DEPTH / 2);
  scene.add(contact);

  // 판이 움직이는 방향: 자른 면 위 판 속에. 나스카판은 더 빨라 화살표가 길다
  const arrowMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, depthWrite: false });
  const arrowShadow = new THREE.MeshBasicMaterial({ color: 0x2a1408, transparent: true, opacity: 0.35, depthWrite: false });
  const makeArrow = (length) => {
    const group = new THREE.Group();
    const back = new THREE.Mesh(arrowGeometry(length + 0.08, 0.15), arrowShadow);
    back.position.set(0.03, -0.03, 0.01);
    group.add(back, new THREE.Mesh(arrowGeometry(length, 0.12), arrowMaterial));
    group.position.z = 0.02;
    scene.add(group);
    return group;
  };
  const arrows = { sa: makeArrow(0.7), af: makeArrow(0.7), nazca: makeArrow(1.3) };
  arrows.sa.rotation.z = Math.PI;

  // 지진이 나는 곳(진원): 들어가는 판을 따라 깊어지고, 해령에서는 얕다
  const QUAKE_P = [0.12, 0.38, 0.66, 0.95, 1.25, 1.6, 1.95, 2.3, 2.62];
  const quakeCount = QUAKE_P.length + 2;
  const quakeGeometry = new THREE.SphereGeometry(0.075, 14, 10);
  const quakes = new THREE.InstancedMesh(quakeGeometry, new THREE.MeshBasicMaterial({ color: 0xffffff }), quakeCount);
  const quakeTouch = new THREE.InstancedMesh(new THREE.SphereGeometry(0.28, 8, 6), new THREE.MeshBasicMaterial(), quakeCount);
  quakeTouch.visible = false;
  quakeTouch.userData.body = BODIES.quake;
  quakes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(quakes, quakeTouch);
  const quakePhase = Array.from({ length: quakeCount }, (_, i) => i * 2.39);

  // 화산 연기
  const smoke = createPuffs(90, { color: 0xe6e2de, size: 0.55 });
  scene.add(smoke.points);
  const craterLight = new THREE.PointLight(0xff7a2a, 4, 5, 1.6);
  scene.add(craterLight);

  /* ---- 누르는 자리 (보이지 않는다) ---- */
  const touchMaterial = new THREE.MeshBasicMaterial();
  const pickTargets = [quakeTouch];
  const touch = (geometry, body) => {
    const mesh = new THREE.Mesh(geometry, touchMaterial);
    mesh.visible = false;
    mesh.userData.body = body;
    scene.add(mesh);
    pickTargets.push(mesh);
    return mesh;
  };
  const touches = {
    ridge: touch(bentBox(0.9, 1.3, -0.45), BODIES.ridge),
    trench: touch(bentBox(0.9, 1.7, -0.9), BODIES.trench),
    southAmerica: touch(bentBox(SA_W - 0.8, 1.4, 0.4), BODIES.southAmerica),
    africa: touch(bentBox(6, 1.4, 0.4), BODIES.africa),
    seafloor: touch(new THREE.BoxGeometry(1, 1.2, DEPTH).translate(0, -0.6, -DEPTH / 2), BODIES.seafloor),
    nazca: touch(new THREE.BoxGeometry(1, 1.2, DEPTH).translate(0, -0.6, -DEPTH / 2), BODIES.nazca),
    volcano: touch(new THREE.SphereGeometry(0.75, 12, 8), BODIES.volcano),
    mantle: touch(new THREE.PlaneGeometry(HALF_W * 2, 3.1), BODIES.mantle),
  };
  touches.mantle.position.set(0, -3.4, 0.01);

  const labels = {
    ridge: createLabel(overlay, "해령", "warm"),
    trench: createLabel(overlay, "해구", "air"),
    volcano: createLabel(overlay, "화산", "warm"),
    mantle: createLabel(overlay, "맨틀 대류", "season"),
    southAmerica: createLabel(overlay, "남아메리카", "day"),
    africa: createLabel(overlay, "아프리카", "day"),
    nazca: createLabel(overlay, "들어가는 바다판", "low"),
    quake: createLabel(overlay, "지진", "shadow"),
  };

  const hud = document.createElement("div");
  hud.className = "hud hud--sky";
  hud.dataset.time = "day";
  hud.innerHTML = `
    <p class="hud__place">🌍 남대서양</p>
    <p class="hud__value"></p>
    <p class="hud__sub"></p>`;
  overlay.append(hud);
  const hudValue = hud.querySelector(".hud__value");
  const hudSub = hud.querySelector(".hud__sub");
  const yearlyCm = SPREAD_CM_PER_YEAR * 2;

  let shownMa = -1;
  function showTime(ma) {
    const rounded = Math.round(ma / 5) * 5;
    if (rounded === shownMa) return;
    shownMa = rounded;
    const km = Math.round(oceanWidthKm(ma) / 100) * 100;
    const ago = OPEN_MA - rounded;
    if (km === 0) {
      hudValue.textContent = "두 대륙이 붙어 있어요";
      hudSub.textContent = `${millionYearsText(OPEN_MA)} 전 · 땅이 갈라지기 시작해요`;
    } else {
      hudValue.textContent = `바다 너비 약 ${km.toLocaleString("ko-KR")}km`;
      hudSub.textContent = ago <= 0 ? `지금도 1년에 약 ${yearlyCm}cm씩 넓어져요` : `1년에 약 ${yearlyCm}cm씩 · 손톱이 자라는 빠르기`;
    }
  }

  const matrix = new THREE.Matrix4();
  const place = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const tint = new THREE.Color();
  const dim = new THREE.Color(0x8a5a20);
  const bright = new THREE.Color(0xffee70);
  const anchor = new THREE.Vector3();
  const size = { width: 0, height: 0 };

  let ma = 0;
  let written = 0; // 장면이 마지막으로 막대에 쓴 값: 다르면 아이가 막대를 움직인 것
  let kidMoved = false;
  let rest = 0;
  let clock = 0;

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
      if (state.paused) {
        if (state.slider !== written) kidMoved = true;
        ma = written = state.slider;
      } else {
        // 스스로 흐르다가 지금에 닿으면 잠깐 쉬고 다시 두 대륙이 붙어 있던 때로
        if (ma >= OPEN_MA) {
          rest += step;
          if (rest > REST) {
            ma = 0;
            rest = 0;
          }
        } else {
          ma = Math.min(OPEN_MA, ma + step * AUTO_SPEED);
        }
        state.slider = written = ma;
      }
      if (state.paused && kidMoved && ma >= OPEN_MA) complete("today");
      if (state.paused && kidMoved && ma <= 0) complete("puzzle");
      clock += step;

      const d = V * ma;
      const xT = -d - SA_W;
      uniforms.uD.value = d;
      uniforms.uMa.value = ma;
      uniforms.uFlow.value = ma * 0.045;
      showTime(ma);

      // 화살표: 대륙은 지각 속, 나스카판은 판 두께 가운데
      arrows.sa.position.set(-d - 1.1, -0.55, 0.02);
      arrows.af.position.set(d + 1.6, -0.55, 0.02);
      const nx = Math.max(xT - 1.45, -HALF_W + 0.8);
      const nAge = nazcaAge(nx);
      arrows.nazca.position.set(nx, seaDepth(nAge) - plateThick(nAge) / 2, 0.02);

      // 진원: 저마다 다른 때에 번쩍인다
      QUAKE_P.forEach((p, i) => {
        place.set(xT + p, slabTop(p) - 0.1, 0.06);
        const flash = Math.max(0, Math.sin(clock * 1.7 + quakePhase[i])) ** 12;
        matrix.compose(place, quaternion, scale.setScalar(0.7 + flash * 0.9));
        quakes.setMatrixAt(i, matrix);
        quakeTouch.setMatrixAt(i, matrix);
        quakes.setColorAt(i, tint.copy(dim).lerp(bright, 0.35 + flash * 0.65));
      });
      [-0.14, 0.14].forEach((x, k) => {
        const i = QUAKE_P.length + k;
        place.set(x, seaDepth(0) - 0.22, d > 0.3 ? 0.06 : -10); // 바다가 생기기 전에는 숨긴다
        const flash = Math.max(0, Math.sin(clock * 1.3 + quakePhase[i])) ** 12;
        matrix.compose(place, quaternion, scale.setScalar(0.6 + flash * 0.8));
        quakes.setMatrixAt(i, matrix);
        quakeTouch.setMatrixAt(i, matrix);
        quakes.setColorAt(i, tint.copy(dim).lerp(bright, 0.35 + flash * 0.65));
      });
      quakes.instanceMatrix.needsUpdate = true;
      quakes.instanceColor.needsUpdate = true;
      quakeTouch.instanceMatrix.needsUpdate = true;
      quakeTouch.computeBoundingSphere();

      // 맨 앞 화산: 연기가 조금씩 오른다
      const xV = xT + VOLCANO_P;
      if (step > 0 && Math.random() < step * 7) {
        smoke.burst(place.set(xV, CRATER_Y, -0.15), 1, () => [0.25 + Math.random() * 0.25, 0.55 + Math.random() * 0.35, -0.1 - Math.random() * 0.2], 3.2, 1);
      }
      smoke.step(step, -0.05, 0.35);
      craterLight.position.set(xV, CRATER_Y + 0.3, 0.3);
      craterLight.intensity = 3 + Math.sin(clock * 9) * 0.6;

      touches.trench.position.x = xT - 0.1;
      touches.southAmerica.position.x = -d - (SA_W - 0.8) / 2;
      touches.africa.position.x = d + 3.3;
      touches.seafloor.scale.x = Math.max(2 * d - 1, 0.001);
      touches.nazca.position.x = (xT - 0.5 - HALF_W) / 2;
      touches.nazca.scale.x = Math.max(xT - 0.5 + HALF_W, 0.001);
      touches.volcano.position.set(xV, CRATER_Y - 0.4, -0.35);
      controls.update();

      const show = !isZoomedOut(controls, 1.6);
      const wide = size.width > 560; // 좁은 화면에서는 이름표를 줄여 서로 겹치지 않게
      const { width, height } = size;
      labels.ridge.el.textContent = d < 0.3 ? "갈라지는 곳" : "해령";
      labels.ridge.place(anchor.set(0, d < 0.3 ? 0.6 : 0.35, 0), camera, width, height, show);
      labels.trench.place(anchor.set(xT - 0.15, 0.35, 0), camera, width, height, show);
      labels.volcano.place(anchor.set(xV, CRATER_Y + 0.75, -0.2), camera, width, height, show);
      labels.mantle.place(anchor.set(5.6, -3.35, 0.05), camera, width, height, show);
      labels.southAmerica.place(anchor.set(-d - 1.2 + bend(-3), 1.1, -3), camera, width, height, show && wide);
      labels.africa.place(anchor.set(d + 2.6 + bend(-3), 1.1, -3), camera, width, height, show && wide);
      liftAbove(labels.volcano, labels.trench); // 좁은 화면에서는 해구 이름표와 겹친다
      liftAbove(labels.southAmerica, labels.volcano); // 처음에는 화산 이름표와 겹친다
      labels.nazca.place(anchor.set(Math.max(xT - 1.3, -HALF_W + 1.4), -2.3, 0.06), camera, width, height, show && wide);
      labels.quake.place(anchor.set(xT + 2.2, slabTop(2.2) - 0.5, 0.06), camera, width, height, show && wide);
    },
  };
}
