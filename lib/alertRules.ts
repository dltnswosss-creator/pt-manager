// 자동 알림 조건 판정 (순수 함수). DB 조회·중복 방지·승격·자동 해제는 lib/alertSync.ts가 담당한다.
// 근거: docs/ieum-pt-member-data-spec.md 4장.
import { attendanceRate28d } from "./fitnessCalc";
import { daysBetweenDateStr } from "./utils";
import type { AlertCode, AlertLevel, ClientStatus, CancelReason } from "./types";

export type AlertSettings = {
  alertNoShowDays: number;
  alertSilenceDays: number;
  alertAttendanceWindowDays: number;
  alertAttendanceRate: number;
  alertPainNrsThreshold: number;
  alertPainJump: number;
  alertPainWindowDays: number;
  alertPainCount: number;
  alertRemainingSessions: number;
  alertAssessmentDueDays: number;
  alertNoExerciseWeeks: number;
  alertNoWeightDays: number;
  alertExpirySoonDays: number;
};

export const DEFAULT_ALERT_SETTINGS: AlertSettings = {
  alertNoShowDays: 7,
  alertSilenceDays: 14,
  alertAttendanceWindowDays: 28,
  alertAttendanceRate: 0.6,
  alertPainNrsThreshold: 7,
  alertPainJump: 3,
  alertPainWindowDays: 28,
  alertPainCount: 2,
  alertRemainingSessions: 3,
  alertAssessmentDueDays: 28,
  alertNoExerciseWeeks: 2,
  alertNoWeightDays: 7,
  alertExpirySoonDays: 14,
};

export type PainEvent = { date: string; painNrs: number | null; cancelReason: CancelReason | null };

// 호출부(알림 엔진)가 각 회원에 대해 조립해서 넘기는 "오늘 시점" 스냅샷. 날짜 창 필터링(28일 등)은 호출부 책임.
export type ClientSnapshot = {
  name: string;
  status: ClientStatus;
  plannedSessionsPerWeek: number;
  bodyWeightSharingOptIn: boolean;

  today: string; // YYYY-MM-DD, Asia/Seoul 기준

  lastAttendedDate: string | null;
  hasFutureBooking: boolean;

  attendedCount28d: number;
  daysSinceRegistration: number | null; // 등록 후 28일이 안 지났으면 null (A03 평가 제외)

  recentTwoStatuses: ("completed" | "cancelled" | "no_show")[]; // 최신이 배열 뒤쪽

  painEvents: PainEvent[]; // alertPainWindowDays 창 안의 기록만, 날짜 오름차순

  remainingSessions: number | null;
  packageDaysLeft: number | null; // 만료일까지 남은 일수 (만료일 없으면 null)

  daysSinceLastAssessment: number | null; // 측정 이력이 전혀 없으면 매우 큰 값(예: 9999)으로 호출부에서 채운다

  weeklyExerciseRecent: number[]; // 최근 N주(alertNoExerciseWeeks 이상 길이), 오래된→최근 순, 기록 없는 주는 0

  daysSinceLastDailyWeight: number | null; // 기록이 전혀 없으면 매우 큰 값으로 채운다
};

export type AlertCandidate = { code: AlertCode; level: AlertLevel; message: string };

