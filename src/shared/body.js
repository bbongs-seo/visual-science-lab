/* 우리 몸의 순환: 심장 박동 수, 숨 쉬는 빠르기, 피가 도는 길과 판막이 열리는 때 (three.js 없이 테스트 가능한 순수 함수) */

/** 활동 세기(0 쉬기 · 0.5 걷기 · 1 달리기)별 초등학생 몸. 심장은 1분에 몇 번, 숨은 1분에 몇 번 */
export const ACTIVITY = [
  { at: 0, name: "쉬기", icon: "🧍", bpm: 80, breaths: 20 },
  { at: 0.5, name: "걷기", icon: "🚶", bpm: 110, breaths: 28 },
  { at: 1, name: "달리기", icon: "🏃", bpm: 160, breaths: 45 },
];

/** 어른이 쉴 때 (비교용): 심장 약 60~80번, 한 번에 약 70mL 를 내보내 1분에 약 5L */
export const ADULT_REST_BPM = 70;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => Math.min(1, Math.max(0, x));

function between(activity, key) {
  const a = clamp01(activity);
  const i = a < ACTIVITY[1].at ? 0 : 1;
  const lo = ACTIVITY[i];
  const hi = ACTIVITY[i + 1];
  return lerp(lo[key], hi[key], (a - lo.at) / (hi.at - lo.at));
}

/** 활동 세기 → 1분 동안 심장이 뛰는 수 */
export const heartRate = (activity) => between(activity, "bpm");
/** 활동 세기 → 1분 동안 숨 쉬는 수 */
export const breathRate = (activity) => between(activity, "breaths");
/** 활동 세기에 가장 가까운 이름 (쉬기·걷기·달리기) */
export const activityOf = (activity) => ACTIVITY.reduce((best, x) => (Math.abs(x.at - activity) < Math.abs(best.at - activity) ? x : best));

/** 이 빠르기로 하루(24시간) 동안 뛰는 수 */
export const beatsPerDay = (bpm) => bpm * 60 * 24;

/** 큰 수를 '만' 단위로: 115200 → "11.5만", 230400 → "23만" */
export const inMan = (n) => `${Number((n / 10000).toFixed(1)).toLocaleString("ko-KR")}만`;

/* ---------------- 피가 도는 길 ----------------
   온몸 → 대정맥 → 우심방 → 우심실 → 폐동맥 → 폐(산소를 받음) → 폐정맥 → 좌심방 → 좌심실 → 대동맥 → 온몸(산소를 내줌)
   oxygen: 그 길에 들어설 때와 나올 때 피에 든 산소 (0 적음 · 1 많음). 폐동맥은 '동맥'이지만 산소가 적은 피가 흐른다 */
export const CIRCUIT = [
  { id: "vc", name: "대정맥", oxygen: [0, 0] },
  { id: "ra", name: "우심방", oxygen: [0, 0] },
  { id: "rv", name: "우심실", oxygen: [0, 0] },
  { id: "pa", name: "폐동맥", oxygen: [0, 0] },
  { id: "lung", name: "폐", oxygen: [0, 1] },
  { id: "pv", name: "폐정맥", oxygen: [1, 1] },
  { id: "la", name: "좌심방", oxygen: [1, 1] },
  { id: "lv", name: "좌심실", oxygen: [1, 1] },
  { id: "aorta", name: "대동맥", oxygen: [1, 1] },
  { id: "body", name: "온몸", oxygen: [1, 0] },
];
const byId = Object.fromEntries(CIRCUIT.map((s) => [s.id, s]));

/** 길 segment 의 t(0~1) 지점에서 피에 든 산소 (0~1) */
export function oxygenAt(segment, t) {
  const [from, to] = byId[segment].oxygen;
  return lerp(from, to, clamp01(t));
}

/** 네 판막: 앞 칸에서 뒤 칸으로만 열린다. av 는 심방과 심실 사이, 나머지는 심실과 동맥 사이 */
export const VALVES = [
  { id: "tricuspid", from: "ra", to: "rv", av: true },
  { id: "pulmonary", from: "rv", to: "pa", av: false },
  { id: "mitral", from: "la", to: "lv", av: true },
  { id: "aortic", from: "lv", to: "aorta", av: false },
];

/* ---------------- 한 번 뛸 때 (phase 0~1) ----------------
   0~0.12 심방이 조여 피를 심실로 밀어 넣고 → 0.16~0.45 심실이 조여 동맥으로 내보내고 → 나머지는 쉬면서 피가 찬다 */
const ramp = (x, a, b) => clamp01((x - a) / (b - a));

/** 판막이 열린 정도 (0 닫힘 · 1 열림). 심방-심실 판막과 동맥 판막은 동시에 열리지 않아 피가 거꾸로 흐르지 않는다 */
export function valveOpen(av, phase) {
  const p = phase - Math.floor(phase);
  if (av) return p < 0.14 ? 1 - ramp(p, 0.11, 0.14) : ramp(p, 0.49, 0.52);
  return p < 0.3 ? ramp(p, 0.16, 0.19) : 1 - ramp(p, 0.42, 0.45);
}

/** 심방이 조인 정도 (0~1) */
export function atriaSqueeze(phase) {
  const p = phase - Math.floor(phase);
  return p < 0.06 ? ramp(p, 0, 0.06) : 1 - ramp(p, 0.06, 0.15);
}

/** 심실이 조인 정도 (0~1) */
export function ventricleSqueeze(phase) {
  const p = phase - Math.floor(phase);
  return p < 0.3 ? ramp(p, 0.13, 0.24) : 1 - ramp(p, 0.4, 0.55);
}
