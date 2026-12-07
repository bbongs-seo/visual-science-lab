/* 눈이 보는 방법: 물체까지 거리와 초점 맞추기(조절), 밝기와 동공 크기, 맹점 실험 거리 (three.js 없이 테스트 가능한 순수 함수) */

const clamp01 = (x) => Math.min(1, Math.max(0, x));

/** 눈을 렌즈 하나로 줄여 생각한 모형(축약 눈): 렌즈에서 망막까지 약 17 mm */
export const RETINA_MM = 17;

/** 거리 막대: 왼쪽 끝 15 cm, 오른쪽 끝 6 m. 가까운 쪽 변화가 커서 거리를 로그 눈금으로 나눈다 */
export const NEAR_M = 0.15;
export const FAR_M = 6;
export const distanceAt = (v) => NEAR_M * (FAR_M / NEAR_M) ** clamp01(v);

/** 막대에 보이는 거리 글자: 1 m 보다 가까우면 cm, 멀면 m */
export function formatDistance(m) {
  const cm = Math.round(m * 100);
  return cm < 100 ? `${cm} cm` : `${(cm / 100).toFixed(1)} m`;
}

/** 물체를 또렷하게 보려고 눈이 내야 하는 굴절력(디옵터 = 1 ÷ 초점 거리 m). 가까울수록 커야 한다 */
export const focusPower = (m) => 1 / m + 1000 / RETINA_MM;

/** 얇은 렌즈 하나로 맺히는 상: 렌즈에서 u 떨어진 높이 h 의 점 → 렌즈 뒤 v 거리, 높이 y.
   y 의 부호가 h 와 반대면 상이 거꾸로 맺힌 것이다. 단위는 무엇이든 power 와 맞추기만 하면 된다 */
export function lensImage(u, h, power) {
  const v = 1 / (power - 1 / u);
  return { v, y: (-h * v) / u };
}

/** 동공 지름(mm): 밝은 곳에서는 작게, 어두운 곳에서는 크게 (사람마다 다르다) */
export const PUPIL_MM = { bright: 3, dark: 7 };

/** 동공 지름이 목표로 다가간다. 빛이 세지면 1초 안에 재빨리 작아지고, 어두워지면 몇 초에 걸쳐 천천히 커진다 */
export function pupilStep(mm, target, dt) {
  const tau = target < mm ? 0.3 : 1.4;
  return target + (mm - target) * Math.exp(-dt / tau);
}

/** 동공으로 들어오는 빛의 양은 동공 넓이(지름의 제곱)에 비례한다: 지름 a 일 때가 b 일 때의 몇 배 */
export const lightRatio = (a, b) => (a / b) ** 2;

/** 맹점은 바라보는 곳에서 귀 쪽으로 약 13°~18° 떨어져 있다 */
export const BLIND_SPOT_DEG = [13, 18];

/** 십자와 점 사이가 gap 일 때 점이 사라지는 눈-화면 거리 범위 [가까운 끝, 먼 끝] (gap 과 같은 단위) */
export function blindSpotRange(gap) {
  const tan = (deg) => Math.tan((deg * Math.PI) / 180);
  return [gap / tan(BLIND_SPOT_DEG[1]), gap / tan(BLIND_SPOT_DEG[0])];
}
