// 이음PT 측정·평가 계산 로직 (순수 함수). 기준치 수치는 lib/norms.ts(=lib/norms/ieumPtNorms.json)에서만 가져오고
// 이 파일에는 임계값을 하드코딩하지 않는다. 근거: docs/ieum-pt-member-data-spec.md 3장.
import {
  type Sex,
  type Grade,
  gripKnhanesNorm,
  relativeGripGradeThresholds,
  vo2maxGradeThresholds,
  pushupNorm,
  waistCutoff,
  gradeFromThresholds,
  nearestGradeBoundaryDistance,
} from "./norms";
import { addDaysToDateStr } from "./utils";

function mean(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

// ---------- 3.1 나이 ----------
export function calcAgeAtDate(birthDate: string, refDate: string): number {
  const birth = new Date(birthDate);
  const ref = new Date(refDate);
  let age = ref.getFullYear() - birth.getFullYear();
  const m = ref.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && ref.getDate() < birth.getDate())) age--;
  return age;
}

// ---------- 3.2 허리둘레 ----------
export function waistAvg(cm1: number, cm2: number): number {
  return round1((cm1 + cm2) / 2);
}

// 양수 = 기준선보다 위(cm), 음수 = 아래. "복부비만 진단" 등 진단 표현은 UI에서 절대 쓰지 않는다
export function waistDiffFromCutoff(avgCm: number, sex: Sex): number {
  const cutoff = sex === "male" ? waistCutoff.male_at_or_above : waistCutoff.female_at_or_above;
  return round1(avgCm - cutoff);
}

// ---------- 3.3 악력 ----------
// 측정 횟수(1~3회)와 상관없이 입력된 기록 중 최고값을 대표 기록으로 사용.
// 또래 비교(KNHANES 기준은 3회 평균)에도 최고값을 넣으므로 판정이 1~2kg가량 후하게 나올 수 있음 — 트레이너 결정(2026-12-24).
export function gripBest(reps: (number | null | undefined)[]): number | null {
  const valid = reps.filter((v): v is number => v != null && Number.isFinite(v));
  return valid.length ? Math.max(...valid) : null;
}

// 20세 미만이면 또래 비교 기준 없음 → null
export function gripZ(dominantAvgKg: number, sex: Sex, age: number): number | null {
  if (age < 20) return null;
  const norm = gripKnhanesNorm(sex, age);
  if (!norm) return null;
  return (dominantAvgKg - norm.mean) / norm.sd;
}

export type GripZLabel = "above_peer_avg" | "near_avg" | "needs_improvement" | "no_reference";

export function gripZLabel(z: number | null): GripZLabel {
  if (z == null) return "no_reference";
  if (z >= 0) return "above_peer_avg";
  if (z >= -1) return "near_avg";
  return "needs_improvement";
}

// 19~64세만 등급 산출 (국민체력100 상대악력)
export function relativeGripPct(dominantMaxKg: number, weightKg: number): number {
  return round1((dominantMaxKg / weightKg) * 100);
}

export function relativeGripGrade(pct: number, sex: Sex, age: number): Grade | null {
  const t = relativeGripGradeThresholds(sex, age);
  if (!t) return null;
  return gradeFromThresholds(pct, t);
}

// ---------- 3.4 심폐 A: Ebbeling 트레드밀 ----------
export function ebbelingVO2max(speedKmh: number, hrLast15s: number, age: number, sex: Sex): number {
  const S = speedKmh / 1.609;
  const H = hrLast15s;
  const A = age;
  const G = sex === "male" ? 1 : 0;
  return 15.1 + 21.8 * S - 0.327 * H - 0.263 * S * A + 0.00504 * H * A + 5.98 * G;
}

export function ebbelingEligible(age: number, speedKmh: number, medicationAffectsHR: boolean): boolean {
  if (medicationAffectsHR) return false;
  if (age < 20 || age > 64) return false;
  if (speedKmh < 3.2 || speedKmh > 7.2) return false;
  return true;
}

export function isVo2maxReferenceOnlyAge(age: number): boolean {
  return age >= 60 && age <= 64;
}

// 안정 상태 확인: 4분째 마지막 15초 심박과 3분째 심박 차이가 5bpm 넘으면 "1분 연장 필요" 경고 (저장은 허용)
export function steadyStateWarning(hrLast15s: number, hrMin3: number): boolean {
  return Math.abs(hrLast15s - hrMin3) > 5;
}

export type Vo2maxGradeResult = { grade: Grade; borderline: boolean };

export function vo2maxGrade(vo2max: number, sex: Sex, age: number): Vo2maxGradeResult | null {
  const t = vo2maxGradeThresholds(sex, age);
  if (!t) return null;
  return {
    grade: gradeFromThresholds(vo2max, t),
    borderline: nearestGradeBoundaryDistance(vo2max, t) <= 1.0,
  };
}

// 같은 속도일 때 재측정 비교: 음수 = 같은 속도에서 심박 감소(개선)
export function sameSpeedHrChange(
  currentSpeedKmh: number,
  currentHr: number,
  prevSpeedKmh: number | null,
  prevHr: number | null
): number | null {
  if (prevSpeedKmh == null || prevHr == null) return null;
  if (currentSpeedKmh !== prevSpeedKmh) return null;
  return currentHr - prevHr;
}

// ---------- 3.5 심폐 B: 스텝박스 ----------
// VO2max로 환산하지 않는다. 높이·박자가 이전과 다르면 비교하지 않는다 (null 반환)
export function stepRecoveryHrChange(
  currentHeightCm: number,
  currentCadence: number,
  currentRecoveryHr: number,
  prev: { heightCm: number; cadence: number; recoveryHr: number } | null
): number | null {
  if (!prev) return null;
  if (prev.heightCm !== currentHeightCm || prev.cadence !== currentCadence) return null;
  return currentRecoveryHr - prev.recoveryHr;
}

// ---------- 3.6 푸쉬업 ----------
export function pushupGradeEligible(sex: Sex, variant: string): boolean {
  return (sex === "male" && variant === "standard") || (sex === "female" && variant === "knee");
}

export type PushupBand = "excellent" | "very_good" | "good" | "fair" | "needs_improvement";

export function pushupGrade(sex: Sex, age: number, reps: number): PushupBand | null {
  if (age < 20 || age > 69) return null;
  const norm = pushupNorm(sex, age);
  if (!norm) return null;
  if (reps >= norm.excellent) return "excellent";
  if (reps >= norm.very_good) return "very_good";
  if (reps >= norm.good) return "good";
  if (reps >= norm.fair) return "fair";
  return "needs_improvement";
}

// ---------- 3.8 아침 체중 7일 평균 ----------
// 최근 7일 창 안에 기록이 4일 미만이면 null (하루 값보다 추세를 우선 표시하기 위한 최소 표본)
export function weight7dAvg(records: { date: string; weightKg: number }[], asOfDate: string): number | null {
  const start = addDaysToDateStr(asOfDate, -6);
  const inWindow = records.filter((r) => r.date >= start && r.date <= asOfDate);
  if (inWindow.length < 4) return null;
  return round1(mean(inWindow.map((r) => r.weightKg)));
}

// ---------- 3.9 출석률 ----------
export function attendanceRate28d(attendedCount: number, plannedSessionsPerWeek: number): number {
  const denom = plannedSessionsPerWeek * 4;
  if (denom <= 0) return 0;
  return attendedCount / denom;
}
