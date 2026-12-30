import type { SessionAnalysis } from "@/lib/types";
import { cleanReps } from "./setReps";
import { checkExerciseSets, nameKey, resolveExerciseName, type LastRecord } from "./exerciseValidation";

// AI가 녹음 전사본에서 뽑은 "세트 기록"을 운동별 세트·횟수·중량으로 합산한다.
// 세트 수를 AI가 어림잡아 요약하면 자주 틀려서, AI는 세트를 하나씩(또는 "12개씩 4세트"처럼 묶음으로) 기록만 하고
// 합산은 코드가 정확히 한다. 합산하면서 운동 이름을 사전에 맞추고, 의심스러운 숫자는 "확인 필요"로 표시한다.

export type SetLogEntry = {
  exercise: string;
  sets: number;          // 이 기록이 몇 세트인지 (보통 1, "12개씩 4세트"면 4)
  reps: string | null;   // "12", "30초" 등
  weight: number | null;
  unit: "kg" | "lbs";
  evidence?: string | null; // 이 세트의 근거가 된 전사본 문장
};

export type ExerciseMeta = {
  name: string;
  bodyParts: string[];
  isMain: boolean;
  memo: string | null;
  cues?: string[];       // 트레이너가 이 운동에서 준 코칭 큐
};

export type AggregateContext = {
  knownNames: string[];
  aliases: Map<string, string>;           // nameKey(틀린 이름) → 트레이너가 고친 이름
  lastRecords: Map<string, LastRecord>;   // nameKey(운동 이름) → 이 회원의 지난 기록
};

const EMPTY_CONTEXT: AggregateContext = { knownNames: [], aliases: new Map(), lastRecords: new Map() };

const fmtWeight = (w: number) => (Number.isInteger(w) ? String(w) : String(Math.round(w * 10) / 10));

export function aggregateExercises(
  exercises: ExerciseMeta[],
  setLog: SetLogEntry[],
  ctx: AggregateContext = EMPTY_CONTEXT
): SessionAnalysis["exercises"] {
  // 1) 이름 정규화: 별칭·표기 차이를 먼저 바로잡아야 운동 목록과 세트 기록이 같은 운동으로 묶인다
  const resolved = new Map<string, ReturnType<typeof resolveExerciseName>>();
  const resolve = (name: string) => {
    const key = nameKey(name);
    if (!resolved.has(key)) resolved.set(key, resolveExerciseName(name, ctx.knownNames, ctx.aliases));
    return resolved.get(key)!;
  };
  const log = setLog.map((s) => ({ ...s, exercise: resolve(s.exercise).name, reps: cleanReps(s.reps) || null }));

  // 같은 운동이 목록에 두 번 나오면 하나로 합친다
  const metas: ExerciseMeta[] = [];
  for (const ex of exercises) {
    const name = resolve(ex.name).name;
    const dup = metas.find((m) => nameKey(m.name) === nameKey(name));
    if (dup) {
      dup.cues = [...(dup.cues ?? []), ...(ex.cues ?? [])];
      dup.memo = joinMemo(dup.memo, ex.memo);
    } else {
      metas.push({ ...ex, name });
    }
  }

  const used = new Set<number>();
  const build = (meta: ExerciseMeta, entries: SetLogEntry[]) => {
    const r = resolve(meta.name);
    const { warnings, swapSuggested } = checkExerciseSets(entries, ctx.lastRecords.get(nameKey(r.name)) ?? null, meta.isMain);
    if (!r.known && ctx.knownNames.length) {
      warnings.unshift(r.suggestion ? `처음 보는 운동 이름이에요. 혹시 "${r.suggestion}"인가요?` : "처음 보는 운동 이름이에요. 이름을 확인해 주세요");
    }
    const cues = [...new Set((meta.cues ?? []).map((c) => c.trim()).filter(Boolean))];
    const evidence = [...new Set(entries.map((e) => e.evidence?.trim()).filter((e): e is string => !!e))].slice(0, 4);
    return {
      ...summarize(meta.name, entries),
      bodyParts: meta.bodyParts,
      isMain: meta.isMain,
      memo: joinMemo(detailOf(entries), cues.length ? `코칭: ${cues.join(", ")}` : null, meta.memo),
      warnings,
      evidence,
      swapSuggested,
      nameSuggestion: r.known ? null : r.suggestion,
    };
  };

  const result = metas.map((ex) => {
    const entries = log.filter((s, i) => {
      if (nameKey(s.exercise) !== nameKey(ex.name)) return false;
      used.add(i);
      return true;
    });
    return build(ex, entries);
  });

  // 세트 기록에는 있는데 운동 목록에서 빠진 운동도 버리지 않는다
  const leftovers = new Map<string, SetLogEntry[]>();
  log.forEach((s, i) => {
    if (used.has(i)) return;
    const key = nameKey(s.exercise);
    leftovers.set(key, [...(leftovers.get(key) ?? []), s]);
  });
  for (const entries of leftovers.values()) {
    result.push(build({ name: entries[0].exercise, bodyParts: [], isMain: true, memo: null }, entries));
  }

  return result;
}

function summarize(name: string, entries: SetLogEntry[]) {
  if (entries.length === 0) {
    return { name, sets: null, reps: null, weight: null, setWeights: null, unit: "kg" as const };
  }
  const perSet = entries.flatMap((e) => Array.from({ length: Math.max(1, e.sets || 1) }, () => e));
  const repsList = perSet.map((e) => e.reps?.trim() || null);
  const weights = perSet.map((e) => e.weight).filter((w): w is number => w != null);
  const knownReps = repsList.filter((r): r is string => !!r);

  return {
    name,
    sets: perSet.length,
    // 세트마다 같으면 "12", 다르면 "12/10/8"
    reps: knownReps.length === 0 ? null : new Set(knownReps).size === 1 ? knownReps[0] : repsList.map((r) => r ?? "?").join("/"),
    // 무게가 바뀌었으면 가장 무거운(탑 세트) 무게를 대표값으로 쓰고, 세트별 무게는 setWeights에 남긴다
    weight: weights.length ? Math.max(...weights) : null,
    setWeights: weights.length && !mixedUnits(perSet) && new Set(perSet.map((e) => e.weight)).size > 1
      ? perSet.map((e) => (e.weight != null ? fmtWeight(e.weight) : "?")).join("/")
      : null,
    unit: perSet.find((e) => e.weight != null)?.unit ?? "kg",
  };
}

const mixedUnits = (perSet: SetLogEntry[]) => new Set(perSet.filter((e) => e.weight != null).map((e) => e.unit)).size > 1;

// kg와 lbs가 섞여 세트별 칸에 담을 수 없을 때만 메모에 "20kg×12 → 45lbs×10"으로 남긴다
function detailOf(entries: SetLogEntry[]): string | null {
  const perSet = entries.flatMap((e) => Array.from({ length: Math.max(1, e.sets || 1) }, () => e));
  const distinctWeights = new Set(perSet.map((e) => e.weight ?? -1));
  if (perSet.length < 2 || distinctWeights.size < 2 || !mixedUnits(perSet)) return null;
  return perSet
    .map((e) => `${e.weight != null ? `${fmtWeight(e.weight)}${e.unit}` : "맨몸"}×${e.reps ?? "?"}`)
    .join(" → ");
}

function joinMemo(...parts: (string | null)[]) {
  const s = parts.filter((p) => p && p.trim()).join(" / ");
  return s || null;
}
