// 운동 메모("20kg×12 → 30kg×10 / 코칭: A, B / 회원 반응")를 노션 일지에 나눠 적을 수 있게 분해한다.
// 앱에는 지금처럼 한 줄 메모로 저장하고, 노션에 쓸 때만 나눈다. 내용은 버리지 않는다.

export type ParsedMemo = {
  cues: string[];   // 코칭 포인트 (중복 제거)
  notes: string[];  // 그 밖의 내용: 세트별 무게, 회원 반응 등
};

const CUE_PREFIX = /^코칭\s*[::]\s*/;
const cueKey = (s: string) => s.replace(/[\s.!~]/g, "");

export function parseExerciseMemo(memo: string | null | undefined): ParsedMemo {
  const text = memo?.trim() ?? "";
  if (!text) return { cues: [], notes: [] };

  const segments = text.split(/\s+\/\s+/).map((s) => s.trim()).filter(Boolean);
  // 트레이너가 자유롭게 쓴 메모는 건드리지 않는다
  if (!segments.some((s) => CUE_PREFIX.test(s))) return { cues: [], notes: [text] };

  const cues: string[] = [];
  const notes: string[] = [];
  for (const segment of segments) {
    if (!CUE_PREFIX.test(segment)) {
      notes.push(segment);
      continue;
    }
    // "선명하지 않았지만, 괜찮아요"처럼 이어지는 문장은 쉼표에서 자르지 않는다
    for (const raw of segment.replace(CUE_PREFIX, "").split(/(?<!지만|는데|니까),\s*/)) {
      const cue = raw.trim();
      if (cue && !cues.some((c) => cueKey(c) === cueKey(cue))) cues.push(cue);
    }
  }
  return { cues, notes };
}
