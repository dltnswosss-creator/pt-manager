import { describe, test, expect } from "vitest";
import {
  calcAgeAtDate,
  waistAvg,
  waistDiffFromCutoff,
  gripBest,
  gripZ,
  relativeGripPct,
  relativeGripGrade,
  ebbelingVO2max,
  ebbelingEligible,
  isVo2maxReferenceOnlyAge,
  steadyStateWarning,
  vo2maxGrade,
  sameSpeedHrChange,
  stepRecoveryHrChange,
  pushupGradeEligible,
  pushupGrade,
  weight7dAvg,
  attendanceRate28d,
} from "../fitnessCalc";

describe("3.1 나이", () => {
  test("생일 전이면 아직 작년 나이", () => {
    expect(calcAgeAtDate("1990-06-15", "2026-06-14")).toBe(35);
  });
  test("생일 당일부터 나이가 오른다", () => {
    expect(calcAgeAtDate("1990-06-15", "2026-06-15")).toBe(36);
  });
});

describe("3.2 허리둘레", () => {
  test("평균은 2회 측정의 평균", () => {
    expect(waistAvg(88, 90)).toBe(89);
  });
  test("남성 기준선(90cm) 위면 양수", () => {
    expect(waistDiffFromCutoff(95, "male")).toBe(5);
  });
  test("여성 기준선(85cm) 아래면 음수", () => {
    expect(waistDiffFromCutoff(80, "female")).toBe(-5);
  });
});

describe("3.3 악력", () => {
  test("주사용 손 최고값 — 입력된 횟수와 상관없이", () => {
    expect(gripBest([40, 42, 41])).toBe(42);
    expect(gripBest([38.5, 40, null])).toBe(40);
    expect(gripBest([null, 35, null])).toBe(35);
    expect(gripBest([null, null, null])).toBeNull();
  });

  test("20세 미만은 또래 비교 기준 없음(null)", () => {
    expect(gripZ(40, "male", 19)).toBeNull();
  });

  test("z score는 (측정값-평균)/표준편차 — 남 40-44세 mean 44.0 sd 7.6", () => {
    // 기대값을 공식으로 직접 계산: (46 - 44.0) / 7.6
    const expected = (46 - 44.0) / 7.6;
    expect(gripZ(46, "male", 42)).toBeCloseTo(expected, 10);
  });

  test("상대악력 등급 — 경계값은 상위 등급으로 (남 20-24세 g1=62.6, g2=57.2, g3=51.8)", () => {
    expect(relativeGripGrade(62.6, "male", 22)).toBe("g1");
    expect(relativeGripGrade(62.59, "male", 22)).toBe("g2");
    expect(relativeGripGrade(57.2, "male", 22)).toBe("g2");
    expect(relativeGripGrade(51.8, "male", 22)).toBe("g3");
    expect(relativeGripGrade(51.79, "male", 22)).toBe("below_grade3");
  });

  test("65세는 국민체력100 성인 등급 대상 아님(null)", () => {
    expect(relativeGripGrade(60, "male", 65)).toBeNull();
  });

  test("상대악력 pct 계산 (소수 1자리로 반올림)", () => {
    expect(relativeGripPct(50, 70)).toBeCloseTo(71.4, 10);
  });
});

describe("3.4 심폐 A: Ebbeling VO2max", () => {
  test("남, 40세, 5.6km/h, HR 120 — 공식을 직접 전개한 기대값과 일치", () => {
    const speed = 5.6;
    const hr = 120;
    const age = 40;
    const S = speed / 1.609;
    const expected = 15.1 + 21.8 * S - 0.327 * hr - 0.263 * S * age + 0.00504 * hr * age + 5.98 * 1;
    const actual = ebbelingVO2max(speed, hr, age, "male");
    expect(actual).toBeCloseTo(expected, 10);
    // 손으로 계산한 근사값과도 일치하는지 (약 45.29)
    expect(actual).toBeCloseTo(45.291, 2);
  });

  test("여성은 성별 가산항(G=0)이 빠진다", () => {
    const male = ebbelingVO2max(5.6, 120, 40, "male");
    const female = ebbelingVO2max(5.6, 120, 40, "female");
    expect(male - female).toBeCloseTo(5.98, 10);
  });

  test("나이 19/20/64/65 경계 — 20~64세만 계산 가능", () => {
    expect(ebbelingEligible(19, 5.6, false)).toBe(false);
    expect(ebbelingEligible(20, 5.6, false)).toBe(true);
    expect(ebbelingEligible(64, 5.6, false)).toBe(true);
    expect(ebbelingEligible(65, 5.6, false)).toBe(false);
  });

  test("속도 범위(3.2~7.2km/h) 밖이면 계산 불가", () => {
    expect(ebbelingEligible(30, 3.1, false)).toBe(false);
    expect(ebbelingEligible(30, 7.3, false)).toBe(false);
  });

  test("베타차단제 등 심박 영향 약물 복용 시 계산 제외", () => {
    expect(ebbelingEligible(30, 5.6, true)).toBe(false);
  });

  test("60~64세는 참고용(referenceOnly) 연령대", () => {
    expect(isVo2maxReferenceOnlyAge(59)).toBe(false);
    expect(isVo2maxReferenceOnlyAge(60)).toBe(true);
    expect(isVo2maxReferenceOnlyAge(64)).toBe(true);
  });

  test("안정 상태 확인: 4분 마지막 15초와 3분 심박 차이가 5bpm 넘으면 경고", () => {
    expect(steadyStateWarning(130, 125)).toBe(false); // 차이 5 → 초과 아님
    expect(steadyStateWarning(130, 124)).toBe(true); // 차이 6 → 초과
  });

  test("등급 경계값은 상위 등급으로 (남 19-24세 g1=47.6,g2=44.8,g3=42.0)", () => {
    expect(vo2maxGrade(47.6, "male", 22)?.grade).toBe("g1");
    expect(vo2maxGrade(44.8, "male", 22)?.grade).toBe("g2");
    expect(vo2maxGrade(42.0, "male", 22)?.grade).toBe("g3");
    expect(vo2maxGrade(41.9, "male", 22)?.grade).toBe("below_grade3");
  });

  test("등급 경계 ±1.0 이내면 borderline", () => {
    expect(vo2maxGrade(44.8, "male", 22)?.borderline).toBe(true); // 경계값 정확히 위
    expect(vo2maxGrade(46.6, "male", 22)?.borderline).toBe(true); // g1(47.6)과 거리 1.0
    expect(vo2maxGrade(50.0, "male", 22)?.borderline).toBe(false); // 가장 가까운 경계(g1)와도 2.4 차이
  });

  test("같은 속도일 때만 재측정 비교, 속도가 다르면 비교하지 않음", () => {
    expect(sameSpeedHrChange(5.6, 118, 5.6, 122)).toBe(-4);
    expect(sameSpeedHrChange(5.6, 118, 6.0, 122)).toBeNull();
    expect(sameSpeedHrChange(5.6, 118, null, null)).toBeNull();
  });
});

