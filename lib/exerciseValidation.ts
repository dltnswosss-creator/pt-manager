// AI가 녹음에서 뽑은 운동 기록을 코드로 한 번 더 검사한다.
// AI가 틀려도 조용히 저장되지 않게, 의심스러운 값은 고치지 않고 "확인 필요"로 표시만 한다.
// (운동 이름의 공백·대소문자 차이와 트레이너가 고쳐서 학습된 별칭만 자동으로 바로잡는다)

export type SetEvidenceEntry = {
  exercise: string;
  sets: number;
  reps: string | null;
  weight: number | null;
  unit: "kg" | "lbs";
  evidence?: string | null;
};

export type LastRecord = { weight: number | null; unit: string; date: string };

// 비교용 이름 키: 공백·기호·대소문자를 무시한다 ("레그 프레스" = "레그프레스")
export const nameKey = (s: string) => s.replace(/[\s\-_·.,()[\]/]/g, "").toLowerCase();

// 편집 거리 기반 유사도 (0~1)
function similarity(a: string, b: string): number {
  if (!a || !b) return 0;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return 1 - dp[a.length][b.length] / Math.max(a.length, b.length);
}

/**
 * 운동 이름 정규화.
 * - 학습된 별칭(트레이너가 예전에 고친 이름) → 고친 이름으로 자동 교체
 * - 알려진 이름과 공백·대소문자만 다르면 → 알려진 표기로 자동 교체
 * - 그래도 모르는 이름이면 그대로 두고, 비슷한 이름이 있으면 "혹시 이 운동인가요?" 후보만 준다
 *   (예: "인클라인 덤벨 프레스" ↔ "인클라인 바벨 프레스"처럼 비슷해도 다른 운동이 많아 자동 교체는 위험)
 */
export function resolveExerciseName(
  name: string,
  knownNames: string[],
  aliases: Map<string, string>
): { name: string; known: boolean; suggestion: string | null } {
  const trimmed = name.trim();
  const key = nameKey(trimmed);
  if (!key) return { name: "", known: false, suggestion: null };
  const aliased = aliases.get(key);
  if (aliased) return { name: aliased, known: true, suggestion: null };

  const exact = knownNames.find((k) => nameKey(k) === key);
  if (exact) return { name: exact, known: true, suggestion: null };

  let best: { name: string; score: number } | null = null;
  for (const k of knownNames) {
    const kk = nameKey(k);
    // 한쪽이 다른 쪽을 포함하면("레그프레스머신" ⊃ "레그프레스") 유사도를 높게 본다
    const score = kk.includes(key) || key.includes(kk) ? Math.max(0.7, similarity(key, kk)) : similarity(key, kk);
    if (!best || score > best.score) best = { name: k, score };
  }
  return { name: trimmed, known: false, suggestion: best && best.score >= 0.6 ? best.name : null };
}

const KG_NUMBER = /(\d+(?:\.\d+)?)\s*(?:킬로그램|킬로|키로|kg|파운드|lbs?)/gi;
const REP_NUMBER = /(\d+)\s*(?:개|회|번|reps?|렙)/gi;
const numbersIn = (text: string, re: RegExp) => [...text.matchAll(re)].map((m) => Number(m[1]));
const isTimeReps = (r: string) => /초|분|sec|min/i.test(r);

/**
 * 한 운동의 세트 기록을 검사해 확인이 필요한 점을 돌려준다.
 * 값을 직접 고치지는 않는다: 트레이너가 화면에서 보고 판단한다.
 */
export function checkExerciseSets(
  entries: SetEvidenceEntry[],
  last: LastRecord | null,
  isMain: boolean
): { warnings: string[]; swapSuggested: boolean } {
  const warnings = new Set<string>();
  let swapSuggested = false;

  for (const e of entries) {
    const reps = e.reps?.trim() ?? "";
    const repsNum = /^\d+$/.test(reps) ? Number(reps) : null;
    const w = e.weight;
    const evidence = e.evidence ?? "";
    const kgNums = numbersIn(evidence, KG_NUMBER);
    const repNums = numbersIn(evidence, REP_NUMBER);

    // 근거 문장에서 "N킬로"였던 숫자가 횟수로 들어간 경우
    if (repsNum != null && kgNums.includes(repsNum) && !repNums.includes(repsNum)) {
      warnings.add(`${repsNum}회는 녹음에서 "${repsNum}킬로"로 들려요. 중량이 횟수 칸에 들어갔을 수 있어요`);
      swapSuggested = true;
    }
    // 근거 문장에서 "N개"였던 숫자가 중량으로 들어간 경우
    if (w != null && repNums.includes(w) && !kgNums.includes(w)) {
      warnings.add(`${fmt(w)}${e.unit}는 녹음에서 "${fmt(w)}개"로 들려요. 횟수가 중량 칸에 들어갔을 수 있어요`);
      swapSuggested = true;
    }
    if (repsNum != null && w != null && repsNum === w && repsNum > 0) {
      warnings.add(`중량과 횟수가 둘 다 ${repsNum}이에요. 하나가 잘못 들어갔을 수 있어요`);
    }
    if (repsNum != null && repsNum > 30 && !isTimeReps(reps)) {
      warnings.add(`${repsNum}회는 한 세트로는 많아요. 중량이 횟수로 들어갔는지 확인해 주세요`);
      if (w == null) swapSuggested = true;
    }
    if (w != null && w > 300) {
      warnings.add(`${fmt(w)}${e.unit}는 너무 무거워요. 숫자를 확인해 주세요`);
    }
  }

  // 지난번 같은 운동 기록과 비교 (같은 단위일 때만)
  const top = Math.max(...entries.map((e) => e.weight ?? -1));
  const unit = entries.find((e) => e.weight != null)?.unit;
  if (last?.weight && top > 0 && unit === last.unit) {
    const diff = top - last.weight;
    if ((top > last.weight * 1.6 && diff >= 10) || (top < last.weight * 0.5 && -diff >= 10)) {
      warnings.add(`지난 기록(${last.date.slice(5).replace("-", "/")} ${fmt(last.weight)}${last.unit})과 차이가 커요`);
    }
  }

  if (isMain && entries.length > 0 && entries.every((e) => !e.reps?.trim())) {
    warnings.add("횟수를 녹음에서 찾지 못했어요");
  }

  return { warnings: [...warnings], swapSuggested };
}

function fmt(n: number) {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
}
