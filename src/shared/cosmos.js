/* 우주 호기심 레슨용 순수 함수 (three.js 없이 테스트 가능) */

/* ---------------------------------------------------------
   블랙홀: 고무판 비유. mass 0 = 태양 ~ 1 = 블랙홀
   --------------------------------------------------------- */

export const SHEET_EDGE = 9; // 고무판 가장자리 반지름

/** 가운데 천체가 무엇인지: 같은 질량이라도 작게 뭉칠수록 중력이 세진다 */
export function centerKind(mass) {
  if (mass >= 0.85) return { key: "blackhole", name: "블랙홀" };
  if (mass >= 0.4) return { key: "neutron", name: "중성자별" };
  return { key: "star", name: "태양 같은 별" };
}

/** 블랙홀일 때 빛도 빠져나오지 못하는 경계(사건의 지평선) 반지름. 블랙홀이 아니면 0 */
export const horizonRadius = (mass) => (mass >= 0.85 ? 0.5 + (mass - 0.85) * 4 : 0);

/** 천체의 겉 반지름: 별은 크고, 중성자별은 아주 작다 */
export const surfaceRadius = (mass) => (mass >= 0.85 ? horizonRadius(mass) : mass >= 0.4 ? 0.28 : 1.1 - mass);

/** 고무판이 꺼진 깊이 (가장자리 0, 가운데로 갈수록 깊다). 작게 뭉칠수록 가운데가 뾰족하게 깊어진다 */
export function sheetDepth(r, mass) {
  const strength = 1 + 3 * mass;
  const core = Math.max(0.9 - 0.6 * mass, 0.35); // 가장 깊어도 화면 안(약 5칸)에 들어오게
  const f = (x) => 1 / Math.sqrt(x * x + core * core);
  return -strength * (f(r) - f(SHEET_EDGE)) * 0.45;
}

/** 구슬을 가운데로 끌어당기는 세기 (중력 상수 × 질량) */
export const pullStrength = (mass) => 2 + 10 * mass;

/* ---------------------------------------------------------
   우주 주소: 한 단계씩 멀어지며 넓어지는 우리의 자리
   --------------------------------------------------------- */

export const ADDRESS = [
  { id: "korea", name: "대한민국", size: "남북 길이 약 1,000km" },
  { id: "earth", name: "지구", size: "지름 약 1만 3천 km" },
  { id: "solar", name: "태양계", size: "빛으로 가로지르는 데 하루 넘게" },
  { id: "neighbors", name: "이웃 별들", size: "가장 가까운 별까지 빛으로 4.2년" },
  { id: "milkyway", name: "우리 은하", size: "빛으로 가로지르는 데 약 10만 년" },
  { id: "localgroup", name: "국부 은하군", size: "빛으로 가로지르는 데 약 1000만 년" },
];
/** 각 단계 지름(km): 한 단계 올라갈 때마다 엄청나게 커진다 */
export const ADDRESS_KM = [1e3, 1.27e4, 2.6e10, 4e13, 9.5e17, 9.5e19];

/* ---------------------------------------------------------
   로켓: 가스를 아래로 내뿜으면 그 반대로 로켓이 밀려 올라간다 (작용·반작용)
   --------------------------------------------------------- */

export const G = 9.81;
export const KARMAN_KM = 100; // 흔히 우주가 시작된다고 보는 높이

/** 한 단계 앞으로: thrust 0~1 (1 = 무게의 3배 힘), fuel 0~1 남은 연료 비율. 높이는 m, 속도는 m/s */
export function rocketStep({ height, speed, fuel }, thrust, dt) {
  const mass = 0.25 + 0.75 * fuel; // 연료를 쓸수록 가벼워진다
  const push = fuel > 0 ? thrust * 3 * G : 0; // 처음 무게(질량 1)의 몇 배로 미는지
  const accel = push / mass - G;
  let nextSpeed = speed + accel * dt;
  let nextHeight = height + nextSpeed * dt;
  if (nextHeight <= 0) {
    nextHeight = 0;
    nextSpeed = Math.max(nextSpeed, 0);
  }
  return { height: nextHeight, speed: nextSpeed, fuel: Math.max(fuel - thrust * dt * 0.012, 0) };
}

/** 밀어 올리는 힘이 무게보다 커야 뜬다 */
export const canLift = (thrust) => thrust * 3 > 1;

/* ---------------------------------------------------------
   점점 커지는 우주: 은하 사이 공간이 늘어나 먼 은하일수록 빨리 멀어진다 (허블 법칙)
   --------------------------------------------------------- */

