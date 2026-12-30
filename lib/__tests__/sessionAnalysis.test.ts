import { describe, test, expect } from "vitest";
import { aggregateExercises, type AggregateContext } from "../sessionAnalysis";
import { checkExerciseSets, resolveExerciseName } from "../exerciseValidation";
import { replaceSection } from "../noteSections";

const ctx = (over: Partial<AggregateContext> = {}): AggregateContext => ({
  knownNames: ["스쿼트", "레그프레스", "인클라인 덤벨 프레스", "인클라인 바벨 프레스", "힙쓰러스트"],
  aliases: new Map(),
  lastRecords: new Map(),
  ...over,
});

describe("운동 이름 정규화", () => {
  test("공백 차이는 알려진 표기로 자동 교체", () => {
    expect(resolveExerciseName("레그 프레스", ctx().knownNames, new Map())).toEqual({ name: "레그프레스", known: true, suggestion: null });
  });

  test("학습된 별칭은 고친 이름으로 자동 교체", () => {
    const aliases = new Map([["힙스러스트", "힙쓰러스트"]]);
    expect(resolveExerciseName("힙 스러스트", ctx().knownNames, aliases).name).toBe("힙쓰러스트");
  });

  test("비슷하지만 모르는 이름은 바꾸지 않고 후보만 준다", () => {
    const r = resolveExerciseName("레그프레스 머신", ctx().knownNames, new Map());
    expect(r).toEqual({ name: "레그프레스 머신", known: false, suggestion: "레그프레스" });
  });

  test("아예 다른 운동은 후보 없음", () => {
    expect(resolveExerciseName("배틀로프", ctx().knownNames, new Map()).suggestion).toBeNull();
  });
});

describe("세트 숫자 검증", () => {
  test("근거 문장에서 킬로였던 숫자가 횟수로 들어가면 뒤바뀜 의심", () => {
    const r = checkExerciseSets([{ exercise: "스쿼트", sets: 1, reps: "40", weight: null, unit: "kg", evidence: "스쿼트 40킬로 할게요" }], null, true);
    expect(r.swapSuggested).toBe(true);
    expect(r.warnings.some((w) => w.includes("40킬로"))).toBe(true);
  });

  test("근거 문장에서 개였던 숫자가 중량으로 들어가면 뒤바뀜 의심", () => {
    const r = checkExerciseSets([{ exercise: "스쿼트", sets: 1, reps: null, weight: 12, unit: "kg", evidence: "12개 갈게요" }], null, true);
    expect(r.swapSuggested).toBe(true);
  });

  test("정상 기록은 경고 없음", () => {
    const r = checkExerciseSets([{ exercise: "스쿼트", sets: 3, reps: "12", weight: 40, unit: "kg", evidence: "40킬로 12개" }], { weight: 37.5, unit: "kg", date: "2026-12-20" }, true);
    expect(r).toEqual({ warnings: [], swapSuggested: false });
  });

  test("횟수가 30을 넘으면 경고 (시간 운동 제외)", () => {
    expect(checkExerciseSets([{ exercise: "x", sets: 1, reps: "60", weight: null, unit: "kg" }], null, true).warnings.length).toBe(1);
    expect(checkExerciseSets([{ exercise: "x", sets: 1, reps: "60초", weight: null, unit: "kg" }], null, false).warnings).toEqual([]);
  });

  test("중량과 횟수가 같으면 경고", () => {
    expect(checkExerciseSets([{ exercise: "x", sets: 1, reps: "20", weight: 20, unit: "kg" }], null, true).warnings.length).toBe(1);
  });

  test("지난 기록과 차이가 크면 경고", () => {
    const r = checkExerciseSets([{ exercise: "x", sets: 1, reps: "10", weight: 100, unit: "kg" }], { weight: 40, unit: "kg", date: "2026-12-20" }, true);
    expect(r.warnings[0]).toContain("12/20 40kg");
  });

  test("본운동인데 횟수가 하나도 없으면 경고", () => {
    expect(checkExerciseSets([{ exercise: "x", sets: 1, reps: null, weight: 40, unit: "kg" }], null, true).warnings).toEqual(["횟수를 녹음에서 찾지 못했어요"]);
  });
});

