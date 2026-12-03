/* 물질 레슨용 순수 함수 (three.js 없이 테스트 가능) */

/** 1기압에서 물의 온도(°C) → 상태. 0°C 에서 얼고 녹으며, 100°C 에서 끓는다 */
export function waterState(celsius) {
  if (celsius < 0) return { key: "solid", name: "얼음", kind: "고체" };
  if (celsius < 100) return { key: "liquid", name: "물", kind: "액체" };
  return { key: "gas", name: "수증기", kind: "기체" };
}

/** 물 표면에서 알갱이가 날아가는(증발) 빠르기: 0°C 에서도 조금, 끓는점에 가까울수록 빠르다 (초당 확률) */
export const evaporationRate = (celsius) => 0.003 + 0.05 * Math.max(0, Math.min(celsius, 100) / 100) ** 2;