describe("3.5 심폐 B: 스텝박스", () => {
  test("높이·박자가 이전과 같을 때만 회복 심박 변화 계산", () => {
    expect(stepRecoveryHrChange(30, 30, 118, { heightCm: 30, cadence: 30, recoveryHr: 124 })).toBe(-6);
  });
  test("높이나 박자가 다르면 비교하지 않음(null)", () => {
    expect(stepRecoveryHrChange(30, 30, 118, { heightCm: 20, cadence: 30, recoveryHr: 124 })).toBeNull();
    expect(stepRecoveryHrChange(30, 30, 118, { heightCm: 30, cadence: 24, recoveryHr: 124 })).toBeNull();
  });
  test("이전 기록이 없으면 null", () => {
    expect(stepRecoveryHrChange(30, 30, 118, null)).toBeNull();
  });
});

describe("3.6 푸쉬업", () => {
  test("등급 산출 대상: 남성 standard / 여성 knee만", () => {
    expect(pushupGradeEligible("male", "standard")).toBe(true);
    expect(pushupGradeEligible("male", "knee")).toBe(false);
    expect(pushupGradeEligible("female", "knee")).toBe(true);
    expect(pushupGradeEligible("female", "standard")).toBe(false);
  });

  test("등급 경계값(남 20-29세: excellent>=36,very_good>=29,good>=22,fair>=17)", () => {
    expect(pushupGrade("male", 25, 36)).toBe("excellent");
    expect(pushupGrade("male", 25, 29)).toBe("very_good");
    expect(pushupGrade("male", 25, 22)).toBe("good");
    expect(pushupGrade("male", 25, 17)).toBe("fair");
    expect(pushupGrade("male", 25, 16)).toBe("needs_improvement");
  });

  test("CSEP-PATH 범위 밖 나이(20세 미만, 70세 이상)는 null", () => {
    expect(pushupGrade("male", 19, 30)).toBeNull();
    expect(pushupGrade("male", 70, 30)).toBeNull();
  });
});

describe("3.8 아침 체중 7일 평균", () => {
  test("기록이 4일 미만이면 null", () => {
    const records = [
      { date: "2026-12-10", weightKg: 70 },
      { date: "2026-12-11", weightKg: 70 },
      { date: "2026-12-12", weightKg: 70 },
    ];
    expect(weight7dAvg(records, "2026-12-15")).toBeNull();
  });

  test("4일 이상이면 창 안의 평균", () => {
    const records = [
      { date: "2026-12-08", weightKg: 100 }, // 창 밖 (8일 전, 창은 당일 포함 최근 7일)
      { date: "2026-12-10", weightKg: 70 },
      { date: "2026-12-11", weightKg: 71 },
      { date: "2026-12-12", weightKg: 69 },
      { date: "2026-12-15", weightKg: 70 },
    ];
    expect(weight7dAvg(records, "2026-12-15")).toBeCloseTo((70 + 71 + 69 + 70) / 4, 10);
  });
});

describe("3.9 출석률", () => {
  test("attended / (주당 계획 횟수 * 4)", () => {
    expect(attendanceRate28d(6, 2)).toBeCloseTo(6 / 8, 10);
  });
  test("계획 횟수가 0이면 0", () => {
    expect(attendanceRate28d(3, 0)).toBe(0);
  });
});
