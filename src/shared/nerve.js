/* 자극과 반응: 신호가 감각 기관 → 신경 → 척수·뇌 → 신경 → 근육으로 가는 길과 걸리는 시간,
   반응 속도 재기 판정 (three.js 없이 테스트 가능한 순수 함수).
   시간은 어른 기준으로 단순하게 어림한 값이다. 사람·나이·신경 종류·집중한 정도·연습에 따라 달라진다 */

/** 가장 빠른 신경이 신호를 전하는 빠르기(m/s, 어림값) */
export const FAST_NERVE = 100;

/** 1초에 몇 m → 시속 몇 km */
export const kmh = (metersPerSecond) => metersPerSecond * 3.6;

/* 한 단계는 신경을 따라 가거나(length m ÷ speed m/s) 한 자리에서 시간을 쓴다(delay 초).
   kind: organ 감각 기관 · nerve 신경 · relay 척수에서 넘겨주기 · brain 뇌 · muscle 근육 */

const MUSCLE_DELAY = 0.0187; // 명령을 받은 근육이 힘을 내기까지 (반사 전체가 화면에 적는 0.05초가 되게 맞췄다)

/** 무조건 반사(뜨거운 컵에서 손 떼기): 뇌를 거치지 않고 척수에서 바로 명령이 돌아 나간다 */
export const REFLEX = [
  { id: "skin", kind: "organ", name: "피부가 뜨거움을 받아들여요", delay: 0.005 },
  { id: "sensory", kind: "nerve", name: "감각 신경: 손 → 척수", length: 0.8, speed: 60 },
  { id: "relay", kind: "relay", name: "척수가 바로 명령해요", delay: 0.003 },
  { id: "motor", kind: "nerve", name: "운동 신경: 척수 → 팔 근육", length: 0.6, speed: 60 },
  { id: "muscle", kind: "muscle", name: "팔 근육이 오므라들어요", delay: MUSCLE_DELAY },
];

/** 같은 뜨거움이 척수를 타고 뇌까지 올라가 '뜨거워!' 하고 느끼기까지 (반사와 같은 감각 신경에서 갈라진다) */
export const FEEL = [
  REFLEX[0],
  REFLEX[1],
  { id: "up", kind: "nerve", name: "척수를 타고 뇌로 올라가요", length: 0.4, speed: 60 },
  { id: "feel", kind: "brain", name: "뇌가 '뜨거워!' 하고 느껴요", delay: 0.1 },
];

/** 의식적 반응(신호등을 보고 버튼 누르기): 눈 → 뇌에서 보고 판단 → 척수 → 운동 신경 → 근육 */
export const CONSCIOUS = [
  { id: "eye", kind: "organ", name: "눈이 빛을 받아들여요", delay: 0.03 },
  { id: "optic", kind: "nerve", name: "감각 신경(시각 신경): 눈 → 뇌", length: 0.1, speed: 20 },
  { id: "think", kind: "brain", name: "뇌가 보고 판단해요", delay: 0.15 },
  { id: "down", kind: "nerve", name: "뇌 → 척수로 명령이 내려가요", length: 0.4, speed: 60 },
  { id: "relay", kind: "relay", name: "척수에서 운동 신경으로 넘겨요", delay: 0.003 },
  { id: "motor", kind: "nerve", name: "운동 신경: 척수 → 팔 근육", length: 0.6, speed: 60 },
  { id: "muscle", kind: "muscle", name: "팔 근육이 움직여요", delay: MUSCLE_DELAY },
];

/** 한 단계에 걸리는 시간(초) */
export const stepTime = (step) => step.delay ?? step.length / step.speed;

/** 길 전체에 걸리는 시간(초) */
export const pathTime = (path) => path.reduce((sum, step) => sum + stepTime(step), 0);

/** 시작한 지 t초 뒤 신호가 있는 단계와 그 단계에서 간 정도(0~1). 시작 전은 index -1, 끝나면 index = 길이 */
export function stepAt(path, t) {
  if (t < 0) return { index: -1, progress: 0 };
  let start = 0;
  for (let i = 0; i < path.length; i += 1) {
    const time = stepTime(path[i]);
    if (t < start + time) return { index: i, progress: (t - start) / time };
    start += time;
  }
  return { index: path.length, progress: 1 };
}

/* ---------------- 반응 속도 재기 ---------------- */

/** 신호를 보고 이보다 빨리 누른 건 반응이 아니라 미리 누른 것으로 본다(초) */
export const FASTEST_HUMAN = 0.1;

/** 색이 바뀌기까지 기다리는 시간(초). random 은 0~1. 언제 바뀔지 알 수 없게 1.5~4초 사이로 */
export const randomWait = (random) => 1.5 + random * 2.5;

/** 색이 바뀐 때(goAt)와 누른 때(tapAt)로 판정한다 (둘 다 performance.now() 의 ms).
   아직 바뀌기 전(goAt 가 null)이거나 너무 빠르면 early, 아니면 걸린 초 */
export function judgeTap(goAt, tapAt) {
  if (goAt === null || tapAt - goAt < FASTEST_HUMAN * 1000) return { early: true };
  return { early: false, seconds: (tapAt - goAt) / 1000 };
}

/** 내 기록이 척수 반사보다 몇 배 걸렸는지 (반올림) */
export const timesSlower = (seconds, reflexSeconds = pathTime(REFLEX)) => Math.round(seconds / reflexSeconds);

/** 여러 번 잰 기록의 평균과 가장 빠른 기록(초) */
export function summarize(times) {
  return { average: times.reduce((a, b) => a + b, 0) / times.length, best: Math.min(...times) };
}

/** 0.2345 → "0.23초" */
export const secondsText = (seconds) => `${seconds.toFixed(2)}초`;
