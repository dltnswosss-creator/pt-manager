import { describe, it, expect } from "vitest";
import { cleanClientName } from "../clientName";

describe("cleanClientName", () => {
  it("끝의 님을 뗀다", () => {
    expect(cleanClientName("최현진님")).toBe("최현진");
    expect(cleanClientName(" 최현진 님 ")).toBe("최현진");
  });
  it("님이 없으면 그대로", () => {
    expect(cleanClientName("김효주")).toBe("김효주");
  });
  it("이름 자체가 님이면 지우지 않는다", () => {
    expect(cleanClientName("님")).toBe("님");
  });
});
