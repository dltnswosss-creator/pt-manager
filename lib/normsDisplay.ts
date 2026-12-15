// 기준표 화면(app/norms)에서만 쓰는 표시용 가공 — 계산 로직(lib/fitnessCalc.ts)에는 쓰지 않는다
import { norms } from "./norms";

export function formatAgeRange([min, max]: number[]): string {
  if (min === max) return `${min}세`;
  if (max >= 100) return `${min}세 이상`;
  return `${min}~${max}세`;
}

export const GRIP_KNHANES = norms.grip_knhanes_dominant_kg;
export const RELATIVE_GRIP_GRADES = norms.nfa100_adult_grades.relative_grip_pct;
export const VO2MAX_GRADES = norms.nfa100_adult_grades.vo2max_ml_kg_min;
export const PUSHUP_NORMS = norms.pushup_acsm_csep;
export const WAIST_CUTOFF = norms.waist_cutoff_cm;
