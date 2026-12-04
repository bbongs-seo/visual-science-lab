/* 역학적 에너지 계산 (롤러코스터 레슨). 높이는 m, 빠르기는 m/s, 에너지는 J */

export const G = 9.8;

/** 에너지가 높이 start 만큼 있던 차가 높이 height 에 왔을 때 빠르기.
   lost: 마찰로 잃은 에너지를 높이로 바꾼 값(m). 남은 에너지로 갈 수 없는 높이면 0 */
export const speedAt = (start, height, lost = 0) => Math.sqrt(2 * G * Math.max(start - lost - height, 0));

export const toKmh = (speed) => speed * 3.6;

/** 질량 mass 인 차가 처음 높이 start 에서 출발해 높이 height 에 왔을 때 에너지 나눔.
   마찰로 열·소리가 된 heat 를 빼고 남은 만큼이 운동 에너지다 (위치 + 운동 + 열 = 처음 에너지) */
export function energySplit(mass, start, height, heat = 0) {
  const total = mass * G * start;
  const potential = mass * G * height;
  return { total, potential, kinetic: Math.max(total - potential - heat, 0), heat };
}

/** 반지름 radius 인 고리 꼭대기를 빠르기 speed 로 지날 때 몸이 의자에 붙어 있는지.
   꼭대기에서 원을 그리려면 v²/r 만큼 아래로 당겨야 하는데, 중력(g)보다 작으면 몸이 의자에서 뜬다 */
export const loopTopOk = (speed, radius) => speed * speed >= G * radius;
