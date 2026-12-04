/* 식물의 한살이(강낭콩) 레슨이 쓰는 수치와 규칙.
   날수는 20~25°C 쯤 따뜻한 곳에서 키운 키 작은 강낭콩을 기준으로 한 대략값이다 (온도·품종에 따라 며칠씩 달라진다). */

/** 심은 뒤 날수로 본 주요 시점 */
export const BEAN_DAYS = {
  swell: 2, // 물을 머금고 다 부푼다
  root: 2.5, // 뿌리가 씨 껍질을 뚫고 나온다
  hook: 4, // 떡잎 아래 줄기가 고리 모양으로 자라기 시작한다
  emerge: 5.8, // 고리가 흙을 뚫고 올라온다
  open: 8.5, // 떡잎 두 장이 땅 위에서 벌어진다
  trueLeaf: 9.5, // 떡잎 사이에서 본잎이 나온다
  cotyledonDrop: 22, // 양분을 다 쓴 떡잎이 떨어진다
  flower: 40, // 꽃이 핀다
  pod: 47, // 꽃이 진 자리에 꼬투리가 자란다
  ripe: 80, // 꼬투리 속 씨가 다 여문다
  end: 90, // 씨를 맺은 포기가 말라 한살이를 마친다
};

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** 싹이 트는 조건: 물과 알맞은 온도(그리고 공기). 빛은 없어도 싹이 튼다 */
export const canSprout = ({ water = true, warm = true } = {}) => water && warm;

/** 싹이 튼 뒤 계속 자라는 조건: 이제는 빛도 있어야 잎이 스스로 양분을 만든다 */
export const canGrow = ({ water = true, warm = true, light = true } = {}) => canSprout({ water, warm }) && light;

/** 물을 머금은 씨의 길이 배율. 무게는 2배 가까이 늘고 길이는 약 1.3배가 된다 */
export function seedSwell(day, conditions) {
  if (!canSprout(conditions ?? {})) return 1; // 마른 씨는 그대로
  return 1 + 0.3 * smooth(0, BEAN_DAYS.swell, day);
}

/** 떡잎 속에 남은 양분 (1 → 0). 싹이 자라는 데 쓰여 줄어들고, 빛이 없으면 새로 채울 수 없어 더 빨리 바닥난다 */
export function cotyledonFood(day, conditions) {
  if (!canSprout(conditions ?? {})) return 1; // 싹이 트지 않으면 양분도 그대로
  const end = conditions?.light === false ? 17 : BEAN_DAYS.cotyledonDrop;
  return 1 - smooth(BEAN_DAYS.root, end, day) ** 0.8;
}

/** 원뿌리가 씨에서 아래로 뻗은 길이(cm). 상자 바닥(maxCm)에 닿으면 멈춘다 */
export function rootLength(day, maxCm = 17) {
  if (day <= BEAN_DAYS.root) return 0;
  const t = day - BEAN_DAYS.root;
  return Math.min(maxCm, 2.4 * t * smooth(0, 1.5, t) ** 0.5);
}

/** 떡잎 위 줄기의 길이(cm). 처음엔 천천히, 한 달쯤 부쩍 자라다가 꽃이 필 무렵 거의 멈춘다 (다 자라면 약 34cm) */
export function stemLength(day) {
  if (day <= BEAN_DAYS.trueLeaf - 0.5) return 0;
  const x = (day - (BEAN_DAYS.trueLeaf - 0.5)) / 22;
  return 34 * (1 - Math.exp(-(x ** 1.6)));
}

/** 줄기의 마디(cm, 떡잎 위에서 잰 거리): 첫 마디에 본잎 두 장이 마주 나고, 그 위로 세 쪽 겹잎이 하나씩 어긋나게 난다 */
export const NODES_CM = [4, 9, 14, 19, 24, 29, 32];

