/* 뼈와 근육: 팔꿈치를 굽히고 펼 때 근육 길이·굵기와 당기는 힘 (three.js 없이 테스트할 수 있는 순수 함수).
   옆에서 본 팔을 평면 좌표로 적는다. 팔꿈치 관절 가운데가 원점, 위팔뼈는 +y(어깨 쪽), 손바닥 쪽(앞)이 +x.
   그림 단위 1 은 어른 팔로 치면 약 10cm 다 */

/** 팔꿈치를 굽힐 수 있는 가장 큰 각도(°). 실제로는 약 140° 쯤에서 위팔과 아래팔의 살이 맞닿아 멈춘다 */
export const BEND_MAX = 130;

const rad = (deg) => (deg * Math.PI) / 180;
const lerp = (a, b, t) => a + (b - a) * t;

/** 아래팔 위의 점 [x, y] (팔을 쭉 폈을 때 자리) 를 팔꿈치를 angle° 굽힌 자리로 옮긴다 */
export function onForearm([x, y], angle) {
  const c = Math.cos(rad(angle));
  const s = Math.sin(rad(angle));
  return [x * c - y * s, x * s + y * c];
}

/* 근육이 지나는 길: 위쪽 끝(어깨) → 근육 배를 지나는 점들 → 아래팔뼈에 붙는 자리.
   tendons 는 위·아래 힘줄 길이: 힘줄은 거의 늘어나지 않아서 근육 길이가 바뀌면 가운데 배만 짧아지고 길어진다 */
export const BICEPS = {
  origin: [0.12, 3.5], // 어깨뼈 (위팔뼈 머리 위를 넘어간다)
  path: [[0.42, 2.6], [0.5, 1.5]],
  insert: [0.26, -0.55], // 노뼈 앞쪽, 실제로는 팔꿈치에서 약 4cm, 잘 보이게 조금 아래에 붙였다
  tendons: [0.5, 1.0],
};
export const TRICEPS = {
  origin: [-0.34, 3.0], // 어깨뼈 아래쪽과 위팔뼈 뒤쪽
  path: [[-0.52, 2.3], [-0.5, 1.2]],
  slide: [[-0.25, 0.75], [-0.4, 0.1]], // 힘줄이 위팔뼈 끝 뒤를 미끄러지는 자리 (쭉 폈을 때 → 다 굽혔을 때)
  insert: [-0.14, 0.38], // 자뼈 끝 팔꿈치머리 (팔꿈치 뒤 뾰족한 곳)
  tendons: [0.35, 0.55],
};

/** 팔꿈치를 angle° 굽혔을 때 근육이 지나는 점들 */
export function musclePath(muscle, angle) {
  const points = [muscle.origin, ...muscle.path];
  if (muscle.slide) {
    const t = Math.min(1, Math.max(0, angle / BEND_MAX));
    points.push([lerp(muscle.slide[0][0], muscle.slide[1][0], t), lerp(muscle.slide[0][1], muscle.slide[1][1], t)]);
  }
  points.push(onForearm(muscle.insert, angle));
  return points;
}

/** 근육 전체 길이 (점들을 곧게 이은 길이) */
export function muscleLength(muscle, angle) {
  const p = musclePath(muscle, angle);
  let length = 0;
  for (let i = 1; i < p.length; i += 1) length += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  return length;
}

/** 근육 배(힘줄을 뺀 붉은 부분) 길이 */
export const bellyLength = (muscle, angle) => muscleLength(muscle, angle) - muscle.tendons[0] - muscle.tendons[1];

/** 쭉 폈을 때보다 몇 배 굵은지: 근육은 부피가 그대로라 배가 짧아지면 굵어진다 (원기둥이면 굵기 ∝ √(1/길이)) */
export const thickness = (muscle, angle) => Math.sqrt(bellyLength(muscle, 0) / bellyLength(muscle, angle));

/** 팔꿈치~손바닥 거리 ÷ 팔꿈치~알통 근육이 붙은 자리 (어른 팔로 약 28cm ÷ 약 4cm) */
export const LEVER = 7;

/** 손에 든 공을 그 자리에서 버틸 때 알통 근육이 당기는 힘이 공 무게의 몇 배인지.
   위팔을 곧게 내린 채 팔꿈치를 angle° 굽히면 공이 팔꿈치에서 옆으로 떨어진 거리는 sin(angle) 에 비례한다
   (근육이 붙은 자리까지의 거리는 어느 각도에서나 같다고 본다) */
export const pullRatio = (angle) => LEVER * Math.sin(rad(Math.min(180, Math.max(0, angle))));

/** 뼈와 근육 수 */
export const BODY_COUNTS = {
  adultBones: 206,
  newbornBones: [270, 300], // 자라면서 여러 뼈가 서로 붙는다
  handBones: 27, // 손목뼈 8 + 손바닥뼈 5 + 손가락뼈 14
  footBones: 26, // 발목뼈 7 + 발바닥뼈 5 + 발가락뼈 14
  muscles: 600, // 600개가 넘는다
  stapesMm: 3, // 가장 작은 뼈, 귓속 등자뼈
};

/** 두 손과 두 발의 뼈를 모두 더한 수 */
export const handAndFootBones = () => 2 * (BODY_COUNTS.handBones + BODY_COUNTS.footBones);
