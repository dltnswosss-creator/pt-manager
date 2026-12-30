import { describe, expect, test, vi } from "vitest";

vi.mock("@/lib/utils", () => ({ formatDate: (d: string) => d }));
vi.mock("@/lib/clientName", () => ({ cleanClientName: (n: string) => n }));
vi.mock("@/lib/setReps", async () => await import("../setReps"));
vi.mock("@/lib/exerciseMemo", async () => await import("../exerciseMemo"));

import { parseExerciseMemo } from "../exerciseMemo";
import { buildExerciseBlocks } from "../notion";

describe("parseExerciseMemo", () => {
  test("세트별 무게·코칭·회원 반응을 나누고 코칭 중복을 없앤다", () => {
    expect(parseExerciseMemo("20kg×12 → 30kg×10 / 코칭: 상체 세우기, 팔꿈치 뒤로 / 7회부터 힘들어함 / 코칭: 팔꿈치 뒤로, 어깨 내리기")).toEqual({
      cues: ["상체 세우기", "팔꿈치 뒤로", "어깨 내리기"],
      notes: ["20kg×12 → 30kg×10", "7회부터 힘들어함"],
    });
  });
  test("직접 쓴 메모는 그대로 둔다", () => {
    expect(parseExerciseMemo("골반, 흉곽 / 정렬")).toEqual({ cues: [], notes: ["골반, 흉곽 / 정렬"] });
    expect(parseExerciseMemo(null)).toEqual({ cues: [], notes: [] });
  });
  test("이어지는 문장은 쉼표에서 자르지 않는다", () => {
    expect(parseExerciseMemo("코칭: 골반 고정, 아직 선명하지 않았지만, 괜찮아요!").cues).toEqual(["골반 고정", "아직 선명하지 않았지만, 괜찮아요!"]);
  });
});

describe("buildExerciseBlocks", () => {
  const ex = { name: "스쿼트", sets: 3, reps: "12", weight: null, unit: "kg", memo: null as string | null };
  const build = (over: object) => buildExerciseBlocks([{ ...ex, ...over }]) as Record<string, never>[];

  test("코칭은 3개까지 보이고 나머지는 토글로 접는다", () => {
    const record = build({ memo: "코칭: a, b, c, d, e / 좋아함" })[1] as unknown as {
      paragraph: { children: { type: string; toggle?: { children: unknown[] } }[] };
    };
    const kids = record.paragraph.children;
    expect(kids.map((b) => b.type)).toEqual(["bulleted_list_item", "bulleted_list_item", "bulleted_list_item", "toggle", "paragraph"]);
    expect(kids[3].toggle?.children).toHaveLength(2);
  });
  test("세트마다 중량이 다르면 세트별로 적는다", () => {
    const block = build({ reps: "10/10/8", weight: 14, setWeights: "10/12/14" })[1] as unknown as { paragraph: { rich_text: { text: { content: string } }[] } };
    expect(block.paragraph.rich_text[0].text.content).toBe("3세트 · 10kg × 10회 → 12kg × 10회 → 14kg × 8회");
  });
  test("이미 단위가 붙은 횟수에 '회'를 또 붙이지 않는다", () => {
    const text = (reps: string) => (build({ reps })[1] as unknown as { paragraph: { rich_text: { text: { content: string } }[] } }).paragraph.rich_text[0].text.content;
    expect(text("10회")).toBe("3세트 × 10회");
    expect(text("11회씩/11회씩/12회씩")).toBe("3세트 × 11/11/12회");
    expect(text("20초")).toBe("3세트 × 20초");
  });
  test("mp4·mov는 재생 블록, webm은 링크", () => {
    const blocks = build({ videoUrls: ["https://x.dev/a.mp4", "https://x.dev/b.MOV", "https://x.dev/c.webm"] });
    expect(blocks.slice(2).map((b) => b.type)).toEqual(["video", "video", "paragraph"]);
  });
});
