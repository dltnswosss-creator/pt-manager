import { describe, expect, test } from "vitest";
import { cleanReps, formatReps, repsBoxes, repsForSave, setRepsBox, volumeKg, weightForSave } from "../setReps";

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
  test("'회'·'회씩'은 떼고 숫자만 남기며, 표시할 때 한 번만 붙인다", () => {
    expect(["10회", "10회씩", "12 ", "15회/10회/12회", "10~12회", "20개"].map(cleanReps)).toEqual(["10", "10", "12", "15/10/12", "10~12", "20"]);
    expect(["30초", "12회/측", "8회 호흡", "15(초)"].map(cleanReps)).toEqual(["30초", "12회/측", "8회 호흡", "15(초)"]);
    expect(["10회", "15/15/12", "20초", "12회/측", "12/30초", "12/?/10", "", null].map(formatReps)).toEqual(["10회", "15/15/12회", "20초", "12회/측", "12회/30초", "12/?/10회", "", ""]);
    expect(repsForSave("3", "10회/10회/10회씩")).toBe("10");
  });
  test("저장할 때 줄어든 세트의 횟수는 빼고, 손대지 않은 값은 그대로", () => {
    expect(repsForSave("2", "15/12/10")).toBe("15/12");
    expect(repsForSave("3", "10~12")).toBe("10~12");
    expect(repsForSave("3", "")).toBeNull();
  });
});

describe("칸에 한 글자씩 입력", () => {
  // 실제 입력처럼, 매번 화면에 보이는 값에 이어서 친다
  const type = (sets: string, start: string, index: number, text: string) => {
    let reps = setRepsBox(sets, start, index, "");
    for (const ch of text) reps = setRepsBox(sets, reps, index, repsBoxes(sets, reps)[index] + ch);
    return reps;
  };
  test("'12회/측' 기록을 고쳐도 다른 칸으로 번지거나 늘어나지 않는다", () => {
    const reps = type("3", "12회/측", 0, "10회/측");
    expect(repsBoxes("3", reps)).toEqual(["10회 측", "12회 측", "12회 측"]);
    expect(repsForSave("3", reps)).toBe("10회 측/12회 측/12회 측");
    expect(formatReps(repsForSave("3", reps))).toBe("10회 측/12회 측/12회 측");
  });
  test("숫자가 없는 글자나 띄어쓰기를 쳐도 칸이 깨지지 않는다", () => {
    expect(repsBoxes("3", type("3", "12", 1, "좌 10"))).toEqual(["12", "좌 10", "12"]);
    expect(repsBoxes("2", type("2", "12", 1, "실패"))).toEqual(["12", "실패"]);
    expect(repsBoxes("3", setRepsBox("3", "12", 0, "12 "))).toEqual(["12 ", "12", "12"]);
    expect(repsForSave("3", "12 /12/12")).toBe("12");
    expect(formatReps("12/?실패")).toBe("12회/실패");
  });
});

describe("세트별 중량과 볼륨", () => {
  const rec = (over: object) => ({ sets: 3, reps: "10", weight: null, setWeights: null, unit: "kg", ...over });
  test("중량이 다를 때만 세트별로 저장하고 대표 중량은 가장 무거운 세트", () => {
    expect(weightForSave("4", "20/25/25/25")).toEqual({ weight: 25, setWeights: "20/25/25/25" });
    expect(weightForSave("3", "12.5")).toEqual({ weight: 12.5, setWeights: null });
    expect(weightForSave("2", "10/12/20")).toEqual({ weight: 12, setWeights: "10/12" });
    expect(weightForSave("1", "10/12")).toEqual({ weight: 12, setWeights: null });
    expect(weightForSave("3", "")).toEqual({ weight: null, setWeights: null });
  });
  test("세트마다 중량 × 횟수를 더한다", () => {
    expect(volumeKg(rec({ sets: 4, reps: "12/12/12/10", weight: 25, setWeights: "20/25/25/25" }))).toBe(1090);
    expect(volumeKg(rec({ sets: 2, setWeights: "10/12", weight: 12 }))).toBe(220);
  });
  test("예전 기록은 대표 중량을 모든 세트에 적용", () => {
    expect(volumeKg(rec({ weight: 20, reps: "8~10" }))).toBe(540);
    expect(volumeKg(rec({ weight: 100, unit: "lbs" }))).toBeCloseTo(1360.8, 1);
  });
  test("맨몸·시간·세트 없는 기록은 계산하지 않고, 모르는 세트는 건너뛴다", () => {
    expect(volumeKg(rec({}))).toBeNull();
    expect(volumeKg(rec({ weight: 10, reps: "20초" }))).toBeNull();
    expect(volumeKg(rec({ weight: 10, sets: null }))).toBeNull();
    expect(volumeKg(rec({ setWeights: "?/10/10", weight: 10 }))).toBe(200);
  });
});
