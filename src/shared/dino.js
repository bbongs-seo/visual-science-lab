/* 공룡 크기 비교: 공룡 자료와 버스·어린이와 견주는 계산.
   크기는 화석 뼈로 어림한 값이라 연구마다 다르다. 널리 쓰이는 값의 가운데쯤을 골랐다. */

export const CHILD_HEIGHT = 1.4; // 10살 어린이 키(m)
export const BUS_LENGTH = 12; // 큰 버스 길이(m)
export const BUS_HEIGHT = 3.2;

/** 작은 것부터 큰 것 순서. length: 몸길이(m), height: 가장 높은 곳(m), mass: kg, mya: 몇 백만 년 전에 살았나 */
export const DINOSAURS = [
  { id: "compy", name: "콤프소그나투스", slider: "콤프소\n그나투스", length: 1, height: 0.4, mass: 3, mya: 150 },
  { id: "raptor", name: "벨로키랍토르", slider: "벨로키\n랍토르", length: 2, height: 0.7, mass: 15, mya: 75 },
  { id: "stego", name: "스테고사우루스", slider: "스테고\n사우루스", length: 9, height: 4, mass: 5000, mya: 150 },
  { id: "trex", name: "티라노사우루스", slider: "티라노\n사우루스", length: 12, height: 4, mass: 8000, mya: 67 },
  { id: "brachio", name: "브라키오사우루스", slider: "브라키오\n사우루스", length: 22, height: 12, mass: 40000, mya: 153 },
  { id: "argentino", name: "아르젠티노사우루스", slider: "아르젠티노\n사우루스", length: 33, height: 8, mass: 70000, mya: 95 },
];

/** 몸길이가 버스 몇 대만 한가 */
export const busCount = (length) => length / BUS_LENGTH;

/** 높이가 어린이 키 몇 배인가 */
export const childCount = (height) => height / CHILD_HEIGHT;

/** 무게를 아이가 읽기 쉬운 말로: 1톤 넘으면 톤으로 */
export const formatMass = (kg) => (kg >= 1000 ? `약 ${Math.round(kg / 1000)}톤` : `약 ${kg}kg`);

/** 몇 백만 년 전을 "약 1억 5,000만 년 전" 처럼 */
export function formatAgo(mya) {
  const man = mya * 100; // 백만 = 100만
  const eok = Math.floor(man / 10000);
  const rest = man % 10000;
  const parts = [eok && `${eok}억`, rest && `${rest.toLocaleString("ko-KR")}만`].filter(Boolean);
  return `약 ${parts.join(" ")} 년 전`;
}

/** 두 공룡이 살았던 때 사이가 몇 백만 년인가 */
export const yearsBetween = (a, b) => Math.abs(a.mya - b.mya);
