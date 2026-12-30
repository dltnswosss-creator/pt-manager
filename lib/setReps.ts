// 횟수는 DB에 한 칸으로 저장한다: 세트마다 같으면 "12", 다르면 "15/15/12", 모르는 세트는 "?".
// 입력 화면에서만 세트별 칸으로 나눠 보여주기 위한 변환.

const MAX_SET_BOXES = 12;
const UNKNOWN = "?";

const collapse = (values: string[]): string => {
  const filled = values.map((v) => v.trim() || UNKNOWN);
  if (filled.every((v) => v === UNKNOWN)) return "";
  return new Set(filled).size === 1 ? filled[0] : filled.join("/");
};

// "12회/측"처럼 숫자가 없는 조각이 있으면 세트별 기록이 아니다
const splitParts = (reps: string): string[] => {
  const parts = reps.split("/").map((p) => p.trim());
  return parts.length > 1 && parts.every((p) => /\d/.test(p) || p === UNKNOWN || p === "") ? parts : [reps];
};

// 세트별 칸에 보여줄 값. 세트가 1개이거나 비어 있으면 칸 하나
export function repsBoxes(sets: string, reps: string): string[] {
  const n = Number(sets);
  const parts = splitParts(reps);
  if (!Number.isInteger(n) || n < 2 || n > MAX_SET_BOXES) return [reps];
  if (parts.length === 1) return Array.from({ length: n }, () => reps);
  return Array.from({ length: n }, (_, i) => (parts[i] && parts[i] !== UNKNOWN ? parts[i] : ""));
}

// 칸 하나를 고친 뒤 저장할 문자열
export function setRepsBox(sets: string, reps: string, index: number, value: string): string {
  const boxes = repsBoxes(sets, reps);
  if (boxes.length === 1) return value;
  // 칸 안에 "/"를 쓰면 세트 구분과 섞이므로 막는다
  return collapse(boxes.map((b, i) => (i === index ? value.replace(/\//g, "") : b)));
}

// 저장 직전: 세트 수를 줄여서 화면에 안 보이게 된 횟수는 뺀다
export function repsForSave(sets: string, input: string): string | null {
  const reps = cleanReps(input);
  const boxes = repsBoxes(sets, reps);
  if (boxes.length > 1 && splitParts(reps).length > boxes.length) return collapse(boxes) || null;
  return reps || null;
}

const UNIT = /^(\d[\d.\s~\-]*?)\s*(?:회|개|번|렙|reps?)\s*씩?$/i;
const PLAIN = /^\d[\d.\s~\-]*$/;

// "10회", "10회씩" → "10". 단위는 화면·노션에서 붙이므로 숫자만 저장한다.
// "30초", "12회/측"처럼 다른 뜻이 있는 값은 그대로 둔다
export function cleanReps(reps: string | null | undefined): string {
  const text = reps?.trim() ?? "";
  return splitParts(text).map((p) => p.replace(UNIT, "$1")).join("/");
}

// 사람이 읽을 표기: "10" → "10회", "15/15/12" → "15/15/12회", "30초"는 그대로
export function formatReps(reps: string | null | undefined): string {
  const text = cleanReps(reps);
  if (!text) return "";
  const parts = splitParts(text);
  const countable = (p: string) => PLAIN.test(p) || p === UNKNOWN || p === "";
  if (parts.every(countable)) return parts.some((p) => PLAIN.test(p)) ? `${text}회` : text;
  return parts.map((p) => (PLAIN.test(p) ? `${p}회` : p)).join("/");
}
