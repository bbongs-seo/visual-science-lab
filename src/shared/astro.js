/* 화면 속 천체 위치로 시각·물높이를 계산하는 순수 함수 모음 (three.js 없이 테스트 가능) */

const TAU = Math.PI * 2;

/** from 을 axis 둘레로 얼마나 돌려야 to 방향이 되는지 (라디안, -π~π, 오른손 법칙 +) */
export function signedAngleAround(from, to, axis) {
  const project = (v) => {
    const d = v.x * axis.x + v.y * axis.y + v.z * axis.z;
    return { x: v.x - axis.x * d, y: v.y - axis.y * d, z: v.z - axis.z * d };
  };
  const a = project(from);
  const b = project(to);
  const cross = {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
  const sin = cross.x * axis.x + cross.y * axis.y + cross.z * axis.z;
  const cos = a.x * b.x + a.y * b.y + a.z * b.z;
  return Math.atan2(sin, cos);
}

/**
 * 태양 쪽 자오선에서 자전 방향으로 잰 각 → 그 지점의 태양시(0 이상 24 미만).
 * 태양을 정면으로 보면 낮 12시, 자전 방향으로 90도 더 돌면 저녁 6시.
 */
export function solarHour(angleFromNoon) {
  const turns = (((angleFromNoon / TAU) % 1) + 1) % 1;
  return (12 + turns * 24) % 24;
}

/** 원하는 시각이 되려면 태양 자오선에서 몇 라디안 떨어져 있어야 하는지 */
export function angleForHour(hour) {
  return ((hour - 12) / 24) * TAU;
}

/** 초등학생이 읽기 쉬운 시각 표현: 새벽 3시, 아침 7시, 오전 10시, 낮 12시, 오후 3시, 저녁 6시, 밤 10시 */
export function describeHour(hour) {
  const h = Math.floor(hour) % 24;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const word =
    h < 1 ? "밤" : h < 5 ? "새벽" : h < 8 ? "아침" : h < 12 ? "오전" : h < 13 ? "낮" : h < 17 ? "오후" : h < 20 ? "저녁" : "밤";
  return `${word} ${h12}시`;
}

/** 관측 지점이 달 방향에서 벌어진 각 → 물높이 (-1 썰물 ~ 1 밀물). 부푼 곳이 두 군데라 2배 각을 쓴다 */
export function tideLevel(angleToMoon) {
  return Math.cos(2 * angleToMoon);
}

/** 물높이와 그 변화 방향으로 바닷가 상태를 고른다 */
export function describeTide(level, rising) {
  if (level > 0.65) return { key: "high", text: "밀물 · 바닷물이 가득 들어왔어요" };
  if (level < -0.65) return { key: "low", text: "썰물 · 갯벌이 넓게 드러났어요" };
  return rising
    ? { key: "rising", text: "바닷물이 들어오고 있어요" }
    : { key: "falling", text: "바닷물이 빠져나가고 있어요" };
}

/* ---------------------------------------------------------
   계절: 날짜(1월 1일 = 0일째) → 지구의 공전 위치와 서울의 해
   --------------------------------------------------------- */

export const AXIAL_TILT = 23.44; // 자전축 기울기(도)
export const YEAR_DAYS = 365;
const SUMMER_SOLSTICE = 171; // 6월 21일 (0일째부터 센 날)
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const DEG = Math.PI / 180;

/** 하지에서부터 공전 방향(위에서 보면 시계 반대)으로 잰 지구 위치 각(라디안) */
export function orbitAngle(day) {
  return ((day - SUMMER_SOLSTICE) / YEAR_DAYS) * TAU;
}

/** 태양이 적도에서 남북으로 얼마나 올라와 있는지(도). 하지 +23.44, 동지 -23.44, 춘분·추분 0 */
export function sunDeclination(day) {
  return Math.asin(Math.sin(AXIAL_TILT * DEG) * Math.cos(orbitAngle(day))) / DEG;
}

/** 한낮(남중) 태양 높이(도) */
export function noonAltitude(lat, declination) {
  return 90 - lat + declination;
}

/** 해가 떠 있는 시간(시간). 극지방의 백야·극야는 24·0 */
export function dayLength(lat, declination) {
  const x = -Math.tan(lat * DEG) * Math.tan(declination * DEG);
  return (2 * Math.acos(Math.min(1, Math.max(-1, x)))) / DEG / 15;
}

/** 0~364일째 → { month: 1~12, date: 1~31 } */
export function dayToDate(day) {
  let rest = Math.floor((((day % YEAR_DAYS) + YEAR_DAYS) % YEAR_DAYS));
  let month = 0;
  while (rest >= MONTH_DAYS[month]) rest -= MONTH_DAYS[month++];
  return { month: month + 1, date: rest + 1 };
}

const TURNING_POINTS = [
  [79, "춘분"],
  [171, "하지"],
  [265, "추분"],
  [355, "동지"],
];

/** 날짜 표시: "6월 21일 하지", "8월 15일" */
export function describeDay(day) {
  const { month, date } = dayToDate(day);
  const point = TURNING_POINTS.find(([at]) => Math.abs(Math.floor(day) - at) <= 1);
  return `${month}월 ${date}일${point ? ` ${point[1]}` : ""}`;
}

/** 우리나라 계절 (3~5월 봄, 6~8월 여름, 9~11월 가을, 12~2월 겨울) */
export function seasonOf(day) {
  const { month } = dayToDate(day);
  return ["겨울", "봄", "여름", "가을"][Math.floor((month % 12) / 3)];
}

/** "14시간 35분" */
export function describeDuration(hours) {
  const total = Math.round(hours * 60);
  return `${Math.floor(total / 60)}시간 ${total % 60}분`;
}

/* ---------------------------------------------------------
   일식·월식: 달 위치각(0도 = 태양 쪽, 삭) → 식의 종류
   그림자 원뿔은 장면용 단순 모델이고, 지구·달 셰이더(space.js)도 같은 값을 쓴다
   --------------------------------------------------------- */

// 실제처럼 달 본그림자가 지구 표면에 겨우 닿고(개기일식은 좁은 띠), 지구 본그림자는 달보다 훨씬 크게
export const SHADOW_TAPER = 0.055; // 거리 1당 본그림자가 줄어드는 정도
export const SHADOW_SPREAD = 0.055; // 거리 1당 반그림자가 넓어지는 정도

/** 반지름 radius 인 구가 distance 떨어진 곳에 드리우는 본그림자·반그림자 반지름 */
export function shadowRadii(radius, distance) {
  return {
    umbra: Math.max(radius - distance * SHADOW_TAPER, 0),
    penumbra: radius + distance * SHADOW_SPREAD,
  };
}

/** 지구에서 본 달 모양 이름 (위치각 0도 = 삭, 공전 방향으로 증가) */
export function moonPhaseName(deg) {
  const a = ((deg % 360) + 360) % 360;
  if (a < 22.5 || a >= 337.5) return "삭";
  if (a < 67.5) return "초승달";
  if (a < 135) return "상현달";
  if (a < 225) return "보름달";
  if (a < 292.5) return "하현달";
  return "그믐달";
}

/**
 * 태양은 지구의 -x 쪽 멀리, 달은 지구 둘레 orbit 거리에서 같은 평면을 돈다고 볼 때.
 * - 일식: 달 그림자가 '해를 마주한 지구 한가운데'에 닿는지. reveal 0 = 해가 다 가려짐 ~ 1 = 가장자리만 닿음
 * - 월식: 지구 본그림자가 달을 얼마나 덮는지. offset·umbra 는 달 반지름 단위가 아닌 장면 거리
 */
export function eclipseAt(deg, { orbit, earthRadius, moonRadius }) {
  const a = deg * DEG;
  const along = orbit * Math.cos(a); // + 면 태양 쪽
  const offset = Math.abs(orbit * Math.sin(a)); // 태양-지구를 잇는 선에서 비켜난 거리

  if (along > 0) {
    const { umbra, penumbra } = shadowRadii(moonRadius, along - earthRadius);
    const kind = offset < umbra ? "total" : offset < penumbra ? "partial" : null;
    const reveal = Math.min(Math.max((offset - umbra) / (penumbra - umbra), 0), 1);
    return { type: "solar", kind, reveal };
  }

  const { umbra } = shadowRadii(earthRadius, -along);
  const kind = offset + moonRadius < umbra ? "total" : offset - moonRadius < umbra ? "partial" : null;
  return { type: "lunar", kind, offset, umbra };
}

/* ---------------------------------------------------------
   달의 모양 변화: 음력 날짜 ↔ 달 위치각, 지구에서 본 달의 밝은 부분
   --------------------------------------------------------- */

export const LUNAR_MONTH = 29.5; // 삭에서 다음 삭까지(일)

/** 음력 날짜(1일 = 삭) → 달 위치각(도, 0 = 태양 쪽) */
export const lunarDayToPhase = (day) => (((day - 1) / LUNAR_MONTH) * 360) % 360;

/** 달 위치각 → 음력 날짜(1~30) */
export const phaseToLunarDay = (deg) => 1 + ((((deg % 360) + 360) % 360) / 360) * LUNAR_MONTH;

/** 지구에서 보이는 달 얼굴 중 밝은 부분의 비율 (0 삭 ~ 1 보름) */
export const moonLitFraction = (deg) => (1 - Math.cos(deg * DEG)) / 2;

/**
 * 지구(북반구)에서 본 달의 밝은 부분을 SVG 경로로. 차오르는 달(0~180도)은 오른쪽, 기우는 달은 왼쪽이 밝다.
 * 밝은 쪽 반원을 위→아래로 그린 뒤, 밤낮 경계(타원 반쪽)를 따라 아래→위로 돌아온다.
 */
export function moonPhasePath(deg, cx, cy, r) {
  const a = ((deg % 360) + 360) % 360;
  const k = Math.cos(a * DEG); // 1 삭 ~ -1 보름
  const waxing = a <= 180;
  const edgeSweep = waxing ? 1 : 0;
  // 초승·그믐(k > 0)은 경계가 밝은 쪽으로, 상현 지나 보름 쪽(k < 0)은 어두운 쪽으로 볼록하다
  const termSweep = waxing === k > 0 ? 0 : 1;
  const rx = (Math.abs(k) * r).toFixed(2);
  const top = `${cx} ${cy - r}`;
  const bottom = `${cx} ${cy + r}`;
  return `M ${top} A ${r} ${r} 0 0 ${edgeSweep} ${bottom} A ${rx} ${r} 0 0 ${termSweep} ${top} Z`;
}

/* ---------------------------------------------------------
   태양계: 지구를 1로 둔 행성 지름과 태양까지 거리(실제 비율, 5학년 교과서 표와 같은 값)
   --------------------------------------------------------- */

export const PLANETS = [
  { id: "mercury", name: "수성", size: 0.4, distance: 0.4, year: 0.24, color: 0x9c9690 },
  { id: "venus", name: "금성", size: 0.9, distance: 0.7, year: 0.62, color: 0xe8c27a },
  { id: "earth", name: "지구", size: 1, distance: 1, year: 1, color: 0x4f8fe0 },
  { id: "mars", name: "화성", size: 0.5, distance: 1.5, year: 1.88, color: 0xc8553a },
  { id: "jupiter", name: "목성", size: 11.2, distance: 5.2, year: 11.9, color: 0xd9b48a },
  { id: "saturn", name: "토성", size: 9.4, distance: 9.6, year: 29.5, color: 0xe6d29a },
  { id: "uranus", name: "천왕성", size: 4.0, distance: 19.1, year: 84, color: 0x9fe0e8 },
  { id: "neptune", name: "해왕성", size: 3.9, distance: 30.0, year: 165, color: 0x4a6fe0 },
];

/* ---------------------------------------------------------
   별자리: 적경·적위 → 서울 밤하늘의 높이·방위
   --------------------------------------------------------- */

export const SEOUL_LAT = 37.5;

/** ra(시), dec(도), 항성시 lst(시), 위도 lat(도) → { alt, az } (도). az 는 북쪽 0, 동쪽 90 */
export function starAltAz(ra, dec, lst, lat = SEOUL_LAT) {
  const h = (lst - ra) * 15 * DEG;
  const d = dec * DEG;
  const p = lat * DEG;
  const sinAlt = Math.sin(d) * Math.sin(p) + Math.cos(d) * Math.cos(p) * Math.cos(h);
  const alt = Math.asin(sinAlt);
  const az = Math.atan2(-Math.cos(d) * Math.sin(h), Math.sin(d) * Math.cos(p) - Math.cos(d) * Math.sin(p) * Math.cos(h));
  return { alt: alt / DEG, az: ((az / DEG) % 360 + 360) % 360 };
}

/* ---------------------------------------------------------
   우주 호기심: 다른 세계의 중력, 지구 둘레로 쏜 대포알, 빛의 여행 시간
   --------------------------------------------------------- */

/** 표면 중력(m/s²). 목성·토성은 단단한 땅이 없어 구름 꼭대기 값 */
export const WORLDS = [
  { id: "pluto", name: "명왕성", g: 0.62 },
  { id: "moon", name: "달", g: 1.62 },
  { id: "mars", name: "화성", g: 3.71 },
  { id: "earth", name: "지구", g: 9.81 },
  { id: "saturn", name: "토성", g: 10.44 },
  { id: "jupiter", name: "목성", g: 24.79 },
];
export const EARTH_G = 9.81;
export const JUMP_SPEED = Math.sqrt(2 * EARTH_G * 0.5); // 지구에서 50cm 뛰는 힘으로 뛴다

/** 같은 힘으로 뛰었을 때 높이(m)와 공중에 있는 시간(초) */
export const jumpHeight = (g) => JUMP_SPEED ** 2 / (2 * g);
export const airTime = (g) => (2 * JUMP_SPEED) / g;
/** 지구에서 kg 인 사람이 그 세계에서 저울에 오르면 보이는 값 */
export const scaleReading = (kg, g) => (kg * g) / EARTH_G;

export const EARTH_RADIUS_KM = 6371;
export const EARTH_GM = 398600; // km³/s²
export const ORBIT_SPEED = Math.sqrt(EARTH_GM / EARTH_RADIUS_KM); // 약 7.9 km/s
export const ESCAPE_SPEED = Math.sqrt((2 * EARTH_GM) / EARTH_RADIUS_KM); // 약 11.2 km/s

/**
 * 땅 위에서 수평으로 speed(km/s) 로 쏜 대포알의 길 (공기는 없다고 본다).
 * 반환: { outcome: "fall" | "orbit" | "escape", path: [[x, y], ...] (km), landedAt(km, 땅을 따라 잰 거리) }
 */
export function simulateLaunch(speed, { start = EARTH_RADIUS_KM + 30, dt = 5, maxTime = 40000 } = {}) {
  let x = 0;
  let y = start;
  let vx = speed;
  let vy = 0;
  const path = [[x, y]];
  let swept = 0;
  let lastAngle = Math.atan2(x, y);
  for (let t = 0; t < maxTime; t += dt) {
    // 반 걸음씩 나눠 계산해(도약 적분) 한 바퀴 돌아도 궤도가 흐트러지지 않게
    const a1 = -EARTH_GM / Math.hypot(x, y) ** 3;
    vx += a1 * x * (dt / 2);
    vy += a1 * y * (dt / 2);
    x += vx * dt;
    y += vy * dt;
    const a2 = -EARTH_GM / Math.hypot(x, y) ** 3;
    vx += a2 * x * (dt / 2);
    vy += a2 * y * (dt / 2);
    path.push([x, y]);
    const r = Math.hypot(x, y);
    const angle = Math.atan2(x, y);
    swept += Math.abs(((angle - lastAngle + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
    lastAngle = angle;
    if (r < EARTH_RADIUS_KM) return { outcome: "fall", path, landedAt: swept * EARTH_RADIUS_KM };
    if (r > EARTH_RADIUS_KM * 8) return { outcome: "escape", path };
    if (swept >= Math.PI * 2) return { outcome: "orbit", path };
  }
  return { outcome: "orbit", path };
}

export const LIGHT_KM_S = 299792.458;
const PLANE_KM_H = 900;
/** 빛과 비행기로 가는 데 걸리는 시간(초) */
export const lightSeconds = (km) => km / LIGHT_KM_S;
export const planeSeconds = (km) => (km / PLANE_KM_H) * 3600;

/** 초 → 어린이가 읽기 쉬운 시간 ("1.3초", "8분 19초", "4시간 6분", "4.2년", "250만 년") */
export function describeSeconds(s) {
  const YEAR = 365.25 * 86400;
  if (s < 60) return `${s < 10 ? s.toFixed(1) : Math.round(s)}초`;
  if (s < 3600) return `${Math.floor(s / 60)}분 ${Math.round(s % 60)}초`;
  if (s < 86400) return `${Math.floor(s / 3600)}시간 ${Math.round((s % 3600) / 60)}분`;
  if (s < YEAR) return `${Math.round(s / 86400)}일`;
  const years = s / YEAR;
  if (years < 10) return `${years.toFixed(1)}년`;
  if (years < 10000) return `${Math.round(years).toLocaleString("ko-KR")}년`;
  if (years < 1e8) return `${Math.round(years / 1e4).toLocaleString("ko-KR")}만 년`;
  if (years < 1e12) return `${Math.round(years / 1e8).toLocaleString("ko-KR")}억 년`;
  return `${Math.round(years / 1e12).toLocaleString("ko-KR")}조 년`;
}

/** 빛의 여행 목적지 (지구에서 거리 km. 행성은 지구와 가장 가까워질 때) */
export const DESTINATIONS = [
  { id: "moon", name: "달", km: 384400 },
  { id: "mars", name: "화성", km: 5.46e7 },
  { id: "sun", name: "태양", km: 1.496e8 },
  { id: "jupiter", name: "목성", km: 5.88e8 },
  { id: "neptune", name: "해왕성", km: 4.3e9 },
  { id: "voyager", name: "보이저 1호", km: 2.5e10 },
  { id: "proxima", name: "가장 가까운 별", km: 4.0e13 },
  { id: "andromeda", name: "안드로메다 은하", km: 2.365e19 },
];

/* ---------------- 오로라 ---------------- */

/** 지구 자기장의 북극(지자기 북극, IGRF 2020 쯤). 지리상 북극에서 캐나다 쪽으로 약 9° 비켜 있다 */
export const GEOMAGNETIC_POLE = { lat: 80.7, lon: -72.7 };

/** 지자기 위도(도): 지자기 북극에서 얼마나 떨어졌는지로 잰 위도. 오로라는 이 위도를 따라 고리 모양으로 생긴다 */
export function magneticLatitude(lat, lon) {
  const p = GEOMAGNETIC_POLE;
  const s = Math.sin(lat * DEG) * Math.sin(p.lat * DEG) + Math.cos(lat * DEG) * Math.cos(p.lat * DEG) * Math.cos((lon - p.lon) * DEG);
  return Math.asin(s) / DEG;
}

/** 지자기 활동 Kp(0~9)일 때 오로라 고리의 밤쪽 가장자리가 내려오는 지자기 위도(도).
   NOAA 표(Kp 0: 66.5°, Kp 9: 48.1°)를 직선으로 맞췄다. 폭풍이 셀수록 고리가 넓어지며 적도 쪽으로 내려온다 */
export const auroraOvalLatitude = (kp) => 66.5 - 2.05 * Math.min(Math.max(kp, 0), 9);

/** 높이(km)에 따라 빛을 내는 기체와 빛깔. 질소는 아래 테두리를 보랏빛으로, 산소는 가운데를 초록, 높은 곳을 빨강으로 물들인다 */
export function auroraEmission(km) {
  if (km < 100) return { gas: "질소", color: "보라", nm: 428 };
  if (km < 240) return { gas: "산소", color: "초록", nm: 558 };
  return { gas: "산소", color: "빨강", nm: 630 };
}