export const UNIVERSE_AGE_YEARS = 138e8; // 빅뱅 뒤 흐른 시간

/** 허블 상수 약 70km/s/Mpc 를 100만 광년 단위로 (1Mpc ≈ 326만 광년): 100만 광년 멀어질 때마다 초속 약 21km 더 빠르다 */
export const HUBBLE_KMS_PER_MLY = 70 / 3.2616;

/** 거리(억 광년)에 있는 은하가 멀어지는 빠르기(km/s). 거리에 그대로 비례한다 */
export const recessionSpeed = (eokLy) => eokLy * 100 * HUBBLE_KMS_PER_MLY;

/** 우주가 처음보다 scale 배 커졌을 때, from 은하에서 본 to 은하의 자리 [x, y, z].
   어느 은하에서 보든 사이 거리가 똑같이 scale 배로 늘어난다 (우주에는 중심이 없다) */
export const seenFrom = (from, to, scale) => to.map((v, i) => (v - from[i]) * scale);

/** 늘어나는 공간을 지나 온 빛의 파장(nm): 공간이 늘어난 만큼 파장도 늘어난다 */
export const stretchedWavelength = (nm, scale) => nm * scale;

/** 파장(nm)에 맞는 빛 이름. 붉은빛(약 750nm)보다 길면 눈에 보이지 않는 적외선이다 */
export function lightName(nm) {
  if (nm < 450) return "보랏빛";
  if (nm < 495) return "파란빛";
  if (nm < 570) return "초록빛";
  if (nm < 590) return "노란빛";
  if (nm < 620) return "주황빛";
  if (nm < 750) return "붉은빛";
  return "적외선";
}

/* ---------------------------------------------------------
   별의 색과 표면 온도: 뜨거울수록 붉은색 → 노란색 → 흰색 → 파란색 (흑체 복사)
   --------------------------------------------------------- */

export const STAR_K_MIN = 3000;
export const STAR_K_MAX = 40000;

/** 막대 위치(0~1) ↔ 표면 온도(K). 곱으로 늘어나게 해 붉은 별~태양 쪽도 막대에서 넉넉히 고를 수 있다 */
export const sliderKelvin = (v) => STAR_K_MIN * (STAR_K_MAX / STAR_K_MIN) ** v;
export const kelvinSlider = (k) => Math.log(k / STAR_K_MIN) / Math.log(STAR_K_MAX / STAR_K_MIN);

/** 빈의 변위 법칙: 가장 세게 내는 빛의 파장(nm) ≈ 2.9mm·K ÷ 온도 */
export const peakNm = (k) => 2.898e6 / k;

/** 플랑크 곡선의 모양: 파장(nm)마다 내는 빛의 세기. 가장 센 파장 = 1 */
export function planckShape(nm, k) {
  const b = (l) => l ** -5 / Math.expm1(1.4388e7 / (l * k)); // hc/k = 1.4388e7 nm·K
  return b(nm) / b(peakNm(k));
}

/** 온도(K)에서 빛나는 물체의 색 [r, g, b] (0~1, sRGB). 흑체 색을 따르는 Tanner Helland 근사식 */
export function kelvinRgb(k) {
  const t = k / 100;
  const r = t <= 66 ? 255 : 329.698727446 * (t - 60) ** -0.1332047592;
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * (t - 60) ** -0.0755148492;
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  return [r, g, b].map((v) => Math.min(Math.max(v, 0), 255) / 255);
}

/** 교과서의 별 색 이름과 표면 온도 경계(K) */
const STAR_COLOR_NAMES = [
  [3700, "붉은색"],
  [5200, "주황색"],
  [6000, "노란색"],
  [7500, "황백색"],
  [10000, "흰색"],
  [30000, "청백색"],
  [Infinity, "파란색"],
];
export const starColorName = (k) => STAR_COLOR_NAMES.find(([max]) => k < max)[1];

export const NAMED_STARS = [
  { id: "betelgeuse", name: "베텔게우스", kelvin: 3500 },
  { id: "sun", name: "태양", kelvin: 5800 },
  { id: "sirius", name: "시리우스", kelvin: 9900 },
  { id: "rigel", name: "리겔", kelvin: 12000 },
];

/** 불에 달군 쇠의 색 (대장간 색 표). 온도는 섭씨(°C) */
export function hotMetalName(c) {
  if (c < 700) return "검붉은색";
  if (c < 900) return "빨간색";
  if (c < 1050) return "주황색";
  if (c < 1250) return "노란색";
  return "흰색";
}
