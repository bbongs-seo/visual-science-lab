import { describe, expect, it } from "vitest";
import { addLights, lightColorName, lightRecipe } from "../src/shared/optics.js";

describe("빛의 삼원색", () => {
  it("두 빛을 겹치면 노랑·청록·자홍, 세 빛을 모두 겹치면 하양", () => {
    expect(lightColorName(addLights({ r: true, g: true }))).toBe("노랑");
    expect(lightColorName(addLights({ g: true, b: true }))).toBe("청록");
    expect(lightColorName(addLights({ r: true, b: true }))).toBe("자홍");
    expect(lightColorName(addLights({ r: true, g: true, b: true }))).toBe("하양");
    expect(lightColorName(addLights({}))).toBe("검정");
  });

  it("빛은 더할수록 밝아지지만 화면이 그릴 수 있는 1을 넘지 않는다", () => {
    expect(addLights({ r: 1, g: 0.4, b: 2 })).toEqual({ r: 1, g: 0.4, b: 1 });
    expect(addLights({ r: -1 }).r).toBe(0);
  });

  it("어떤 빛이 더해졌는지 글로 알려 준다", () => {
    expect(lightRecipe({ r: 1, g: 1, b: 0 })).toBe("빨강 + 초록 = 노랑");
    expect(lightRecipe({ r: 1, g: 1, b: 1 })).toBe("빨강 + 초록 + 파랑 = 하양");
    expect(lightRecipe({ r: 0, g: 0, b: 1 })).toBe("파랑만 켜짐");
    expect(lightRecipe({ r: 0, g: 0, b: 0 })).toBe("모두 꺼지면 검정");
  });
});
