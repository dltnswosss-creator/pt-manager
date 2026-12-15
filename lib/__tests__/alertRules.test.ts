import { describe, test, expect } from "vitest";
import { evaluateClientAlerts, DEFAULT_ALERT_SETTINGS, type ClientSnapshot } from "../alertRules";

function baseSnapshot(overrides: Partial<ClientSnapshot> = {}): ClientSnapshot {
  return {
    name: "김회원",
    status: "active",
    plannedSessionsPerWeek: 2,
    bodyWeightSharingOptIn: false,
    today: "2026-12-15",
    lastAttendedDate: null,
    hasFutureBooking: false,
    attendedCount28d: 8,
    daysSinceRegistration: 60,
    recentTwoStatuses: [],
    painEvents: [],
    remainingSessions: null,
    packageDaysLeft: null,
    daysSinceLastAssessment: null,
    weeklyExerciseRecent: [1, 1],
    daysSinceLastDailyWeight: null,
    ...overrides,
  };
}

function codesOf(s: ClientSnapshot) {
  return evaluateClientAlerts(s, DEFAULT_ALERT_SETTINGS).map((a) => a.code);
}

describe("A01/A02 — 수업 공백 (날짜 고정 시나리오)", () => {
  test("7일째: A01만 뜬다 (A02는 아직)", () => {
    const s = baseSnapshot({ lastAttendedDate: "2026-12-08", today: "2026-12-15" }); // 7일 경과
    expect(codesOf(s)).toEqual(["A01"]);
  });

  test("14일째로 넘어가면 A02만 뜨고 A01은 더 이상 후보가 아니다 (DB 레이어가 기존 A01을 승격 처리)", () => {
    const s = baseSnapshot({ lastAttendedDate: "2026-12-01", today: "2026-12-15" }); // 14일 경과
    expect(codesOf(s)).toEqual(["A02"]);
  });

  test("미래 예약이 있으면 공백이 길어도 알림 없음", () => {
    const s = baseSnapshot({ lastAttendedDate: "2026-12-01", today: "2026-12-15", hasFutureBooking: true });
    expect(codesOf(s)).not.toContain("A01");
    expect(codesOf(s)).not.toContain("A02");
  });
});

describe("정지(on_hold)/종료(ended) 회원 제외", () => {
  test("홀딩 회원은 A01~A04가 제외된다", () => {
    const s = baseSnapshot({
      status: "on_hold",
      lastAttendedDate: "2026-12-01",
      today: "2026-12-15",
      daysSinceRegistration: 60,
      attendedCount28d: 0,
      recentTwoStatuses: ["cancelled", "cancelled"],
    });
    const codes = codesOf(s);
    expect(codes).not.toContain("A01");
    expect(codes).not.toContain("A02");
    expect(codes).not.toContain("A03");
    expect(codes).not.toContain("A04");
  });

  test("홀딩 회원도 A07(재측정) 같은 비출석성 알림은 그대로 받는다", () => {
    const s = baseSnapshot({ status: "on_hold", daysSinceLastAssessment: 30 });
    expect(codesOf(s)).toContain("A07");
  });

  test("종료된 회원은 어떤 알림도 뜨지 않는다", () => {
    const s = baseSnapshot({
      status: "ended",
      lastAttendedDate: "2026-11-01",
      today: "2026-12-15",
      daysSinceLastAssessment: 999,
      remainingSessions: 3,
    });
    expect(codesOf(s)).toEqual([]);
  });
});

describe("A03 출석률", () => {
  test("등록 28일 전이면 평가하지 않는다", () => {
    const s = baseSnapshot({ daysSinceRegistration: 10, attendedCount28d: 0 });
    expect(codesOf(s)).not.toContain("A03");
  });
  test("출석률이 기준(0.6) 미만이면 뜬다", () => {
    // planned 2/wk → 분모 8, attended 4 → rate 0.5 < 0.6
    const s = baseSnapshot({ attendedCount28d: 4, plannedSessionsPerWeek: 2 });
    expect(codesOf(s)).toContain("A03");
  });
  test("기준 이상이면 뜨지 않는다", () => {
    const s = baseSnapshot({ attendedCount28d: 5, plannedSessionsPerWeek: 2 }); // rate 0.625
    expect(codesOf(s)).not.toContain("A03");
  });
});

