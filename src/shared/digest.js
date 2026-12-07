/* 먹은 음식의 여행: 기관마다 머무는 시간, 막대 값 ↔ 먹은 뒤 시간, 소화관이 물결처럼 조이는 모양
   (three.js 없이 테스트 가능한 순수 함수) */

/** 음식이 지나가는 차례. hours 는 어른이 보통 식사를 했을 때 그 기관을 떠나는 대강의 시각(먹은 뒤 몇 시간).
   사람·음식·날마다 많이 달라서 보기로 고른 값이다 (위 약 2~4시간, 작은창자 약 2~6시간, 큰창자 약 10~30시간 이상).
   room 은 막대에서 차지하는 길이: 몇 초짜리 입·식도도 몇 시간짜리 큰창자만큼 막대 자리를 준다 */
export const STAGES = [
  { id: "mouth", name: "입", hours: 30 / 3600, room: 1 },
  { id: "esophagus", name: "식도", hours: 40 / 3600, room: 1 },
  { id: "stomach", name: "위", hours: 3, room: 1 },
  { id: "small", name: "작은창자", hours: 7, room: 1 },
  { id: "large", name: "큰창자", hours: 28, room: 1 },
  { id: "anus", name: "항문", hours: 30, room: 0.4 },
];

/** 막대 끝 값 (room 을 모두 더한 값) */
export const TRIP_END = STAGES.reduce((sum, s) => sum + s.room, 0);

/** 막대 값 u(0~TRIP_END) → 지금 기관과 그 기관 안에서 간 정도 f(0~1) */
export function stageAt(u) {
  let start = 0;
  for (let index = 0; index < STAGES.length; index += 1) {
    const stage = STAGES[index];
    if (u < start + stage.room || index === STAGES.length - 1) {
      return { stage, index, f: Math.min(1, Math.max(0, (u - start) / stage.room)) };
    }
    start += stage.room;
  }
  return null; // 닿지 않는다
}

/** 막대 값 u → 먹은 뒤 지난 시간(시간). 기관 안에서는 고르게 흐른다 */
export function hoursAt(u) {
  const { index, f } = stageAt(u);
  const from = index === 0 ? 0 : STAGES[index - 1].hours;
  return from + (STAGES[index].hours - from) * f;
}

/** 지난 시간을 아이가 읽기 쉬운 말로: 10초 · 25분 · 2시간 30분 · 20시간 */
export function formatElapsed(hours) {
  const seconds = Math.round(hours * 3600);
  if (seconds < 60) return `${seconds}초`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}분`;
  if (hours >= 10) return `${Math.round(hours)}시간`;
  const minutes = Math.round((hours % 1) * 6) * 10; // 10분 단위
  const whole = Math.floor(hours) + (minutes === 60 ? 1 : 0);
  return minutes % 60 === 0 ? `${whole}시간` : `${whole}시간 ${minutes}분`;
}

/** 관 벽이 조인 정도(0~1). x 는 관을 따라 간 거리, t 는 시간(초).
   조임 물결이 앞쪽(x 가 커지는 쪽, 위·항문 쪽)으로 나아가므로 몸이 거꾸로 서도 음식이 밀려 간다.
   장면의 GLSL 도 같은 식을 쓴다 */
export function peristalsis(x, t, wavelength, speed) {
  const phase = (x - speed * t) / wavelength;
  return ((0.5 + 0.5 * Math.cos(phase * Math.PI * 2)) ** 6);
}

/** 작은창자 안쪽 벽 넓이(주름과 융털까지 펼친 값, 어른 약 30m²)와 교실 바닥(약 7.5m × 9m) */
export const VILLI_AREA_M2 = 30;
export const CLASSROOM_M2 = 7.5 * 9;
