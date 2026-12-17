// 체력측정 결과(등급)에 맞춰 운동 리포트에 보여줄 구체적인 운동 이름을 난이도별로 고른다.
// 운동명은 생활스포츠지도사 2급 실기 기초기술에서 흔히 쓰이는 명칭을 따른다.
// 악력은 쥐는 힘 자체가 아니라 전신 근력의 대리 지표로 보고, 당기기(로우) 계열 운동을 매칭한다 —
// ACSM 2026/WHO 2020 어느 쪽도 "악력만 따로 훈련"하는 방법은 다루지 않는다.
import type { Grade } from "./norms";
import type { PushupBand } from "./fitnessCalc";

export type ExerciseTier = "beginner" | "intermediate" | "advanced";

export const PULL_EXERCISES_BY_TIER: Record<ExerciseTier, string[]> = {
  beginner: ["시티드 로우(머신)", "랫 풀다운(머신)"],
  intermediate: ["케이블 로우", "밴드(튜빙) 로우"],
  advanced: ["벤트오버 바벨로우", "벤트오버 원암 덤벨로우", "턱걸이(풀업)"],
};

export const PRESS_EXERCISES_BY_TIER: Record<ExerciseTier, string[]> = {
  beginner: ["니푸쉬업(무릎 대고)", "체스트프레스(머신)"],
  intermediate: ["인클라인 푸쉬업", "덤벨 체스트프레스"],
  advanced: ["바벨 벤치프레스", "딥스"],
};

// grip 등급(g1이 가장 좋음)을 난이도 3단계로 압축
export function gripTier(grade: Grade | null): ExerciseTier {
  if (grade === "g1") return "advanced";
  if (grade === "g2") return "intermediate";
  return "beginner"; // g3 · below_grade3 · null(등급 판정 불가)
}

// 푸쉬업 등급(5단계)을 난이도 3단계로 압축
export function pushupTier(band: PushupBand | null): ExerciseTier {
  if (band === "excellent" || band === "very_good") return "advanced";
  if (band === "good") return "intermediate";
  return "beginner"; // fair · needs_improvement · null
}

function joinExamples(names: string[]): string {
  return names.join(", ");
}

export function pullExerciseHint(tier: ExerciseTier): string {
  return joinExamples(PULL_EXERCISES_BY_TIER[tier]);
}

export function pressExerciseHint(tier: ExerciseTier): string {
  return joinExamples(PRESS_EXERCISES_BY_TIER[tier]);
}
