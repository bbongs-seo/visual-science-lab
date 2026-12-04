/* 번개와 천둥 레슨용 순수 함수 (three.js 없이 테스트 가능) */

export const SOUND_M_PER_S = 340; // 15°C 공기에서 소리 빠르기
export const LIGHT_M_PER_S = 299792458;
export const BOLT_C = 30000; // 번개가 지나가는 길의 공기 온도
export const SUN_SURFACE_C = 5500; // 태양 표면 온도

/** 번개가 km 만큼 떨어진 곳에 쳤을 때 천둥이 들리기까지 걸리는 시간(초) */
export const thunderDelay = (km) => (km * 1000) / SOUND_M_PER_S;

/** 같은 거리를 빛이 오는 데 걸리는 시간(초): 너무 짧아 '바로' 보인다 */
export const lightDelay = (km) => (km * 1000) / LIGHT_M_PER_S;

/** 번쩍한 뒤 천둥이 들리기까지 센 초 → 번개까지 거리(km) */
export const distanceFromDelay = (seconds) => (seconds * SOUND_M_PER_S) / 1000;

/** 소리는 3초에 약 1km 간다: 아이가 머릿속으로 셈하는 어림 */
export const roughKm = (seconds) => seconds / 3;

/** 번개 길이 태양 표면보다 몇 배 뜨거운지 */
export const boltVsSun = () => BOLT_C / SUN_SURFACE_C;

/* ---------------- 태풍 레슨 ---------------- */

export const TYPHOON_OUTER_HPA = 1010; // 태풍 바깥 둘레 공기의 기압
export const WARM_SEA_C = 26; // 바닷물이 이보다 따뜻해야 태풍이 힘을 얻는다
export const TYPHOON_MIN_WIND = 17; // 최대풍속이 이 이상(m/s)이어야 '태풍'

/** 기상청 태풍 강도(10분 평균 최대풍속 m/s). 2026년부터 숫자로 부르고, old 는 전에 쓰던 이름 */
export const TYPHOON_LEVELS = [
  { level: 1, from: 17, old: "" },
  { level: 2, from: 25, old: "중" },
  { level: 3, from: 33, old: "강" },
  { level: 4, from: 44, old: "매우강" },
  { level: 5, from: 54, old: "초강력" },
];

/** 최대풍속 → 강도 1~5. 17m/s 가 안 되면 0 (태풍이 아닌 열대 저압부) */
export function typhoonLevel(wind) {
  let level = 0;
  for (const step of TYPHOON_LEVELS) if (wind >= step.from) level = step.level;
  return level;
}

/** 중심 기압이 바깥보다 낮을수록 바람이 세다. 실제 태풍 기록의 기압-풍속 관계를 어림한 식 (920hPa → 약 54m/s) */
export const windFromPressure = (hPa) => 3.6 * Math.max(0, TYPHOON_OUTER_HPA - hPa) ** 0.6;

/** windFromPressure 를 거꾸로: 최대풍속 → 중심 기압(hPa) */
export const pressureFromWind = (wind) => TYPHOON_OUTER_HPA - (Math.max(0, wind) / 3.6) ** (1 / 0.6);

/** 바닷물 온도(°C)에서 태풍이 다다를 수 있는 최대풍속(m/s).
   26°C 에서 겨우 태풍(17m/s)이 되고, 1°C 따뜻해질 때마다 8.5m/s 씩 세진다고 단순하게 잡았다 */
export const seaPotentialWind = (seaC) => Math.max(0, TYPHOON_MIN_WIND + 8.5 * (seaC - WARM_SEA_C));
