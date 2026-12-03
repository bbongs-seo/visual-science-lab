/* 땅의 변화 레슨용 순수 함수 (three.js 없이 테스트 가능) */

/** 화산: 마그마가 차오른 정도(0~1) → 단계. 분화 전에 땅이 흔들리는(화산 지진) 단계가 온다 */
export const QUAKE_FROM = 0.6;
export const ERUPT_FROM = 0.9;
export function volcanoStage(fill) {
  if (fill >= ERUPT_FROM) return "erupt";
  if (fill >= QUAKE_FROM) return "quake";
  if (fill >= 0.15) return "rising";
  return "quiet";
}

/** 지층: 쌓이는 차례 (아래부터). 진흙은 이암, 모래는 사암, 자갈은 역암이 된다 */
export const STRATA = [
  { id: "gravel", name: "자갈", rock: "역암", color: 0x8a7a6a },
  { id: "sand", name: "모래", rock: "사암", color: 0xd8b878 },
  { id: "mud", name: "진흙", rock: "이암", color: 0x7a6a5a },
  { id: "sand2", name: "모래", rock: "사암", color: 0xe2c68a },
  { id: "mud2", name: "진흙", rock: "이암", color: 0x8c7a66 },
  { id: "gravel2", name: "자갈", rock: "역암", color: 0x9a8c7c },
];
export const DEPOSIT_END = 0.7; // 여기까지 물속에서 층이 쌓인다
export const UPLIFT_END = 0.85; // 여기까지 땅이 솟아오르고, 그 뒤로 깎인다
export const SHELL_LANDS = 1; // 조개는 이 층 위에 가라앉는다

/** 흐른 시간(0~1) → 층마다 쌓인 정도(0~1), 솟아오른 정도, 깎인 정도 */
export function strataAt(time) {
  const per = DEPOSIT_END / STRATA.length;
  const filled = STRATA.map((_, i) => Math.min(Math.max((time - i * per) / per, 0), 1));
  const uplift = Math.min(Math.max((time - DEPOSIT_END) / (UPLIFT_END - DEPOSIT_END), 0), 1);
  const erosion = Math.min(Math.max((time - UPLIFT_END) / (1 - UPLIFT_END), 0), 1);
  return { filled, uplift, erosion, shellBuried: filled[SHELL_LANDS + 1] > 0.5 };
}

/* ---------------------------------------------------------
   흐르는 물: 산(왼쪽, x=-10)에서 바다(오른쪽, x=10)로. 상류는 가파르고 하류는 완만하다
   --------------------------------------------------------- */

export const RIVER_START = -10;
export const RIVER_END = 10;
export const MOUTH = 6.5; // 강이 바다와 만나는 곳

/** 강 바닥 기울기를 뺀 땅 높이 */
export const landHeight = (x) => 6.2 * ((RIVER_END - x) / (RIVER_END - RIVER_START)) ** 2 - 0.6;

/** x 에서의 경사 (오른쪽으로 갈 때 내려가는 정도) */
export const slopeAt = (x) => (landHeight(x - 0.01) - landHeight(x + 0.01)) / 0.02;

/** 흐른 시간(0~1)에 강이 땅을 깎은 깊이: 경사가 급하고 물이 빠른 상류일수록 깊다 */
export const erosionDepth = (x, time) => time * 1.4 * Math.min(slopeAt(x) / slopeAt(RIVER_START), 1);

/** 하구에 쌓인 모래 높이 (강이 바다로 들어가며 느려져 실어 온 것을 내려놓는다) */
export const depositHeight = (x, time) => time * 0.9 * Math.exp(-(((x - MOUTH) / 1.6) ** 2));
