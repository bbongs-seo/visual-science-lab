/* 땅의 변화 레슨용 순수 함수 (three.js 없이 테스트 가능) */

/** 화산: 마그마가 차오른 정도(0~1) → 단계. 분화 전에 땅이 흔들리는(화산 지진) 단계가 온다 */
export const QUAKE_FROM = 0.6;
export const ERUPT_FROM = 0.9;
export function volcanoStage(fill) {
  if (fill >= ERUPT_FROM) return "erupt";
  if (fill >= QUAKE_FROM) return "quake";
  if (fill >= 0.15) return "rising";
  return "quiet";
}

/** 지층: 쌓이는 차례 (아래부터). 진흙은 이암, 모래는 사암, 자갈은 역암이 된다 */
export const STRATA = [
  { id: "gravel", name: "자갈", rock: "역암", color: 0x8a7a6a },
  { id: "sand", name: "모래", rock: "사암", color: 0xd8b878 },
  { id: "mud", name: "진흙", rock: "이암", color: 0x7a6a5a },
  { id: "sand2", name: "모래", rock: "사암", color: 0xe2c68a },
  { id: "mud2", name: "진흙", rock: "이암", color: 0x8c7a66 },
  { id: "gravel2", name: "자갈", rock: "역암", color: 0x9a8c7c },
];
export const DEPOSIT_END = 0.7; // 여기까지 물속에서 층이 쌓인다
export const UPLIFT_END = 0.85; // 여기까지 땅이 솟아오르고, 그 뒤로 깎인다
export const SHELL_LANDS = 1; // 조개는 이 층 위에 가라앉는다

/** 흐른 시간(0~1) → 층마다 쌓인 정도(0~1), 솟아오른 정도, 깎인 정도 */
export function strataAt(time) {
  const per = DEPOSIT_END / STRATA.length;
  const filled = STRATA.map((_, i) => Math.min(Math.max((time - i * per) / per, 0), 1));
  const uplift = Math.min(Math.max((time - DEPOSIT_END) / (UPLIFT_END - DEPOSIT_END), 0), 1);
  const erosion = Math.min(Math.max((time - UPLIFT_END) / (1 - UPLIFT_END), 0), 1);
  return { filled, uplift, erosion, shellBuried: filled[SHELL_LANDS + 1] > 0.5 };
}

/* ---------------------------------------------------------
   흐르는 물: 산(왼쪽, x=-10)에서 바다(오른쪽, x=10)로. 상류는 가파르고 하류는 완만하다
   --------------------------------------------------------- */

export const RIVER_START = -10;
export const RIVER_END = 10;
export const MOUTH = 6.5; // 강이 바다와 만나는 곳

/** 강 바닥 기울기를 뺀 땅 높이 */
export const landHeight = (x) => 6.2 * ((RIVER_END - x) / (RIVER_END - RIVER_START)) ** 2 - 0.6;

/** x 에서의 경사 (오른쪽으로 갈 때 내려가는 정도) */
export const slopeAt = (x) => (landHeight(x - 0.01) - landHeight(x + 0.01)) / 0.02;

/** 흐른 시간(0~1)에 강이 땅을 깎은 깊이: 경사가 급하고 물이 빠른 상류일수록 깊다 */
export const erosionDepth = (x, time) => time * 1.4 * Math.min(slopeAt(x) / slopeAt(RIVER_START), 1);

/** 하구에 쌓인 모래 높이 (강이 바다로 들어가며 느려져 실어 온 것을 내려놓는다) */
export const depositHeight = (x, time) => time * 0.9 * Math.exp(-(((x - MOUTH) / 1.6) ** 2));

/* ---------------------------------------------------------
   지구 속 네 층. 깊이(km)는 대표값: 대륙 지각 평균 35km, 맨틀-외핵 경계 2,900km, 외핵-내핵 경계 5,100km
   --------------------------------------------------------- */

export const EARTH_RADIUS_KM = 6371;
export const DEEPEST_HOLE_KM = 12; // 사람이 판 가장 깊은 구멍 (러시아 콜라 시추공, 약 12km)

/** temp: 그 층 맨 위와 맨 아래의 대략 온도(°C) */
export const EARTH_LAYERS = [
  { id: "crust", name: "지각", top: 0, bottom: 35, state: "고체", stuff: "단단한 암석", temp: [15, 500] },
  { id: "mantle", name: "맨틀", top: 35, bottom: 2900, state: "고체지만 아주 천천히 흘러요", stuff: "뜨거운 암석", temp: [500, 3700] },
  { id: "outer", name: "외핵", top: 2900, bottom: 5100, state: "액체", stuff: "녹은 철과 니켈", temp: [3700, 5000] },
  { id: "inner", name: "내핵", top: 5100, bottom: EARTH_RADIUS_KM, state: "고체", stuff: "철과 니켈", temp: [5000, 5400] },
];

