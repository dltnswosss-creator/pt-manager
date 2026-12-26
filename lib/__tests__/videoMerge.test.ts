import { describe, test, expect } from "vitest";
import { mergeVideoAnalysis, UNKNOWN_EXERCISE, type MergeableRow } from "../videoMerge";
import type { VideoAnalysisResult } from "../videoAnalysis";

const row = (over: Partial<MergeableRow> = {}): MergeableRow => ({
  name: "스쿼트", reps: "", weight: "", unit: "kg", memo: "",
  warnings: [], evidence: [], swapSuggested: false, nameSuggestion: null, aiName: null, fromVideo: false,
  ...over,
});
const result = (over: Partial<VideoAnalysisResult> = {}): VideoAnalysisResult => ({
  exercise: "스쿼트", weight: 40, unit: "kg", reps: "12", cues: [], evidence: ["소리: '40킬로 … 열둘'"],
  warnings: [], swapSuggested: false, nameSuggestion: null,
  ...over,
});

describe("영상 분석 결과 합치기", () => {
  test("비어 있는 중량·횟수를 채우고 영상 표시", () => {
    const r = mergeVideoAnalysis(row(), result());
    expect(r).toMatchObject({ weight: "40", reps: "12", fromVideo: true, warnings: [] });
  });

  test("이미 있는 값은 덮어쓰지 않고, 영상이 더 무거우면 확인 표시", () => {
    const r = mergeVideoAnalysis(row({ weight: "30", reps: "12" }), result());
    expect(r.weight).toBe("30");
    expect(r.warnings).toEqual(["영상에서는 40kg로 보여요 (기록 30kg)"]);
    expect(r.fromVideo).toBe(false);
  });

  test("세트별 횟수(12/10/8) 중 하나와 같으면 어긋난 것으로 보지 않음", () => {
    const r = mergeVideoAnalysis(row({ weight: "40", reps: "12/10/8" }), result({ reps: "10" }));
    expect(r.warnings).toEqual([]);
  });

  test("영상보다 가벼운 세트는 정상 (카드 중량은 탑 세트)", () => {
    const r = mergeVideoAnalysis(row({ weight: "60", reps: "12" }), result({ weight: 40 }));
    expect(r.warnings).toEqual([]);
  });

  test("이름 미확인 카드는 영상 이름으로 채우고 영상 경고도 넘긴다", () => {
    const r = mergeVideoAnalysis(
      row({ name: UNKNOWN_EXERCISE }),
      result({ exercise: "레그프레스", warnings: ["중량은 화면에서 읽은 값이에요. 맞는지 확인해 주세요"] })
    );
    expect(r.name).toBe("레그프레스");
    expect(r.aiName).toBe("레그프레스");
    expect(r.warnings).toEqual(["중량은 화면에서 읽은 값이에요. 맞는지 확인해 주세요"]);
  });

  test("코칭 큐는 중복 없이 메모에 추가", () => {
    const r = mergeVideoAnalysis(row({ memo: "코칭: 무릎 바깥으로" }), result({ cues: ["무릎 바깥으로", "갈비뼈 닫기"] }));
    expect(r.memo).toBe("코칭: 무릎 바깥으로 / 코칭: 갈비뼈 닫기");
  });
});

describe("이름을 알 수 없는 영상", () => {
  test("이름 칸이 비어 있으면 '이름 미확인 운동'으로 두고 중량·횟수는 채운다", () => {
    const r = mergeVideoAnalysis(row({ name: "" }), result({ exercise: "" }));
    expect(r.name).toBe(UNKNOWN_EXERCISE);
    expect(r.weight).toBe("40");
  });
});
