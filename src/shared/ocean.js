/* 깊은 바다의 숫자들: 깊이에 따른 빛·수압·수온과 깊이 막대 눈금 */

/** 마리아나 해구 챌린저 해연의 깊이(m). 재는 방법과 해마다 조금씩 달라(약 10,900~10,990m) 어림값을 쓴다 */
export const BOTTOM_M = 10900;
export const EVEREST_M = 8849;

/** 맑은 바닷물 1m 를 지날 때 빛이 줄어드는 정도(1/m, 어림값). 빨간빛이 가장 빨리, 파란빛이 가장 늦게 흡수된다 */
export const LIGHT_FADE = { red: 0.35, orange: 0.2, yellow: 0.09, green: 0.05, blue: 0.022 };

/** 물 위 햇빛을 1 로 볼 때 depth(m) 까지 내려온 그 색 빛의 양 */
export const lightLeft = (color, depth) => Math.exp(-LIGHT_FADE[color] * depth);

/** 그 깊이에서 그 색이 얼마나 또렷하게 보이는지(0~1): 가장 많이 남는 파란빛에 견준 비율.
   눈은 어두우면 밝기에 적응하므로, 색은 '남은 빛끼리의 비율'로 보인다 */
export const colorLeft = (color, depth) => lightLeft(color, depth) / lightLeft("blue", depth);

/** 수압(기압): 물 위 공기가 1기압, 물속으로 10m 내려갈 때마다 약 1기압씩 늘어난다 */
export const pressureAtm = (depth) => 1 + depth / 10;

/** 엄지손톱(약 1cm²) 위를 누르는 무게(kg). 1기압은 1cm² 마다 약 1.03kg 이 누르는 힘이다 */
export const thumbKg = (depth) => pressureAtm(depth) * 1.033;

/** 엄지손톱 위 무게를 아이에게 익숙한 것과 견준다. 무게가 몇 배씩 커지므로 비율(로그)로 가장 가까운 것을 고른다 */
export const WEIGHT_LIKE = [
  { kg: 1, text: "🥛 우유 1L 한 팩" },
  { kg: 6, text: "🍉 수박 한 통" },
  { kg: 30, text: "🐕 큰 개 한 마리" },
  { kg: 100, text: "🐼 판다 한 마리" },
  { kg: 600, text: "🐄 젖소 한 마리" },
  { kg: 1000, text: "🚗 작은 자동차 한 대" },
];

export function weightLike(kg) {
  let best = WEIGHT_LIKE[0];
  for (const item of WEIGHT_LIKE) {
    if (Math.abs(Math.log(kg / item.kg)) < Math.abs(Math.log(kg / best.kg))) best = item;
  }
  return best;
}

/** 열대 서태평양(마리아나 해구 위) 바닷물 온도(°C)의 어림 모습: 따뜻한 겉물 아래로 빠르게 차가워진다 */
const TEMPERATURE = [
  [0, 27],
  [60, 26],
  [200, 17],
  [500, 8],
  [1000, 4],
  [2000, 2.5],
  [4000, 1.5],
  [BOTTOM_M, 2],
];

export function waterTemp(depth) {
  for (let i = 1; i < TEMPERATURE.length; i += 1) {
    const [d1, t1] = TEMPERATURE[i];
    if (depth <= d1) {
      const [d0, t0] = TEMPERATURE[i - 1];
      return t0 + ((t1 - t0) * (depth - d0)) / (d1 - d0);
    }
  }
  return TEMPERATURE[TEMPERATURE.length - 1][1];
}

/** 깊이에 따라 나눈 바다의 층 */
export const ZONES = [
  { to: 200, icon: "☀️", name: "햇빛 드는 층", range: "0~200m" },
  { to: 1000, icon: "🌆", name: "어스름 층", range: "200~1,000m" },
  { to: 4000, icon: "🌙", name: "한밤 층", range: "1,000~4,000m" },
  { to: 6000, icon: "🌑", name: "깊은 바다 밑 층", range: "4,000~6,000m" },
  { to: Infinity, icon: "🕳️", name: "해구", range: "6,000m 아래" },
];

export const zoneAt = (depth) => ZONES.find((zone) => depth < zone.to) ?? ZONES[ZONES.length - 1];

/** 깊이 막대(0~1000) ↔ 깊이(m). 얕은 곳에서 일이 많이 일어나므로 위쪽 눈금을 넓게 쓴다 (세제곱) */
export const SLIDER_MAX = 1000;
export const depthAt = (s) => BOTTOM_M * (s / SLIDER_MAX) ** 3;
export const sliderAt = (depth) => SLIDER_MAX * Math.cbrt(depth / BOTTOM_M);

/** 깊이 글자: 1,000m 부터는 10m 단위로 끊는다 */
export const depthLabel = (depth) => `${(depth < 1000 ? Math.round(depth) : Math.round(depth / 10) * 10).toLocaleString("ko-KR")}m`;
