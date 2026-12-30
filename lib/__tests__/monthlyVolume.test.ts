import { expect, test, vi } from "vitest";

vi.mock("@/lib/utils", () => ({}));
import { getExerciseVolumes, getMonthStats } from "../monthlyReport";

const ex = (over: object) => ({ name: "랫풀다운", sets: 2, reps: "10", weight: 10, setWeights: null, unit: "kg", isMain: true, bodyParts: [], ...over });

test("월 총 볼륨과 수업 1회 평균 볼륨을 지난달과 비교한다", () => {
  const sessions = [
    { date: "2026-11-10", exercises: [ex({})] },
    { date: "2026-12-01", exercises: [ex({ setWeights: "10/12", weight: 12 })] },
    { date: "2026-12-08", exercises: [ex({ weight: 14 }), ex({ name: "플랭크", weight: null }), ex({ name: "스트레칭", isMain: false })] },
  ];
  const dec = getMonthStats(sessions, "2026-12");
  expect(dec.totalVolumeKg).toBe(500);
  expect(getExerciseVolumes(dec, getMonthStats(sessions, "2026-11"))).toEqual([{ name: "랫풀다운", perSession: 250, previousPerSession: 200 }]);
});
