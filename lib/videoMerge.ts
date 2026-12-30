import type { VideoAnalysisResult } from "./videoAnalysis";
import { topWeight } from "./setReps";

// 영상 분석 결과를 운동 카드(수업 기록 화면의 한 줄)에 합친다.
// - 비어 있는 칸만 영상 값으로 채운다 (트레이너나 녹음 분석이 이미 채운 값은 덮어쓰지 않음)
// - 이미 있는 값과 영상 값이 어긋나면 "확인해 주세요"로 알린다
// - 세트 수는 건드리지 않는다 (트레이너가 직접 기록)

export type MergeableRow = {
  name: string;
  reps: string;
  weight: string;
  unit: string;
  memo: string;
  warnings: string[];
  evidence: string[];
  swapSuggested: boolean;
  nameSuggestion: string | null;
  aiName: string | null;
  fromVideo: boolean;
};

export const UNKNOWN_EXERCISE = "이름 미확인 운동";

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10));

export function mergeVideoAnalysis<T extends MergeableRow>(row: T, result: VideoAnalysisResult): T {
  const next: T = { ...row, warnings: [...row.warnings], evidence: [...row.evidence] };
  let filled = false;

  if ((!next.name.trim() || next.name === UNKNOWN_EXERCISE) && result.exercise) {
    next.name = result.exercise;
    next.aiName = result.exercise;
    next.nameSuggestion = result.nameSuggestion;
    filled = true;
  } else if (!next.name.trim()) {
    next.name = UNKNOWN_EXERCISE;
  }

  if (result.weight != null) {
    const current = topWeight(next.weight);
    if (!next.weight.trim()) {
      next.weight = fmt(result.weight);
      next.unit = result.unit;
      filled = true;
    } else if (current != null && result.weight > current && next.unit === result.unit) {
      // 카드의 중량은 그날 가장 무거운 세트라서, 영상이 더 무거울 때만 어긋난 것으로 본다
      next.warnings.push(`영상에서는 ${fmt(result.weight)}${result.unit}로 보여요 (기록 ${next.weight}${next.unit})`);
    }
  }

  if (result.reps) {
    if (!next.reps.trim()) {
      next.reps = result.reps;
      filled = true;
    } else if (!next.reps.split("/").map((r) => r.trim()).includes(result.reps)) {
      next.warnings.push(`영상에서는 ${result.reps}${/^\d+$/.test(result.reps) ? "회" : ""}로 보여요 (기록 ${next.reps})`);
    }
  }

  const cues = result.cues.filter((c) => !next.memo.includes(c));
  if (cues.length) next.memo = [next.memo.trim(), `코칭: ${cues.join(", ")}`].filter(Boolean).join(" / ");

  // 영상 값을 실제로 쓴 경우에만 영상 쪽 경고(화면으로 읽은 값 등)를 보여준다
  if (filled) {
    next.warnings.push(...result.warnings);
    next.swapSuggested = next.swapSuggested || result.swapSuggested;
    next.fromVideo = true;
  }
  next.evidence.push(...result.evidence.map((e) => `영상 ${e}`));
  next.warnings = [...new Set(next.warnings)];
  next.evidence = [...new Set(next.evidence)].slice(0, 6);
  return next;
}
