// 알림 엔진의 DB 레이어: 회원별 스냅샷을 조립해 lib/alertRules.ts(순수 함수)에 넘기고,
// 결과를 기존 Alert 행과 대조해 중복 방지·승격(A01→A02)·자동 해제 표시를 적용한다.
// 호출부: app/api/alerts/recompute/route.ts (수동 버튼 + Vercel Cron 매일 07:00)
import { prisma } from "./prisma";
import { evaluateClientAlerts, type ClientSnapshot, type AlertSettings, type PainEvent } from "./alertRules";
import { addDaysToDateStr, daysBetweenDateStr, recentWeekStarts } from "./utils";
import { usedSessionsOf } from "./packageUsage";
import type { AlertCode, ClientStatus, CancelReason } from "./types";

const NO_HISTORY_DAYS = 9999; // 측정/체중 기록이 한 번도 없을 때 "매우 오래됨"으로 간주하는 값

async function buildSnapshot(
  client: { id: number; name: string; status: string; plannedSessionsPerWeek: number; bodyWeightSharingOptIn: boolean; startDate: string | null },
  today: string,
  settings: AlertSettings
): Promise<ClientSnapshot> {
  const painWindowStart = windowStartDate(today, settings.alertPainWindowDays);
  const attendanceWindowStart = windowStartDate(today, 28);

  const [lastAttended, futureBooking, attendedIn28, recentTwo, painSchedules, latestPackage, latestAssessment, weeklyRows, lastWeight] =
    await Promise.all([
      prisma.schedule.findFirst({ where: { clientId: client.id, status: "completed" }, orderBy: { date: "desc" } }),
      prisma.schedule.findFirst({ where: { clientId: client.id, status: "scheduled", date: { gt: today } } }),
      prisma.schedule.count({ where: { clientId: client.id, status: "completed", date: { gte: attendanceWindowStart, lte: today } } }),
      prisma.schedule.findMany({
        where: { clientId: client.id, status: { in: ["completed", "cancelled", "no_show"] } },
        orderBy: [{ date: "desc" }, { id: "desc" }],
        take: 2,
      }),
      prisma.schedule.findMany({
        where: {
          clientId: client.id,
          date: { gte: painWindowStart, lte: today },
          OR: [{ painNrs: { not: null } }, { cancelReason: "pain" }],
        },
        orderBy: { date: "asc" },
      }),
      prisma.package.findFirst({ where: { clientId: client.id }, orderBy: { startDate: "desc" } }),
      prisma.assessment.findFirst({ where: { clientId: client.id }, orderBy: { date: "desc" } }),
      prisma.weeklySelfExercise.findMany({
        where: { clientId: client.id, weekStart: { in: recentWeekStarts(today, Math.max(settings.alertNoExerciseWeeks, 2)) } },
      }),
      prisma.dailyWeight.findFirst({ where: { clientId: client.id }, orderBy: { date: "desc" } }),
    ]);

  let remainingSessions: number | null = null;
  let packageDaysLeft: number | null = null;
  if (latestPackage) {
    const usedSessions = await usedSessionsOf(client.id, latestPackage.startDate, today);
    remainingSessions = latestPackage.totalSessions - usedSessions;
    packageDaysLeft = latestPackage.expiryDate ? daysBetweenDateStr(today, latestPackage.expiryDate) : null;
  }

  const weekStarts = recentWeekStarts(today, settings.alertNoExerciseWeeks);
  const weeklyMap = new Map(weeklyRows.map((r) => [r.weekStart, r.count]));
  const weeklyExerciseRecent = weekStarts.map((w) => weeklyMap.get(w) ?? 0);

  const painEvents: PainEvent[] = painSchedules.map((s) => ({
    date: s.date,
    painNrs: s.painNrs,
    cancelReason: (s.cancelReason as CancelReason | null) ?? null,
  }));

  return {
    name: client.name,
    status: client.status as ClientStatus,
    plannedSessionsPerWeek: client.plannedSessionsPerWeek,
    bodyWeightSharingOptIn: client.bodyWeightSharingOptIn,
    today,
    lastAttendedDate: lastAttended?.date ?? null,
    hasFutureBooking: !!futureBooking,
    attendedCount28d: attendedIn28,
    daysSinceRegistration: client.startDate ? daysBetweenDateStr(client.startDate, today) : null,
    recentTwoStatuses: recentTwo
      .slice()
      .reverse()
      .map((s) => s.status as "completed" | "cancelled" | "no_show"),
    painEvents,
    remainingSessions,
    packageDaysLeft,
    daysSinceLastAssessment: latestAssessment ? daysBetweenDateStr(latestAssessment.date, today) : NO_HISTORY_DAYS,
    weeklyExerciseRecent,
    daysSinceLastDailyWeight: lastWeight ? daysBetweenDateStr(lastWeight.date, today) : NO_HISTORY_DAYS,
  };
}

// "오늘 포함 최근 N일" 창의 시작일
function windowStartDate(today: string, days: number): string {
  return addDaysToDateStr(today, -(days - 1));
}

export type RecomputeResult = { created: number; promoted: number; cleared: number; checkedClients: number };

export async function recomputeAlerts(today: string, settings: AlertSettings): Promise<RecomputeResult> {
  // 스누즈 기간이 지난 알림은 다시 open으로 돌려 재평가 대상에 포함시킨다
  await prisma.alert.updateMany({
    where: { status: "snoozed", snoozedUntil: { lt: today } },
    data: { status: "open" },
  });

  const clients = await prisma.client.findMany({
    where: { status: { not: "ended" } },
    select: { id: true, name: true, status: true, plannedSessionsPerWeek: true, bodyWeightSharingOptIn: true, startDate: true },
  });

  let created = 0;
  let promoted = 0;
  let cleared = 0;

  for (const client of clients) {
    const snapshot = await buildSnapshot(client, today, settings);
    const candidates = evaluateClientAlerts(snapshot, settings);
    const candidateCodes = new Set(candidates.map((c) => c.code));

    const openOrSnoozed = await prisma.alert.findMany({
      where: { clientId: client.id, status: { in: ["open", "snoozed"] } },
    });
    const openCodes = new Map(openOrSnoozed.map((a) => [a.code as AlertCode, a]));

    // A02가 새로 떴고 A01이 열려 있으면 A01을 승격 처리
    if (candidateCodes.has("A02") && openCodes.has("A01")) {
      const a01 = openCodes.get("A01")!;
      await prisma.alert.update({
        where: { id: a01.id },
        data: { status: "done", resolutionNote: "A02로 승격", resolvedAt: new Date() },
      });
      openCodes.delete("A01");
      promoted++;
    }

    // 후보에 있는데 아직 열린/스누즈 알림이 없으면 새로 생성
    for (const candidate of candidates) {
      if (openCodes.has(candidate.code)) continue;
      await prisma.alert.create({
        data: { clientId: client.id, code: candidate.code, level: candidate.level, message: candidate.message },
      });
      created++;
    }

    // 열려 있던 알림인데 오늘은 조건이 사라졌으면 "조건 해소" 표시만 (삭제·자동 종료는 하지 않음)
    for (const [code, alert] of openCodes) {
      if (!candidateCodes.has(code) && !alert.conditionCleared) {
        await prisma.alert.update({ where: { id: alert.id }, data: { conditionCleared: true } });
        cleared++;
      }
    }
  }

  return { created, promoted, cleared, checkedClients: clients.length };
}
