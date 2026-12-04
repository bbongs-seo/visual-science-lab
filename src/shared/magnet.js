/* 전자석 레슨 계산 (three.js 없이 테스트 가능한 순수 함수)
   코일은 x 축을 따라 눕혀 두고 가운데가 원점이다. 자기장은 코일 양 끝(x = ±half)에 N극과 S극이 하나씩 있는
   '두 극 모형'으로 계산한다. 코일 밖에서는 실제 코일(솔레노이드)이 만드는 자기장과 모양이 거의 같다. 세기는 상대값이다. */

export const AMP_TURNS_PER_CLIP = 25; // 철심 전자석이 클립 하나를 더 붙잡는 데 드는 '감은 수 × 전류'(어림값)
export const MAX_CLIPS = 12; // 못 끝에 매달릴 자리가 이만큼뿐이다
export const CORE_GAIN = 50; // 쇠못(철심)이 자기장을 키우는 정도(어림값): 못을 빼면 이만큼 약해진다

function addPole(out, dx, dy, dz, charge) {
  const d2 = dx * dx + dy * dy + dz * dz + 1e-9;
  const k = charge / (d2 * Math.sqrt(d2)); // 극에서 멀어질수록 거리의 제곱에 반비례해 약해진다
  out.x += dx * k;
  out.y += dy * k;
  out.z += dz * k;
}

/** 점 (x, y, z) 의 자기장 방향과 상대 세기. north = 1 이면 +x 끝이 N극, -1 이면 -x 끝이 N극.
   자석 밖에서는 N극에서 나와 S극으로 들어간다. 매 프레임 새 객체를 만들지 않도록 결과를 out 에 담는다 */
export function magnetField(x, y, z, half, north = 1, out = { x: 0, y: 0, z: 0 }) {
  out.x = out.y = out.z = 0;
  addPole(out, x - north * half, y, z, 1);
  addPole(out, x + north * half, y, z, -1);
  return out;
}

/** 오른손 법칙: 전류가 -x 끝으로 들어가 +x 쪽으로 감겨 나가는 코일(이 레슨의 감는 방향)은 +x 끝이 N극이다.
   전지를 뒤집으면(reversed) 전류가 반대로 흘러 N극이 -x 끝으로 바뀐다 */
export const northEnd = (reversed) => (reversed ? -1 : 1);

/** 전자석의 세기(상대값): 감은 수와 전류에 비례하고, 쇠못이 있으면 훨씬 세진다 */
export const magnetStrength = (turns, current, core = true) => turns * current * (core ? CORE_GAIN : 1);

/** 못 끝에 붙는 클립 수(어림): 세기에 비례하고 매달릴 자리(MAX_CLIPS)를 넘지 않는다 */
export function clipCount(turns, current, core = true) {
  const n = magnetStrength(turns, current, core) / CORE_GAIN / AMP_TURNS_PER_CLIP;
  return Math.max(0, Math.min(MAX_CLIPS, Math.floor(n + 1e-9))); // 2.5A × 100번 같은 딱 떨어지는 값이 소수 오차로 9가 되지 않게
}
