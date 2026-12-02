import type { SessionAnalysis } from "@/lib/types";

// AI가 녹음 전사본에서 뽑은 "세트 기록"을 운동별 세트·횟수·중량으로 합산한다.
// 세트 수를 AI가 어림잡아 요약하면 자주 틀려서, AI는 세트를 하나씩(또는 "12개씩 4세트"처럼 묶음으로) 기록만 하고
// 합산은 코드가 정확히 한다.

export type SetLogEntry = {
  exercise: string;
  sets: number;          // 이 기록이 몇 세트인지 (보통 1, "12개씩 4세트"면 4)
  reps: string | null;   // "12", "30초" 등
  weight: number | null;
  unit: "kg" | "lbs";
};

export type ExerciseMeta = {
  name: string;
  bodyParts: string[];
  isMain: boolean;
  memo: string | null;
};

const norm = (s: string) => s.replace(/\s+/g, "").toLowerCase();
const fmtWeight = (w: number) => (Number.isInteger(w) ? String(w) : String(Math.round(w * 10) / 10));

export function aggregateExercises(
  exercises: ExerciseMeta[],
  setLog: SetLogEntry[]
): SessionAnalysis["exercises"] {
  const used = new Set<number>();

  const result = exercises.map((ex) => {
    const entries = setLog.filter((s, i) => {
      if (norm(s.exercise) !== norm(ex.name)) return false;
      used.add(i);
      return true;
    });
    return { ...summarize(ex.name, entries), bodyParts: ex.bodyParts, isMain: ex.isMain, memo: joinMemo(detailOf(entries), ex.memo) };
  });

  // 세트 기록에는 있는데 운동 목록에서 빠진 운동도 버리지 않는다
  const leftovers = new Map<string, SetLogEntry[]>();
  setLog.forEach((s, i) => {
    if (used.has(i)) return;
    const key = norm(s.exercise);
    leftovers.set(key, [...(leftovers.get(key) ?? []), s]);
  });
  for (const entries of leftovers.values()) {
    result.push({ ...summarize(entries[0].exercise, entries), bodyParts: [], isMain: true, memo: detailOf(entries) });
  }

  return result;
}

function summarize(name: string, entries: SetLogEntry[]) {
  if (entries.length === 0) {
    return { name, sets: null, reps: null, weight: null, unit: "kg" as const };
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
    // 무게가 바뀌었으면 가장 무거운(탑 세트) 무게를 대표값으로 쓰고, 세트별 내역은 메모에 남긴다
    weight: weights.length ? Math.max(...weights) : null,
    unit: perSet.find((e) => e.weight != null)?.unit ?? "kg",
  };
}

// 세트마다 무게가 달랐으면 "20kg×12 → 30kg×10 → 40kg×8"
function detailOf(entries: SetLogEntry[]): string | null {
  const perSet = entries.flatMap((e) => Array.from({ length: Math.max(1, e.sets || 1) }, () => e));
  const distinctWeights = new Set(perSet.map((e) => e.weight ?? -1));
  if (perSet.length < 2 || distinctWeights.size < 2) return null;
  return perSet
    .map((e) => `${e.weight != null ? `${fmtWeight(e.weight)}${e.unit}` : "맨몸"}×${e.reps ?? "?"}`)
    .join(" → ");
}

function joinMemo(...parts: (string | null)[]) {
  const s = parts.filter((p) => p && p.trim()).join(" / ");
  return s || null;
}
