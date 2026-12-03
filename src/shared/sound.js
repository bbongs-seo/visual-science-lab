/* 소리 레슨용 순수 함수와 줄 튕기는 소리 (Web Audio) */

/** 낮은 도부터 높은 도까지 여덟 음 (평균율, 가온 도 = 261.63Hz) */
export const NOTES = [
  { name: "도", hz: 261.63 },
  { name: "레", hz: 293.66 },
  { name: "미", hz: 329.63 },
  { name: "파", hz: 349.23 },
  { name: "솔", hz: 392.0 },
  { name: "라", hz: 440.0 },
  { name: "시", hz: 493.88 },
  { name: "높은 도", hz: 523.25 },
];

export const FULL_STRING_CM = 64;

/** 같은 줄을 같은 세기로 당겼을 때 떨리는 길이는 높이(진동수)에 반비례한다 */
export const stringLength = (hz) => (FULL_STRING_CM * NOTES[0].hz) / hz;

/** 줄을 튕긴 소리 하나를 만든다 (Karplus-Strong: 잡음을 줄 길이만큼 돌리며 점점 부드럽게) */
export function pluckBuffer(context, hz, seconds = 2.2) {
  const rate = context.sampleRate;
  const period = Math.max(2, Math.round(rate / hz));
  const buffer = context.createBuffer(1, Math.round(rate * seconds), rate);
  const out = buffer.getChannelData(0);
  const ring = new Float32Array(period);
  for (let i = 0; i < period; i += 1) ring[i] = Math.random() * 2 - 1;
  for (let i = 0; i < out.length; i += 1) {
    const j = i % period;
    out[i] = ring[j];
    ring[j] = 0.497 * (ring[j] + ring[(j + 1) % period]);
  }
  return buffer;
}
