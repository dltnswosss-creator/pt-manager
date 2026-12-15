import raw from "./norms/ieumPtNorms.json";

export type Sex = "male" | "female";
export type Grade = "g1" | "g2" | "g3" | "below_grade3";

type AgeRow = { age: number[] };

// JSON에서 읽은 age는 number[]로 추론되므로 튜플 대신 느슨한 배열 타입을 쓰고 인덱스로 접근한다
function findByAge<T extends AgeRow>(rows: T[], age: number): T | null {
  return rows.find((r) => age >= r.age[0] && age <= r.age[1]) ?? null;
}

export const norms = raw;

export function gripKnhanesNorm(sex: Sex, age: number) {
  return findByAge(raw.grip_knhanes_dominant_kg[sex], age);
}

export function relativeGripGradeThresholds(sex: Sex, age: number) {
  return findByAge(raw.nfa100_adult_grades.relative_grip_pct[sex], age);
}

export function vo2maxGradeThresholds(sex: Sex, age: number) {
  return findByAge(raw.nfa100_adult_grades.vo2max_ml_kg_min[sex], age);
}

export function pushupNorm(sex: Sex, age: number) {
  return findByAge(raw.pushup_acsm_csep[sex], age);
}

export const PUSHUP_BAND_LABELS_KO = raw.pushup_acsm_csep.labels_ko;
export const PUSHUP_BAND_ORDER = raw.pushup_acsm_csep.bands_order;

export const waistCutoff = raw.waist_cutoff_cm;

export function gradeFromThresholds(value: number, t: { g1: number; g2: number; g3: number }): Grade {
  if (value >= t.g1) return "g1";
  if (value >= t.g2) return "g2";
  if (value >= t.g3) return "g3";
  return "below_grade3";
}

// 등급 경계와 가장 가까운 거리. ±1.0 이내면 호출부에서 borderline으로 표시
export function nearestGradeBoundaryDistance(value: number, t: { g1: number; g2: number; g3: number }): number {
  return Math.min(Math.abs(value - t.g1), Math.abs(value - t.g2), Math.abs(value - t.g3));
}