describe("A04 연속 취소", () => {
  test("최근 2건이 모두 취소/노쇼면 뜬다", () => {
    expect(codesOf(baseSnapshot({ recentTwoStatuses: ["cancelled", "no_show"] }))).toContain("A04");
  });
  test("하나라도 출석이면 뜨지 않는다", () => {
    expect(codesOf(baseSnapshot({ recentTwoStatuses: ["completed", "cancelled"] }))).not.toContain("A04");
  });
});

describe("A05 통증", () => {
  test("28일 내 pain 취소 2건이면 뜬다", () => {
    const s = baseSnapshot({
      painEvents: [
        { date: "2026-12-01", painNrs: null, cancelReason: "pain" },
        { date: "2026-12-08", painNrs: null, cancelReason: "pain" },
      ],
    });
    expect(codesOf(s)).toContain("A05");
  });
  test("통증 점수가 7 이상이면 뜬다", () => {
    expect(codesOf(baseSnapshot({ painEvents: [{ date: "2026-12-14", painNrs: 7, cancelReason: null }] }))).toContain("A05");
  });
  test("직전 대비 +3 이상 급증하면 뜬다", () => {
    const s = baseSnapshot({
      painEvents: [
        { date: "2026-12-10", painNrs: 2, cancelReason: null },
        { date: "2026-12-14", painNrs: 5, cancelReason: null },
      ],
    });
    expect(codesOf(s)).toContain("A05");
  });
  test("가벼운 통증 1건뿐이면 뜨지 않는다", () => {
    expect(codesOf(baseSnapshot({ painEvents: [{ date: "2026-12-14", painNrs: 3, cancelReason: null }] }))).not.toContain("A05");
  });
});

describe("A06 잔여 회차", () => {
  test("정확히 기준값(3)일 때만 뜬다", () => {
    expect(codesOf(baseSnapshot({ remainingSessions: 3 }))).toContain("A06");
    expect(codesOf(baseSnapshot({ remainingSessions: 4 }))).not.toContain("A06");
    expect(codesOf(baseSnapshot({ remainingSessions: 2 }))).not.toContain("A06");
  });
});

describe("A07 재측정 시기", () => {
  test("마지막 측정 후 28일 이상이면 뜬다", () => {
    expect(codesOf(baseSnapshot({ daysSinceLastAssessment: 28 }))).toContain("A07");
    expect(codesOf(baseSnapshot({ daysSinceLastAssessment: 27 }))).not.toContain("A07");
  });
});

describe("A08 개인 운동 기록 없음", () => {
  test("최근 2주 모두 0이면 뜬다", () => {
    expect(codesOf(baseSnapshot({ weeklyExerciseRecent: [0, 0] }))).toContain("A08");
  });
  test("한 주라도 기록이 있으면 뜨지 않는다", () => {
    expect(codesOf(baseSnapshot({ weeklyExerciseRecent: [0, 1] }))).not.toContain("A08");
  });
});

describe("A09 체중 공유 공백", () => {
  test("공유 동의 회원이 7일 이상 기록 없으면 뜬다", () => {
    expect(codesOf(baseSnapshot({ bodyWeightSharingOptIn: true, daysSinceLastDailyWeight: 7 }))).toContain("A09");
  });
  test("동의하지 않은 회원은 기록이 없어도 뜨지 않는다", () => {
    expect(codesOf(baseSnapshot({ bodyWeightSharingOptIn: false, daysSinceLastDailyWeight: 30 }))).not.toContain("A09");
  });
});

describe("A10 만료 임박", () => {
  test("만료 14일 이내 + 소화 못 할 잔여 회차면 뜬다", () => {
    // 7일 남음, 주 2회 계획 → 소화 가능 2회, 잔여 5회는 초과
    const s = baseSnapshot({ packageDaysLeft: 7, remainingSessions: 5, plannedSessionsPerWeek: 2 });
    expect(codesOf(s)).toContain("A10");
  });
  test("남은 기간 안에 다 소화 가능하면 뜨지 않는다", () => {
    const s = baseSnapshot({ packageDaysLeft: 14, remainingSessions: 2, plannedSessionsPerWeek: 2 });
    expect(codesOf(s)).not.toContain("A10");
  });
});
