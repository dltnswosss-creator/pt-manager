// 체력측정 결과를 회원이 보는 "간단 요약 + 보완 항목" 리포트로 바꾸는 순수 함수.
// 등급 판정은 lib/norms.ts에 근거 자료가 있는 항목(허리둘레·악력·푸쉬업·심폐 트레드밀)만 하고,
// 근거 표가 없는 항목(체성분·월스쿼트·스텝박스 심폐)은 값만 보여주고 절대 "보완 필요"로 판정하지 않는다.
import type { Sex, Grade } from "./norms";
import { PUSHUP_BAND_LABELS_KO } from "./norms";
import { GRIP_Z_LABEL_KO, GRADE_LABEL_KO, WALL_SIT_LEVEL_LABELS, type WallSitLevel } from "./types";
import {
  waistAvg,
  waistDiffFromCutoff,
  gripDominantAvg,
  gripDominantMax,
  gripZ,
  gripZLabel,
  relativeGripPct,
  relativeGripGrade,
  pushupGradeEligible,
  pushupGrade,
  ebbelingEligible,
  ebbelingVO2max,
  vo2maxGrade,
} from "./fitnessCalc";

export type FitnessReportItem = {
  key: string;
  label: string;
  value: string;
  note?: string;
  flagged: boolean;
  tip?: string;
};

export type FitnessTestSnapshot = {
  sex: Sex;
  age: number | null;
  dominantHand: "left" | "right";
  medicationAffectsHR: boolean;
  bpLimits: { sbp: number; dbp: number };
  weightKg: number | null;
  waistCm1: number | null;
  waistCm2: number | null;
  restingSbp: number | null;
  restingDbp: number | null;
  gripRight1: number | null;
  gripRight2: number | null;
  gripRight3: number | null;
  gripLeft1: number | null;
  gripLeft2: number | null;
  gripLeft3: number | null;
  pushupVariant: string | null;
  pushupReps: number | null;
  wallSitLevel: string | null;
  wallSitSeconds: number | null;
  cardioMode: string | null;
  tmSpeedKmh: number | null;
  tmHrLast15s: number | null;
  tmHrMin3: number | null;
  stepRecoveryHr1min: number | null;
};

