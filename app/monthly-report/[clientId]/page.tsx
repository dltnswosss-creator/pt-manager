export const dynamic = "force-dynamic";

import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import {
  currentYearMonth,
  getMonthStats,
  getExerciseVolumes,
  getDayStats,
  getWeekStats,
  generateFeedback,
  suggestGoal,
  shiftYearMonth,
  type SessionEntry,
} from "@/lib/monthlyReport";
import { waistAvg } from "@/lib/fitnessCalc";
import { seoulNow, mondayOf } from "@/lib/utils";
import { BODY_PART_ORDER, BODY_PART_LABELS, type PainArea, type BodyPart } from "@/lib/types";
import MemberReportView from "@/components/MemberReportView";

export default async function MemberMonthlyReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ clientId: string }>;
  searchParams: Promise<{ ym?: string }>;
}) {
  const { clientId } = await params;
  const { ym } = await searchParams;
  const yearMonth = ym ?? currentYearMonth();
  const prevYearMonth = shiftYearMonth(yearMonth, -1);

  const client = await prisma.client.findUnique({
    where: { id: Number(clientId) },
    include: {
      sessions: {
        select: { date: true, exercises: { select: { name: true, sets: true, reps: true, weight: true, setWeights: true, unit: true, isMain: true, bodyParts: true } } },
      },
      monthlyGoals: { where: { yearMonth } },
    },
  });
  if (!client) notFound();

  const sessions: SessionEntry[] = client.sessions;
  const current = getMonthStats(sessions, yearMonth);
  const previous = getMonthStats(sessions, prevYearMonth);
  const previousOrNull = previous.sessionCount > 0 ? previous : null;

  // 오늘/이번 주/이번 달 볼륨 비교 (조회 중인 월이 이번 달일 때만 의미가 있음)
  const todayStr = seoulNow().date;
  const volumeComparison =
    yearMonth === currentYearMonth()
      ? {
          today: getDayStats(sessions, todayStr),
          week: getWeekStats(sessions, mondayOf(todayStr)),
          month: { sessionCount: current.sessionCount, totalSets: current.totalSets },
        }
      : null;
  const feedback = generateFeedback(current, previousOrNull);
  const painAreas: PainArea[] = client.painAreas ? JSON.parse(client.painAreas) : [];
  const suggestion = suggestGoal(current, previousOrNull, { exerciseLevel: client.exerciseLevel, painAreas });
  const savedGoal = client.monthlyGoals[0] ?? null;

  // 측정 기반 추세(체성분·근력·심폐·습관·몸의 느낌) — 이번 달 말일 기준 최근 데이터
  const [y, m] = yearMonth.split("-").map(Number);
  const monthStart = `${yearMonth}-01`;
  const monthEnd = `${yearMonth}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`;

  const [inBodyRecordsDesc, assessmentsDesc, monthSchedules, weeklyExercises, dailyWeightsMonth] = await Promise.all([
    prisma.inBodyRecord.findMany({ where: { clientId: client.id, date: { lte: monthEnd } }, orderBy: { date: "desc" }, take: 3 }),
    prisma.assessment.findMany({ where: { clientId: client.id, date: { lte: monthEnd } }, orderBy: { date: "desc" }, take: 2 }),
    prisma.schedule.findMany({
      where: { clientId: client.id, date: { gte: monthStart, lte: monthEnd } },
      select: { date: true, painNrs: true, fearScore: true },
      orderBy: { date: "asc" },
    }),
    prisma.weeklySelfExercise.findMany({ where: { clientId: client.id, weekStart: { gte: monthStart, lte: monthEnd } } }),
    prisma.dailyWeight.findMany({ where: { clientId: client.id, date: { gte: monthStart, lte: monthEnd } } }),
  ]);

  const bodyCompTrend = inBodyRecordsDesc
    .slice()
    .reverse()
    .map((r) => ({
      date: r.date,
      weight: r.weight,
      skeletalMuscleMass: r.skeletalMuscleMass,
      bodyFatMass: r.bodyFatMass,
      waistAvg: r.waistCm1 != null && r.waistCm2 != null ? waistAvg(r.waistCm1, r.waistCm2) : null,
    }));

  function pickAssessment(a: (typeof assessmentsDesc)[number] | undefined) {
    if (!a) return null;
    return {
      date: a.date,
      weight: inBodyRecordsDesc.find((r) => r.date === a.date)?.weight ?? null,
      gripRight1: a.gripRight1,
      gripRight2: a.gripRight2,
      gripRight3: a.gripRight3,
      gripLeft1: a.gripLeft1,
      gripLeft2: a.gripLeft2,
      gripLeft3: a.gripLeft3,
      pushupVariant: a.pushupVariant,
      pushupReps: a.pushupReps,
      wallSitLevel: a.wallSitLevel,
      wallSitSeconds: a.wallSitSeconds,
      cardioMode: a.cardioMode,
      tmSpeedKmh: a.tmSpeedKmh,
      tmHrLast15s: a.tmHrLast15s,
      tmHrMin3: a.tmHrMin3,
      stepBoxHeightCm: a.stepBoxHeightCm,
      stepCadencePerMin: a.stepCadencePerMin,
      stepRecoveryHr1min: a.stepRecoveryHr1min,
    };
  }
  const latestTest = pickAssessment(assessmentsDesc[0]);
  const previousTest = pickAssessment(assessmentsDesc[1]);

  const monthlyAttendanceRate =
    client.plannedSessionsPerWeek > 0 && current.weeksInMonth > 0
      ? Math.min(1, current.sessionCount / (client.plannedSessionsPerWeek * current.weeksInMonth))
      : null;
  const weeklyExerciseWeeksLogged = weeklyExercises.length;
  const weeklyExerciseTotalCount = weeklyExercises.reduce((sum, w) => sum + w.count, 0);
  const dailyWeightDaysLogged = dailyWeightsMonth.length;
  const painFearSeries = monthSchedules.filter((s) => s.painNrs != null || s.fearScore != null);

  const exerciseSummary = Array.from(current.exercises.entries())
    .map(([name, s]) => ({ name, totalSets: s.totalSets, maxWeight: s.maxWeight, maxReps: s.maxReps, unit: s.unit }))
    .sort((a, b) => b.totalSets - a.totalSets);

  const bodyPartVolume = BODY_PART_ORDER
    .map((part) => ({ part, label: BODY_PART_LABELS[part as BodyPart], totalSets: current.bodyPartVolume.get(part) ?? 0 }))
    .filter((p) => p.totalSets > 0)
    .sort((a, b) => b.totalSets - a.totalSets);

  return (
    <MemberReportView
      yearMonth={yearMonth}
      clientId={client.id}
      clientName={client.name}
      sessionCount={current.sessionCount}
      avgSetsPerSession={current.avgSetsPerSession}
      volumeComparison={volumeComparison}
      exerciseSummary={exerciseSummary}
      bodyPartVolume={bodyPartVolume}
      totalVolume={current.totalVolumeKg}
      previousTotalVolume={previousOrNull?.totalVolumeKg ?? null}
      exerciseVolumes={getExerciseVolumes(current, previousOrNull)}
      feedback={feedback}
      suggestion={suggestion}
      savedGoal={savedGoal ? JSON.parse(JSON.stringify(savedGoal)) : null}
      sex={client.gender === "female" ? "female" : "male"}
      birthDate={client.birthDate}
      dominantHand={client.dominantHand === "left" ? "left" : "right"}
      medicationAffectsHR={client.medicationAffectsHR}
      bodyCompTrend={bodyCompTrend}
      latestTest={latestTest}
      previousTest={previousTest}
      monthlyAttendanceRate={monthlyAttendanceRate}
      weeklyExerciseWeeksLogged={weeklyExerciseWeeksLogged}
      weeklyExerciseTotalCount={weeklyExerciseTotalCount}
      weeksInMonth={current.weeksInMonth}
      dailyWeightDaysLogged={dailyWeightDaysLogged}
      painFearSeries={painFearSeries}
    />
  );
}