export function evaluateClientAlerts(s: ClientSnapshot, settings: AlertSettings = DEFAULT_ALERT_SETTINGS): AlertCandidate[] {
  if (s.status === "ended") return [];
  const result: AlertCandidate[] = [];
  const attendanceAlertsApply = s.status === "active"; // on_hold는 A01~A04 제외

  // A01 / A02 — 상호 배타적, 더 심한 쪽만 표시 (DB 레이어에서 A02 발생 시 열린 A01을 done으로 승격 처리)
  if (attendanceAlertsApply && !s.hasFutureBooking && s.lastAttendedDate) {
    const daysSince = daysBetweenDateStr(s.lastAttendedDate, s.today);
    if (daysSince >= settings.alertSilenceDays) {
      result.push({ code: "A02", level: "warning", message: `${s.name}님 2주째 수업이 없어요. 전화로 일정과 목표를 다시 여쭤보세요.` });
    } else if (daysSince >= settings.alertNoShowDays) {
      result.push({ code: "A01", level: "caution", message: `${s.name}님 일주일째 수업이 없어요. 먼저 연락하세요.` });
    }
  }

  // A03 — 등록 후 28일 지난 회원만
  if (attendanceAlertsApply && s.daysSinceRegistration != null && s.daysSinceRegistration >= settings.alertAttendanceWindowDays) {
    const rate = attendanceRate28d(s.attendedCount28d, s.plannedSessionsPerWeek);
    if (rate < settings.alertAttendanceRate) {
      result.push({ code: "A03", level: "caution", message: `${s.name}님 이번 달 출석이 계획보다 적어요.` });
    }
  }

  // A04 — 가장 최근 2건이 연속 취소/노쇼
  if (
    attendanceAlertsApply &&
    s.recentTwoStatuses.length === 2 &&
    s.recentTwoStatuses.every((st) => st === "cancelled" || st === "no_show")
  ) {
    result.push({ code: "A04", level: "caution", message: `${s.name}님 두 번 연속 취소예요. 사정을 먼저 여쭤보세요.` });
  }

  // A05 — 통증 2건 이상, 또는 절대값 초과, 또는 직전 대비 급증
  const painCancelCount = s.painEvents.filter((e) => e.cancelReason === "pain").length;
  const highPain = s.painEvents.some((e) => e.painNrs != null && e.painNrs >= settings.alertPainNrsThreshold);
  const withPain = s.painEvents.filter((e): e is { date: string; painNrs: number; cancelReason: CancelReason | null } => e.painNrs != null);
  let painJumpDetected = false;
  for (let i = 1; i < withPain.length; i++) {
    if (withPain[i].painNrs - withPain[i - 1].painNrs >= settings.alertPainJump) {
      painJumpDetected = true;
      break;
    }
  }
  if (painCancelCount >= settings.alertPainCount || highPain || painJumpDetected) {
    result.push({ code: "A05", level: "warning", message: `${s.name}님 통증 기록을 확인하세요.` });
  }

  // A06 — 잔여 회차가 정확히 기준값일 때
  if (s.remainingSessions != null && s.remainingSessions === settings.alertRemainingSessions) {
    result.push({
      code: "A06",
      level: "info",
      message: `${s.name}님 수업이 ${settings.alertRemainingSessions}회 남았어요. 리포트와 다음 4주 계획을 준비하세요.`,
    });
  }

  // A07 — 마지막 측정 후 일정 기간 경과
  if (s.daysSinceLastAssessment != null && s.daysSinceLastAssessment >= settings.alertAssessmentDueDays) {
    result.push({ code: "A07", level: "info", message: `${s.name}님 재측정 시기예요.` });
  }

  // A08 — 최근 N주 연속 개인 운동 0
  if (s.weeklyExerciseRecent.length >= settings.alertNoExerciseWeeks) {
    const lastN = s.weeklyExerciseRecent.slice(-settings.alertNoExerciseWeeks);
    if (lastN.every((c) => c === 0)) {
      result.push({ code: "A08", level: "info", message: `${s.name}님 ${settings.alertNoExerciseWeeks}주간 개인 운동 기록이 없어요.` });
    }
  }

  // A09 — 체중 공유 동의 회원만, 최근 N일 기록 없음
  if (s.bodyWeightSharingOptIn && s.daysSinceLastDailyWeight != null && s.daysSinceLastDailyWeight >= settings.alertNoWeightDays) {
    result.push({ code: "A09", level: "info", message: `${s.name}님 체중 기록이 끊겼어요. 부담인지 확인하세요.` });
  }

  // A10 — 만료 임박 + 남은 기간 안에 소화 못 할 잔여 회차
  if (s.remainingSessions != null && s.packageDaysLeft != null && s.packageDaysLeft >= 0 && s.packageDaysLeft <= settings.alertExpirySoonDays) {
    const consumableByExpiry = (s.packageDaysLeft / 7) * s.plannedSessionsPerWeek;
    if (s.remainingSessions > consumableByExpiry) {
      result.push({ code: "A10", level: "caution", message: `${s.name}님 기간 안에 남은 수업을 다 못 들을 수 있어요.` });
    }
  }

  return result;
}
