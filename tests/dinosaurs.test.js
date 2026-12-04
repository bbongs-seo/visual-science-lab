import { describe, expect, it } from "vitest";
import { DINOSAURS, busCount, childCount, formatAgo, formatMass, yearsBetween } from "../src/shared/dino.js";

const find = (id) => DINOSAURS.find((d) => d.id === id);

describe("공룡 크기 비교", () => {
  it("공룡은 작은 것부터 큰 것 순서로 줄 서 있다", () => {
    const lengths = DINOSAURS.map((d) => d.length);
    expect(lengths).toEqual([...lengths].sort((a, b) => a - b));
  });

  it("아르젠티노사우루스는 버스 3대쯤, 티라노사우루스는 버스 1대 길이다", () => {
    expect(busCount(find("argentino").length)).toBeGreaterThan(2.5);
    expect(busCount(find("argentino").length)).toBeLessThan(3);
    expect(busCount(find("trex").length)).toBe(1);
    expect(childCount(find("compy").height)).toBeLessThan(1); // 어린이보다 작은 공룡도 있다
  });

  it("스테고사우루스와 티라노사우루스 사이가 티라노사우루스와 우리 사이보다 길다", () => {
    const trex = find("trex");
    expect(yearsBetween(find("stego"), trex)).toBeGreaterThan(trex.mya);
  });

  it("무게와 시대를 읽기 쉬운 말로 바꾼다", () => {
    expect(formatMass(15)).toBe("약 15kg");
    expect(formatMass(70000)).toBe("약 70톤");
    expect(formatAgo(150)).toBe("약 1억 5,000만 년 전");
    expect(formatAgo(67)).toBe("약 6,700만 년 전");
    expect(formatAgo(100)).toBe("약 1억 년 전");
  });
});