describe("합산 + 검증", () => {
  test("이름 표기가 달라도 같은 운동으로 묶고 코칭 큐를 메모에 넣는다", () => {
    const result = aggregateExercises(
      [{ name: "레그 프레스", bodyParts: ["legs"], isMain: true, memo: null, cues: ["무릎 바깥으로", "무릎 바깥으로"] }],
      [
        { exercise: "레그프레스", sets: 1, reps: "12", weight: 100, unit: "kg", evidence: "100킬로 12개" },
        { exercise: "레그 프레스", sets: 2, reps: "12", weight: 100, unit: "kg", evidence: "두 세트 더" },
      ],
      ctx()
    );
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ name: "레그프레스", sets: 3, reps: "12", weight: 100, memo: "코칭: 무릎 바깥으로", warnings: [] });
  });

  test("세트마다 중량이 다르면 세트별 중량을 남기고 메모에는 적지 않는다", () => {
    const set = (sets: number, weight: number, unit: "kg" | "lbs" = "kg") => ({ exercise: "레그프레스", sets, reps: "12", weight, unit });
    const meta = () => [{ name: "레그프레스", bodyParts: [], isMain: true, memo: null }];
    expect(aggregateExercises(meta(), [set(1, 20), set(2, 25)], ctx())[0]).toMatchObject({ sets: 3, weight: 25, setWeights: "20/25/25", memo: null });
    expect(aggregateExercises(meta(), [set(3, 25)], ctx())[0]).toMatchObject({ weight: 25, setWeights: null, memo: null });
    // 단위가 섞이면 칸에 담을 수 없으니 메모에 남긴다
    expect(aggregateExercises(meta(), [set(1, 20), set(1, 45, "lbs")], ctx())[0]).toMatchObject({ setWeights: null, memo: "20kg×12 → 45lbs×12" });
  });

  test("모르는 이름은 확인 필요로 표시", () => {
    const result = aggregateExercises(
      [{ name: "인클라인 덤벨프레스 머신", bodyParts: [], isMain: true, memo: null }],
      [{ exercise: "인클라인 덤벨프레스 머신", sets: 1, reps: "10", weight: 20, unit: "kg" }],
      ctx()
    );
    expect(result[0].nameSuggestion).toBe("인클라인 덤벨 프레스");
    expect(result[0].warnings?.[0]).toContain("처음 보는 운동 이름");
  });
});

describe("메모 섹션 교체", () => {
  const MEMO = ["📝 오늘 수업 피드백", "💬 오늘 나눈 이야기"];
  test("피드백 섹션만 바꾸고 대화 섹션은 남긴다", () => {
    const before = "📝 오늘 수업 피드백\n옛날 피드백\n\n💬 오늘 나눈 이야기\n- 단백질 질문";
    expect(replaceSection(before, MEMO, ["📝 오늘 수업 피드백"], "📝 오늘 수업 피드백", "새 피드백"))
      .toBe("📝 오늘 수업 피드백\n새 피드백\n\n💬 오늘 나눈 이야기\n- 단백질 질문");
  });

  test("제목 없이 직접 쓴 내용도 지우지 않는다", () => {
    expect(replaceSection("직접 쓴 메모", MEMO, ["📝 오늘 수업 피드백"], "📝 오늘 수업 피드백", "새 피드백"))
      .toBe("📝 오늘 수업 피드백\n새 피드백\n\n직접 쓴 메모");
  });
});

describe("빈 이름", () => {
  test("이름이 비어 있으면 후보를 주지 않는다", () => {
    expect(resolveExerciseName("", ["스쿼트"], new Map())).toEqual({ name: "", known: false, suggestion: null });
  });
});