/** 마디 k 의 잎이 나오는 날: 줄기 끝이 그 마디보다 4cm 아래까지 자라면 끝눈에서 잎이 펼쳐지기 시작한다 */
export function leafBirthDay(k) {
  if (k === 0) return BEAN_DAYS.trueLeaf;
  const target = NODES_CM[k] - 4;
  let lo = BEAN_DAYS.trueLeaf;
  let hi = BEAN_DAYS.end;
  for (let i = 0; i < 40; i += 1) {
    const mid = (lo + hi) / 2;
    if (stemLength(mid) < target) lo = mid;
    else hi = mid;
  }
  return hi;
}

/** 지금까지 나온 본잎 수 (첫 마디는 홑잎 두 장, 그 위는 세 쪽 겹잎 하나를 한 장으로 센다) */
export function trueLeafCount(day, conditions) {
  if (!canGrow(conditions ?? {})) return 0;
  let count = 0;
  NODES_CM.forEach((_, k) => {
    if (day >= leafBirthDay(k)) count += k === 0 ? 2 : 1;
  });
  return count;
}

/** 지금 단계: 정보판 제목과 짧은 설명 */
export function stageAt(day, conditions) {
  const c = conditions ?? {};
  if (!canSprout(c)) return { key: "dry", title: day < 1 ? "씨앗을 심었어요" : "싹이 트지 않아요", sub: "물이 없으면 씨가 깨어나지 않아요" };
  if (day < 0.3) return { key: "plant", title: "씨앗을 심었어요", sub: "흙에 물을 흠뻑 주었어요" };
  if (day < BEAN_DAYS.root) return { key: "swell", title: "씨가 물을 머금고 부풀어요", sub: "물을 빨아들여 씨 껍질이 쭈글쭈글해졌다 팽팽해져요" };
  if (day < BEAN_DAYS.hook + 0.5) return { key: "root", title: "뿌리가 가장 먼저 나와요", sub: "원뿌리는 아래로 곧게 자라요" };
  if (day < 7.4) return { key: "hook", title: "고리 모양 줄기가 흙을 뚫어요", sub: "구부린 줄기가 떡잎을 끌고 올라와요" };
  if (!canGrow(c)) {
    if (day < 17) return { key: "pale", title: "빛이 없어도 싹은 텄어요", sub: "그런데 노랗고 가늘게 길쭉해져요" };
    return { key: "wilt", title: "양분이 바닥나 시들어요", sub: "빛이 없으면 잎이 양분을 만들 수 없어요" };
  }
  if (day < BEAN_DAYS.trueLeaf + 0.5) return { key: "cotyledon", title: "떡잎 두 장이 땅 위로 나왔어요", sub: "햇빛을 받아 초록색으로 변해요" };
  if (day < 17) return { key: "trueLeaf", title: "떡잎 사이에서 본잎이 나와요", sub: "떡잎 속 양분을 쓰며 자라요" };
  if (day < BEAN_DAYS.flower - 4) return { key: "grow", title: "줄기가 자라고 잎이 늘어나요", sub: "이제 잎이 햇빛으로 양분을 만들어요" };
  if (day < BEAN_DAYS.pod) return { key: "flower", title: day < BEAN_DAYS.flower ? "꽃봉오리가 맺혔어요" : "꽃이 피었어요", sub: "꽃가루받이가 되면 열매가 생겨요" };
  if (day < BEAN_DAYS.ripe) return { key: "pod", title: "꽃이 진 자리에 꼬투리가 자라요", sub: "꼬투리 속에서 씨가 자라요" };
  if (day < BEAN_DAYS.end) return { key: "ripe", title: "꼬투리 속에 새 씨가 여물었어요", sub: "씨를 맺은 포기는 누렇게 말라 가요" };
  return { key: "end", title: "한살이 끝! 다시 심으면 또 시작해요", sub: "씨 → 싹 → 잎·줄기 → 꽃 → 열매 → 씨" };
}