export const layerAt = (depth) => EARTH_LAYERS.find((layer) => depth < layer.bottom) ?? EARTH_LAYERS.at(-1);

/** 깊이(km)의 대략 온도(°C): 층 안에서는 위아래 온도 사이를 고르게 잇는다 */
export function temperatureAt(depth) {
  const layer = layerAt(depth);
  const t = Math.min(Math.max((depth - layer.top) / (layer.bottom - layer.top), 0), 1);
  return layer.temp[0] + (layer.temp[1] - layer.temp[0]) * t;
}

/** 지각은 반지름의 0.5%라 그대로 그리면 보이지 않는다. 화면에서는 3% 두께로 부풀리고 나머지는 실제 비율대로 줄인다 */
export const CRUST_DRAWN = 0.03;
const crust = EARTH_LAYERS[0].bottom;

/** 깊이(km) → 화면 속 반지름(겉 = 1, 중심 = 0) */
export function drawnRadius(depth) {
  const d = Math.min(Math.max(depth, 0), EARTH_RADIUS_KM);
  if (d <= crust) return 1 - (d / crust) * CRUST_DRAWN;
  return ((1 - CRUST_DRAWN) * (EARTH_RADIUS_KM - d)) / (EARTH_RADIUS_KM - crust);
}

/** drawnRadius 의 반대: 화면 속 반지름 → 깊이(km) */
export function depthAtDrawn(r) {
  const k = Math.min(Math.max(r, 0), 1);
  if (k >= 1 - CRUST_DRAWN) return ((1 - k) / CRUST_DRAWN) * crust;
  return EARTH_RADIUS_KM - (k / (1 - CRUST_DRAWN)) * (EARTH_RADIUS_KM - crust);
}

/* ---------------------------------------------------------
   지진파: P파는 앞뒤로 밀고 당기며 빠르고, S파는 옆으로 흔들며 느리다. S파는 액체를 지나가지 못한다
   속력(km/s)은 땅 겉 부분 암석의 대표값, 물속 P파는 약 1.5km/s
   --------------------------------------------------------- */

export const SEISMIC = {
  P: { rock: 6, liquid: 1.5 },
  S: { rock: 3.5, liquid: 0 },
};

/** 진원에서 km 만큼 간 곳에 도착하는 시간(초). liquid = { from, to } (km) 이면 그 구간은 액체. 못 가면 Infinity */
export function travelTime(wave, km, liquid = null) {
  const speed = SEISMIC[wave];
  if (!liquid || km <= liquid.from) return km / speed.rock;
  if (!speed.liquid) return Infinity;
  const wet = Math.min(km, liquid.to) - liquid.from;
  return (km - wet) / speed.rock + wet / speed.liquid;
}

/** travelTime 의 반대: seconds 동안 간 거리(km). 액체 앞에서 멈춘 S파는 liquid.from 에 머문다 */
export function frontKm(wave, seconds, liquid = null) {
  const speed = SEISMIC[wave];
  const t = Math.max(seconds, 0);
  if (!liquid || t * speed.rock <= liquid.from) return t * speed.rock;
  if (!speed.liquid) return liquid.from;
  const toEnter = liquid.from / speed.rock;
  const toLeave = toEnter + (liquid.to - liquid.from) / speed.liquid;
  if (t <= toLeave) return liquid.from + (t - toEnter) * speed.liquid;
  return liquid.to + (t - toLeave) * speed.rock;
}

/* ---------------------------------------------------------
   판의 움직임: 남대서양은 약 1억 3000만 년 전 남아메리카와 아프리카가 갈라지며 생겼다.
   해령에서 두 판이 양쪽으로 1년에 약 2cm씩 멀어져 바다는 1년에 약 4cm(손톱이 자라는 빠르기) 넓어진다
   --------------------------------------------------------- */

export const OPEN_MA = 130; // 두 대륙이 갈라지기 시작한 때(백만 년 전)
export const SPREAD_CM_PER_YEAR = 2; // 해령에서 한쪽 판이 멀어지는 빠르기

/** cmPerYear 로 millionYears(백만 년) 동안 움직인 거리(km). 1cm/년 × 100만 년 = 10km */
export const driftKm = (cmPerYear, millionYears) => cmPerYear * millionYears * 10;