export function buildFitnessReportItems(t: FitnessTestSnapshot): FitnessReportItem[] {
  const items: FitnessReportItem[] = [];

  // 체중 (참고용, 등급 없음)
  if (t.weightKg != null) {
    items.push({ key: "weight", label: "체중", value: `${t.weightKg}kg`, flagged: false });
  }

  // 안정 시 혈압 (기준치는 트레이너가 /settings에서 정한 값 — 안전 확인용이지 등급이 아님)
  if (t.restingSbp != null && t.restingDbp != null) {
    const unsafe = t.restingSbp >= t.bpLimits.sbp || t.restingDbp >= t.bpLimits.dbp;
    items.push({
      key: "bp",
      label: "안정 시 혈압",
      value: `${t.restingSbp}/${t.restingDbp} mmHg`,
      flagged: unsafe,
      tip: unsafe ? "오늘 혈압이 평소 기준보다 높게 나왔어요. 운동 강도를 조절하고, 평소에도 자주 높다면 병원 진료를 먼저 받아보세요." : undefined,
    });
  }

  // 허리둘레
  if (t.waistCm1 != null && t.waistCm2 != null) {
    const avg = waistAvg(t.waistCm1, t.waistCm2);
    const diff = waistDiffFromCutoff(avg, t.sex);
    const flagged = diff > 0;
    items.push({
      key: "waist",
      label: "허리둘레",
      value: `${avg}cm`,
      note: `기준선보다 ${Math.abs(diff)}cm ${diff >= 0 ? "위" : "아래"}`,
      flagged,
      tip: flagged ? "허리둘레가 기준선보다 조금 높아요. 코어·유산소 운동 비중을 조금 더 늘려봐요." : undefined,
    });
  }

  // 악력
  const dominantReps =
    t.dominantHand === "right" ? [t.gripRight1, t.gripRight2, t.gripRight3] : [t.gripLeft1, t.gripLeft2, t.gripLeft3];
  if (dominantReps.every((v): v is number => v != null)) {
    const avg = gripDominantAvg(dominantReps as [number, number, number]);
    const max = gripDominantMax(dominantReps as number[]);
    const z = t.age != null ? gripZ(avg, t.sex, t.age) : null;
    const zLabel = gripZLabel(z);
    const relPct = t.weightKg != null ? relativeGripPct(max, t.weightKg) : null;
    const grade: Grade | null = relPct != null && t.age != null ? relativeGripGrade(relPct, t.sex, t.age) : null;
    const flagged = zLabel === "needs_improvement" || grade === "g3" || grade === "below_grade3";
    items.push({
      key: "grip",
      label: "악력",
      value: `${avg}kg`,
      note: [GRIP_Z_LABEL_KO[zLabel], grade ? `참고 등급 · ${GRADE_LABEL_KO[grade]}` : null].filter(Boolean).join(" · "),
      flagged,
      tip: flagged ? "악력이 또래보다 낮은 편이에요. 데드리프트·로우처럼 쥐는 힘을 쓰는 운동을 꾸준히 늘려봐요." : undefined,
    });
  }

  // 푸쉬업
  if (t.pushupReps != null && t.pushupVariant) {
    const eligible = pushupGradeEligible(t.sex, t.pushupVariant);
    const grade = eligible && t.age != null ? pushupGrade(t.sex, t.age, t.pushupReps) : null;
    const flagged = grade === "needs_improvement";
    items.push({
      key: "pushup",
      label: "푸쉬업",
      value: `${t.pushupReps}회`,
      note: grade ? `참고 등급 · ${PUSHUP_BAND_LABELS_KO[grade]}` : undefined,
      flagged,
      tip: flagged ? "상체를 미는 힘을 키워볼 시기예요. 푸쉬업이나 벤치프레스를 운동에 자주 포함해봐요." : undefined,
    });
  }

  // 월스쿼트 (근거 등급표 없음 — 값만 참고용으로 표시, 보완 판정 안 함)
  if (t.wallSitLevel && t.wallSitSeconds != null) {
    items.push({
      key: "wallsit",
      label: "월스쿼트",
      value: `${t.wallSitSeconds}초`,
      note: WALL_SIT_LEVEL_LABELS[t.wallSitLevel as WallSitLevel],
      flagged: false,
    });
  }

  // 심폐: 트레드밀만 등급 근거가 있음(국민체력100). 스텝박스는 회복 심박 추세만 보여주고 판정하지 않는다
  if (t.cardioMode === "treadmill" && t.tmSpeedKmh != null && t.tmHrLast15s != null) {
    const eligible = t.age != null && ebbelingEligible(t.age, t.tmSpeedKmh, t.medicationAffectsHR);
    if (eligible) {
      const vo2max = ebbelingVO2max(t.tmSpeedKmh, t.tmHrLast15s, t.age!, t.sex);
      const grade = t.age != null ? vo2maxGrade(vo2max, t.sex, t.age) : null;
      const flagged = grade?.grade === "g3" || grade?.grade === "below_grade3";
      items.push({
        key: "cardio",
        label: "심폐지구력",
        value: `추정 ${vo2max.toFixed(1)} ml/kg/min`,
        note: grade ? `참고 등급 · ${GRADE_LABEL_KO[grade.grade]} (국민체력100 공식 측정 아님)` : undefined,
        flagged: !!flagged,
        tip: flagged ? "심폐지구력을 조금 더 끌어올리면 좋겠어요. 주 2~3회, 숨이 약간 찬 강도의 유산소 운동을 꾸준히 넣어봐요." : undefined,
      });
    }
  } else if (t.cardioMode === "stepbox" && t.stepRecoveryHr1min != null) {
    items.push({
      key: "cardio",
      label: "심폐지구력 (스텝박스 회복 심박)",
      value: `${t.stepRecoveryHr1min}bpm`,
      flagged: false,
    });
  }

  return items;
}
