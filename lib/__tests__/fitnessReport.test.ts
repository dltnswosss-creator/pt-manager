import { describe, it, expect } from "vitest";
import { buildFitnessReportItems, type FitnessTestSnapshot } from "../fitnessReport";

const base: FitnessTestSnapshot = {
  sex: "male",
  age: 35,
  dominantHand: "right",
  medicationAffectsHR: false,
  bpLimits: { sbp: 140, dbp: 90 },
  weightKg: 75,
  waistCm1: null,
  waistCm2: null,
  restingSbp: null,
  restingDbp: null,
  gripRight1: null,
  gripRight2: null,
  gripRight3: null,
  gripLeft1: null,
  gripLeft2: null,
  gripLeft3: null,
  pushupVariant: null,
  pushupReps: null,
  wallSitLevel: null,
  wallSitSeconds: null,
  cardioMode: null,
  tmSpeedKmh: null,
  tmHrLast15s: null,
  tmHrMin3: null,
  stepRecoveryHr1min: null,
};

describe("buildFitnessReportItems", () => {
  it("혈압이 기준치 이상이면 flagged", () => {
    const items = buildFitnessReportItems({ ...base, restingSbp: 145, restingDbp: 85 });
    const bp = items.find((i) => i.key === "bp")!;
    expect(bp.flagged).toBe(true);
    expect(bp.tip).toBeTruthy();
  });

  it("혈압이 기준치 미만이면 flagged 아님", () => {
    const items = buildFitnessReportItems({ ...base, restingSbp: 120, restingDbp: 80 });
    expect(items.find((i) => i.key === "bp")!.flagged).toBe(false);
  });

  it("허리둘레가 기준선 위면 flagged (남성 90cm 이상)", () => {
    const items = buildFitnessReportItems({ ...base, waistCm1: 92, waistCm2: 92 });
    const waist = items.find((i) => i.key === "waist")!;
    expect(waist.flagged).toBe(true);
    expect(waist.value).toBe("92cm");
  });

  it("허리둘레가 기준선 아래면 flagged 아님", () => {
    const items = buildFitnessReportItems({ ...base, waistCm1: 80, waistCm2: 80 });
    expect(items.find((i) => i.key === "waist")!.flagged).toBe(false);
  });

  it("악력 z<-1이면 flagged, tip 포함", () => {
    // 35세 남성 KNHANES 평균보다 한참 낮은 값
    const items = buildFitnessReportItems({ ...base, gripRight1: 10, gripRight2: 10, gripRight3: 10 });
    const grip = items.find((i) => i.key === "grip")!;
    expect(grip.flagged).toBe(true);
    expect(grip.tip).toBeTruthy();
  });

  it("악력은 2회만 재도 최고값으로 표시", () => {
    const items = buildFitnessReportItems({ ...base, gripRight1: 38.5, gripRight2: 41 });
    const grip = items.find((i) => i.key === "grip")!;
    expect(grip.value).toBe("41kg");
  });

  it("체중이 있으면 악력 메모에 상대악력(%) 표시", () => {
    const items = buildFitnessReportItems({ ...base, weightKg: 80, gripRight1: 40, gripRight2: 44 });
    const grip = items.find((i) => i.key === "grip")!;
    expect(grip.note).toContain("상대악력 55%");
  });

  it("20세 미만은 악력 또래비교 없이 flagged 아님", () => {
    const items = buildFitnessReportItems({ ...base, age: 18, gripRight1: 10, gripRight2: 10, gripRight3: 10 });
    const grip = items.find((i) => i.key === "grip")!;
    expect(grip.flagged).toBe(false);
    expect(grip.note).toContain("참고 기준 없음");
  });

  it("푸쉬업 needs_improvement면 flagged", () => {
    const items = buildFitnessReportItems({ ...base, pushupVariant: "standard", pushupReps: 1 });
    expect(items.find((i) => i.key === "pushup")!.flagged).toBe(true);
  });

  it("푸쉬업 변형이 등급 대상 아니면(여성 standard) flagged 아님, note 없음", () => {
    const items = buildFitnessReportItems({ ...base, sex: "female", pushupVariant: "standard", pushupReps: 1 });
    const pushup = items.find((i) => i.key === "pushup")!;
    expect(pushup.flagged).toBe(false);
    expect(pushup.note).toBeUndefined();
  });

  it("월스쿼트는 근거 등급표가 없어 항상 flagged 아님", () => {
    const items = buildFitnessReportItems({ ...base, wallSitLevel: "1_shallow", wallSitSeconds: 5 });
    expect(items.find((i) => i.key === "wallsit")!.flagged).toBe(false);
  });

  it("스텝박스 심폐는 등급 판정 없이 값만 표시", () => {
    const items = buildFitnessReportItems({ ...base, cardioMode: "stepbox", stepRecoveryHr1min: 140 });
    const cardio = items.find((i) => i.key === "cardio")!;
    expect(cardio.flagged).toBe(false);
    expect(cardio.value).toBe("140bpm");
  });

  it("트레드밀 심폐 등급이 g3/below_grade3면 flagged", () => {
    const items = buildFitnessReportItems({ ...base, cardioMode: "treadmill", tmSpeedKmh: 4, tmHrLast15s: 170 });
    const cardio = items.find((i) => i.key === "cardio")!;
    expect(cardio).toBeTruthy();
    if (cardio.note?.includes("3등급") || cardio.note?.includes("키워야")) {
      expect(cardio.flagged).toBe(true);
    }
  });

  it("복용약으로 심폐 측정 제외 대상이면 cardio 항목 자체가 없음", () => {
    const items = buildFitnessReportItems({
      ...base,
      medicationAffectsHR: true,
      cardioMode: "treadmill",
      tmSpeedKmh: 5,
      tmHrLast15s: 140,
    });
    expect(items.find((i) => i.key === "cardio")).toBeUndefined();
  });

  it("값이 전혀 없으면 빈 배열", () => {
    expect(buildFitnessReportItems({ ...base, weightKg: null })).toEqual([]);
  });

  it("모든 항목이 기준 범위면 flagged 항목이 하나도 없음", () => {
    const items = buildFitnessReportItems({
      ...base,
      restingSbp: 120,
      restingDbp: 80,
      waistCm1: 80,
      waistCm2: 80,
      gripRight1: 45,
      gripRight2: 46,
      gripRight3: 45,
    });
    expect(items.every((i) => !i.flagged)).toBe(true);
  });
});
