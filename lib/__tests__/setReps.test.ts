import { describe, expect, test } from "vitest";
import { repsBoxes, repsForSave, setRepsBox } from "../setReps";

describe("세트별 횟수 칸", () => {
  test("세트 수만큼 칸을 나눈다", () => {
    expect(repsBoxes("3", "15/15/12")).toEqual(["15", "15", "12"]);
    expect(repsBoxes("3", "12")).toEqual(["12", "12", "12"]);
    expect(repsBoxes("3", "12/?/10")).toEqual(["12", "", "10"]);
    expect(repsBoxes("4", "15/15/12")).toEqual(["15", "15", "12", ""]);
  });
  test("세트가 1개이거나 비어 있으면 한 칸", () => {
    expect(repsBoxes("", "12")).toEqual(["12"]);
    expect(repsBoxes("1", "10/10")).toEqual(["10/10"]);
  });
  test("'12회/측'은 세트별 기록으로 보지 않는다", () => {
    expect(repsBoxes("3", "12회/측")).toEqual(["12회/측", "12회/측", "12회/측"]);
    expect(repsForSave("3", "12회/측")).toBe("12회/측");
  });
  test("한 칸을 고치면 나눠 저장하고, 모두 같으면 하나로 합친다", () => {
    expect(setRepsBox("3", "12", 2, "10")).toBe("12/12/10");
    expect(setRepsBox("3", "12/12/10", 2, "12")).toBe("12");
    expect(setRepsBox("3", "", 0, "15")).toBe("15/?/?");
    expect(setRepsBox("3", "15/?/?", 0, "")).toBe("");
    expect(setRepsBox("", "", 0, "30초")).toBe("30초");
  });
  test("저장할 때 줄어든 세트의 횟수는 빼고, 손대지 않은 값은 그대로", () => {
    expect(repsForSave("2", "15/12/10")).toBe("15/12");
    expect(repsForSave("3", "10~12")).toBe("10~12");
    expect(repsForSave("3", "")).toBeNull();
  });
});
