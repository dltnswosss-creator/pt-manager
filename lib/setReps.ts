// 횟수는 DB에 한 칸으로 저장한다: 세트마다 같으면 "12", 다르면 "15/15/12", 모르는 세트는 "?".
// 입력 화면에서만 세트별 칸으로 나눠 보여주기 위한 변환.

const MAX_SET_BOXES = 12;
const UNKNOWN = "?";

// 칸 안의 "/"("12회/측")는 세트 구분과 섞이지 않게 띄어쓰기로 바꾼다. 입력 중인 띄어쓰기는 지우지 않는다
const collapse = (values: string[]): string => {
  const filled = values.map((v) => (v.trim() ? v.replace(/\//g, " ") : UNKNOWN));
  if (filled.every((v) => v === UNKNOWN)) return "";
  if (new Set(filled).size === 1) return filled[0];
  // 숫자가 없는 칸("측"만 남은 입력 중 상태 등)은 "?"를 붙여 세트 구분이 깨지지 않게 한다
  return filled.map((v) => (/\d/.test(v) || v.startsWith(UNKNOWN) ? v : UNKNOWN + v)).join("/");
};

const withoutMark = (part: string) => part.replace(/^\?/, "");

// "12회/측"처럼 숫자가 없는 조각이 있으면 세트별 기록이 아니다
const splitParts = (reps: string): string[] => {
  const parts = reps.split("/");
  return parts.length > 1 && parts.every((p) => /\d/.test(p) || p.startsWith(UNKNOWN) || !p.trim()) ? parts : [reps];
};

// 세트별 칸에 보여줄 값. 세트가 1개이거나 비어 있으면 칸 하나
export function repsBoxes(sets: string, reps: string): string[] {
  const n = Number(sets);
  const parts = splitParts(reps);
  if (!Number.isInteger(n) || n < 2 || n > MAX_SET_BOXES) return [reps];
  if (parts.length === 1) return Array.from({ length: n }, () => reps);
  return Array.from({ length: n }, (_, i) => withoutMark(parts[i] ?? ""));
}

// 칸 하나를 고친 뒤 저장할 문자열
export function setRepsBox(sets: string, reps: string, index: number, value: string): string {
  const boxes = repsBoxes(sets, reps);
  if (boxes.length === 1) return value;
  return collapse(boxes.map((b, i) => (i === index ? value : b)));
}

// 저장 직전: 세트 수를 줄여서 화면에 안 보이게 된 횟수는 뺀다
export function repsForSave(sets: string, input: string): string | null {
  const reps = cleanReps(input);
  const boxes = repsBoxes(sets, reps);
  if (boxes.length > 1 && splitParts(reps).length >= boxes.length) return collapse(boxes) || null;
  return reps || null;
}

const UNIT = /^(\d[\d.\s~\-]*?)\s*(?:회|개|번|렙|reps?)\s*씩?$/i;
const PLAIN = /^\d[\d.\s~\-]*$/;

// "10회", "10회씩" → "10". 단위는 화면·노션에서 붙이므로 숫자만 저장한다.
// "30초", "12회/측"처럼 다른 뜻이 있는 값은 그대로 둔다
export function cleanReps(reps: string | null | undefined): string {
  const text = reps?.trim() ?? "";
  return splitParts(text).map((p) => p.trim().replace(UNIT, "$1")).join("/");
}

// 사람이 읽을 표기: "10" → "10회", "15/15/12" → "15/15/12회", "30초"는 그대로
export function formatReps(reps: string | null | undefined): string {
  const text = cleanReps(reps);
  if (!text) return "";
  const parts = splitParts(text);
  const countable = (p: string) => PLAIN.test(p) || p === UNKNOWN || p === "";
  if (parts.every(countable)) return parts.some((p) => PLAIN.test(p)) ? `${text}회` : text;
  return parts.map((p) => (PLAIN.test(p) ? `${p}회` : p === UNKNOWN ? p : withoutMark(p))).join("/");
}

// ── 세트별 중량 ───────────────────────────────────────────────
// 입력 화면에서는 횟수처럼 "20/25/25" 한 줄로 다루고, 저장할 때 대표 중량(가장 무거운 세트)과 세트별 중량으로 나눈다.

const toNumber = (s: string): number | null => {
  const n = Number(s);
  return s.trim() && Number.isFinite(n) ? n : null;
};

export function topWeight(weight: string): number | null {
  const nums = splitParts(weight).map(toNumber).filter((n): n is number => n != null);
  return nums.length ? Math.max(...nums) : null;
}

export function weightForSave(sets: string, input: string): { weight: number | null; setWeights: string | null } {
  const boxes = repsBoxes(sets, input);
  const weight = topWeight(boxes.length > 1 ? collapse(boxes) : input);
  const joined = boxes.length > 1 ? collapse(boxes) : "";
  return { weight, setWeights: joined.includes("/") ? joined : null };
}

// 저장된 기록 → 표시: "20/25/25kg", "25kg", 없으면 ""
export function formatWeight(e: { weight: number | null; setWeights?: string | null; unit: string }): string {
  if (e.setWeights) return `${e.setWeights}${e.unit}`;
  return e.weight ? `${e.weight}${e.unit}` : "";
}

type SetRecord = { sets: number | null; reps: string | null; weight: number | null; setWeights?: string | null };

// 저장된 기록 → 세트별 [중량, 횟수]. 세트별 중량이 없는 예전 기록은 대표 중량을 모든 세트에 적용한다
export function setList(e: SetRecord): { weight: number | null; reps: string }[] {
  const n = e.sets ?? 0;
  if (n < 1) return [];
  const at = (parts: string[], i: number) => (parts.length === 1 ? parts[0] : withoutMark(parts[i] ?? ""));
  const reps = splitParts(cleanReps(e.reps));
  const weights = e.setWeights ? splitParts(e.setWeights) : null;
  return Array.from({ length: n }, (_, i) => ({
    weight: weights ? toNumber(at(weights, i)) : e.weight,
    reps: at(reps, i),
  }));
}

const LB_TO_KG = 0.45359237;

// "10" → 10, "8~10" → 9(가운데 값). 시간·호흡으로 적은 값은 횟수가 아니다
function repsCount(reps: string): number | null {
  if (!reps || /초|분|호흡|sec|min/i.test(reps)) return null;
  const range = reps.match(/^(\d+(?:\.\d+)?)\s*[~\-]\s*(\d+(?:\.\d+)?)/);
  if (range) return (Number(range[1]) + Number(range[2])) / 2;
  const first = reps.match(/\d+(?:\.\d+)?/);
  return first ? Number(first[0]) : null;
}

// 볼륨(kg) = 세트마다 중량 × 횟수를 더한 값. 맨몸·시간 운동처럼 계산할 세트가 없으면 null
export function volumeKg(e: SetRecord & { unit: string }): number | null {
  let total = 0;
  for (const s of setList(e)) {
    const reps = repsCount(s.reps);
    if (s.weight && reps) total += s.weight * reps;
  }
  if (!total) return null;
  return e.unit === "lbs" ? total * LB_TO_KG : total;
}
