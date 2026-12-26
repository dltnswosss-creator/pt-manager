import { describe, test, expect } from "vitest";
import { formatTranscript, transcriptBetween, type RecordingEntry, type PendingVideo } from "../sessionRecording";

const at = (hh: number, mm: number, ss = 0) => new Date(2026, 11, 26, hh, mm, ss).toISOString();
const entries: RecordingEntry[] = [
  { id: "1", text: "스쿼트 20킬로 12개 갈게요", at: at(10, 0, 5), speaker: "1" },
  { id: "2", text: "하나 둘 … 열둘", at: at(10, 0, 20), speaker: "1" },
  { id: "3", text: "힘들어요", at: at(10, 1, 30), speaker: "2" },
];
const video = (over: Partial<PendingVideo> = {}): PendingVideo => ({
  id: "v", exerciseName: "스쿼트", url: "u", at: at(10, 1), startAt: at(10, 0, 10), endAt: at(10, 0, 50), ...over,
});

describe("전사본에 영상 촬영 구간 표시", () => {
  test("촬영 시작·끝 표시를 시간 순서대로 끼워 넣는다", () => {
    expect(formatTranscript(entries, [video()]).split("\n")).toEqual([
      "10:00 [화자 1] 스쿼트 20킬로 12개 갈게요",
      "10:00 [영상 촬영 시작: 스쿼트]",
      "10:00 [화자 1] 하나 둘 … 열둘",
      "10:00 [영상 촬영 끝: 스쿼트]",
      "10:01 [화자 2] 힘들어요",
    ]);
  });

  test("운동명 없이 찍은 영상은 '운동명 미정'", () => {
    expect(formatTranscript(entries, [video({ exerciseName: "" })])).toContain("[영상 촬영 시작: 운동명 미정]");
  });

  test("촬영 시각이 없는 예전 영상은 표시하지 않음", () => {
    expect(formatTranscript(entries, [video({ startAt: undefined, endAt: undefined })]).split("\n")).toHaveLength(3);
  });

  test("영상이 없으면 기존 형식 그대로", () => {
    expect(formatTranscript(entries)).toBe("10:00 [화자 1] 스쿼트 20킬로 12개 갈게요\n10:00 [화자 1] 하나 둘 … 열둘\n10:01 [화자 2] 힘들어요");
  });
});

describe("촬영 구간 녹음 문장", () => {
  test("앞뒤 15초 여유 안의 문장만", () => {
    expect(transcriptBetween(entries, at(10, 0, 10), at(10, 0, 50))).toBe("스쿼트 20킬로 12개 갈게요\n하나 둘 … 열둘");
  });
});