/** 해령에서 두 판이 반대로 벌어질 때 millionYears 뒤 바다 너비(km) */
export const oceanWidthKm = (millionYears, cmPerYear = SPREAD_CM_PER_YEAR) => 2 * driftKm(cmPerYear, millionYears);

/** 해령에서 km 떨어진 바다 밑바닥 암석의 나이(백만 년): 해령에서 멀수록 오래됐다 */
export const seafloorAge = (km, cmPerYear = SPREAD_CM_PER_YEAR) => Math.abs(km) / driftKm(cmPerYear, 1);

/** 백만 년 단위 수 → "1억 3000만 년", "500만 년" */
export function millionYearsText(millionYears) {
  const m = Math.round(millionYears);
  const eok = Math.floor(m / 100);
  const man = (m % 100) * 100;
  return [eok ? `${eok}억` : "", man ? `${man}만` : ""].filter(Boolean).join(" ") + " 년";
}

/* ---------------------------------------------------------
   화성암의 결정: 마그마가 식는 빠르기(cooling: 0 아주 천천히 ~ 1 아주 빨리)가 결정 크기를 정한다.
   천천히 식으면 알갱이(원자)가 줄 설 시간이 넉넉해 몇 안 되는 결정이 크게 자라고,
   빨리 식으면 여기저기서 한꺼번에 생긴 결정이 조금 자라다 멈춘다.
   너무 빨리 식으면 줄을 서기 전에 굳어 결정 없는 화산 유리(흑요석)가 된다.
   크기는 대표값: 화강암 결정은 몇 mm~2cm, 현무암 결정은 대부분 1mm보다 작다
   --------------------------------------------------------- */

export const DEEP_UNTIL = 0.4; // 이보다 천천히 식으면 땅속 깊은 곳에서 굳은 심성암
export const GLASS_FROM = 0.85; // 이보다 빨리 식으면 유리가 섞이기 시작한다
export const GLASS_FULL = 0.95; // 여기부터는 거의 다 유리
export const BIGGEST_CRYSTAL_MM = 20;

const clamp01 = (v) => Math.min(Math.max(v, 0), 1);

/** 결정 하나의 대표 크기(mm): 가장 천천히 식으면 2cm, DEEP_UNTIL 만큼 빨라질 때마다 1/20 로 작아진다 (DEEP_UNTIL 에서 1mm) */
export const crystalSizeMm = (cooling) => BIGGEST_CRYSTAL_MM * 0.05 ** (clamp01(cooling) / DEEP_UNTIL);

/** 굳은 암석 가운데 결정이 되지 못한 유리의 비율 (0~1) */
export const glassFraction = (cooling) => clamp01((cooling - GLASS_FROM) / (GLASS_FULL - GLASS_FROM));

/** 가로세로 widthMm 인 네모난 면에 보이는 결정 수 (대략) */
export const crystalCount = (cooling, widthMm) =>
  Math.round((widthMm / crystalSizeMm(cooling)) ** 2 * (1 - glassFraction(cooling)));

/** 중학교 1학년 화성암 분류: 결정 크기(식는 빠르기) × 색(밝은 마그마·어두운 마그마) */
export const IGNEOUS = {
  granite: { id: "granite", name: "화강암", group: "심성암", dark: false },
  gabbro: { id: "gabbro", name: "반려암", group: "심성암", dark: true },
  rhyolite: { id: "rhyolite", name: "유문암", group: "화산암", dark: false },
  basalt: { id: "basalt", name: "현무암", group: "화산암", dark: true },
  obsidian: { id: "obsidian", name: "흑요석", group: "화산 유리", dark: false },
  glass: { id: "glass", name: "검은 화산 유리", group: "화산 유리", dark: true },
};

/** 식는 빠르기와 마그마 색 → 굳은 암석. 절반 넘게 유리면 유리로 친다 */
export function igneousRock(cooling, dark) {
  if (glassFraction(cooling) >= 0.5) return dark ? IGNEOUS.glass : IGNEOUS.obsidian;
  if (cooling < DEEP_UNTIL) return dark ? IGNEOUS.gabbro : IGNEOUS.granite;
  return dark ? IGNEOUS.basalt : IGNEOUS.rhyolite;
}

/** 결정 크기를 아이가 읽기 쉬운 글자로: "약 2cm", "약 3mm", "1mm보다 작아요" */
export function crystalSizeText(mm) {
  if (mm >= 10) return `약 ${Math.round(mm / 10)}cm`;
  if (mm >= 1) return `약 ${Math.round(mm)}mm`;
  return "1mm보다 작아요";
}
