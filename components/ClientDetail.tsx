"use client";

import { Fragment, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  getMenstrualPhase, PHASE_LABELS, PHASE_COLORS, PHASE_GUIDE,
  EXERCISE_LEVEL_LABELS, PAIN_INTENSITY_LABELS, PAIN_INTENSITY_COLORS,
  BODY_PART_LABELS, BODY_PART_ORDER, COMMON_EXERCISES, type PainArea, type MenstrualPhase, type BodyPart,
  CARDIO_MODE_LABELS, type CardioMode,
} from "@/lib/types";
import type { QuickExerciseInput } from "@/lib/quickInput";
import { calcAge, formatDate } from "@/lib/utils";
import { cn } from "@/lib/utils";
import { ChevronLeft, Edit, Trash2, Plus, ChevronDown, ChevronUp, Pencil, TrendingUp, Mic, ClipboardList, Lock, Image as ImageIcon } from "lucide-react";
import NoteText from "@/components/NoteText";
import { formatWeight } from "@/lib/setReps";
import SessionExportButton from "@/components/SessionExportButton";
import NotionShareButton from "@/components/NotionShareButton";
import ExerciseVideoUpload from "@/components/ExerciseVideoUpload";
import ProgressTrendChart from "@/components/ProgressTrendChart";
import InBodyPanel from "@/components/InBodyPanel";
import WorkoutPlanPanel from "@/components/WorkoutPlanPanel";
import TrialReportExportModal from "@/components/trial-report/TrialReportExportModal";
import type { TrialReportData } from "@/components/trial-report/TrialReportPages";
import { REPORT_KIND_META, normalizeTrialReportContent, toReportKind } from "@/lib/trialReport";
import FitnessTestResultModal from "@/components/assessment/FitnessTestResultModal";
import { buildFitnessReportItems, type FitnessReportItem } from "@/lib/fitnessReport";
import { calcAgeAtDate } from "@/lib/fitnessCalc";
import PackagePanel from "@/components/PackagePanel";
import ConsentPanel from "@/components/ConsentPanel";
import HabitPanel from "@/components/HabitPanel";

type Exercise = { id: number; name: string; sets: number | null; reps: string | null; weight: number | null; setWeights?: string | null; unit: string; memo: string | null; bodyParts: string[]; videoUrls: string[] };
type Session = { id: number; date: string; sessionType: string; duration: number | null; memo: string | null; trainerNote?: string | null; notionUrl: string | null; exercises: Exercise[] };
type MenstrualCycle = { lastStartDate: string; cycleLength: number; periodLength: number; memo: string | null } | null;
type InBodyRecord = {
  id: number; date: string; weight: number | null; skeletalMuscleMass: number | null; bodyFatMass: number | null;
  bodyFatPercent: number | null; bmr: number | null; waistCm1?: number | null; waistCm2?: number | null;
};
type WorkoutPlan = { id: number; date: string; exercises: QuickExerciseInput[] };
type ReportItem = { id: number; name: string; date: string; kind: string; content: unknown };
type FitnessTest = {
  id: number; date: string; cardioMode: string | null; pushupVariant: string | null; pushupReps: number | null;
  restingSbp: number | null; restingDbp: number | null;
  gripRight1: number | null; gripRight2: number | null; gripRight3: number | null;
  gripLeft1: number | null; gripLeft2: number | null; gripLeft3: number | null;
  wallSitLevel: string | null; wallSitSeconds: number | null;
  tmSpeedKmh: number | null; tmHrLast15s: number | null; tmHrMin3: number | null;
  stepRecoveryHr1min: number | null;
};
type PackageItem = { id: number; totalSessions: number; startDate: string; expiryDate: string | null; memo: string | null; usedSessions: number };
type ConsentItem = { type: string; agreed: boolean; agreedAt: string };
type Client = {
  id: number; name: string; gender: string; birthDate: string | null; phone: string | null; email: string | null;
  job: string | null; startDate: string | null; goal: string | null; exerciseLevel: string | null;
  exerciseHistory: string | null; medicalHistory: string | null; painAreas: string | null; medications: string | null;
  mealCount: number | null; mealPattern: string | null; sleepHours: number | null; memo: string | null;
  dominantHand: string; medicationAffectsHR: boolean;
  sessions: Session[]; menstrualCycle: MenstrualCycle; inBodyRecords: InBodyRecord[]; workoutPlans: WorkoutPlan[];
  trialReports: ReportItem[];
  assessments: FitnessTest[]; packages: PackageItem[]; consents: ConsentItem[];
  weeklySelfExercises: { weekStart: string; count: number }[];
  dailyWeights: { id: number; date: string; weightKg: number }[];
};

export default function ClientDetail({ client, bpLimits, initialTab }: { client: Client; bpLimits: { sbp: number; dbp: number }; initialTab?: string }) {
  const router = useRouter();

  const exerciseHistory = useMemo(() => {
    const map = new Map<string, { date: string; weight: number; unit: string }[]>();
    const partsMap = new Map<string, Set<string>>();
    const sortedSessions = [...client.sessions].sort((a, b) => a.date.localeCompare(b.date));
    for (const s of sortedSessions) {
      for (const e of s.exercises) {
        if (e.weight == null) continue;
        const arr = map.get(e.name) ?? [];
        arr.push({ date: s.date, weight: e.weight, unit: e.unit });
        map.set(e.name, arr);
        const parts = partsMap.get(e.name) ?? new Set<string>();
        for (const p of e.bodyParts) parts.add(p);
        partsMap.set(e.name, parts);
      }
    }
    return Array.from(map.entries())
      .filter(([, points]) => points.length >= 2)
      .map(([name, points]) => ({ name, points, bodyParts: Array.from(partsMap.get(name) ?? []) as BodyPart[] }))
      .sort((a, b) => b.points.length - a.points.length);
  }, [client.sessions]);

  const knownExercises = useMemo(
    () => [...new Set([...exerciseHistory.map((h) => h.name), ...COMMON_EXERCISES])],
    [exerciseHistory]
  );

  const BIG3_KEYWORDS = ["스쿼트", "데드리프트", "벤치프레스"];
  const isBig3 = (name: string) => BIG3_KEYWORDS.some((k) => name.includes(k));

  const availableParts = useMemo(() => {
    const set = new Set<BodyPart>();
    exerciseHistory.forEach((h) => h.bodyParts.forEach((p) => set.add(p)));
    return BODY_PART_ORDER.filter((p) => set.has(p));
  }, [exerciseHistory]);
  const hasBig3 = useMemo(() => exerciseHistory.some((h) => isBig3(h.name)), [exerciseHistory]);
  const progressFilters = ["전체", ...(hasBig3 ? ["3대 운동"] : []), ...availableParts];
  const [progressFilter, setProgressFilter] = useState("전체");
  const filteredExerciseHistory = useMemo(() => {
    if (progressFilter === "전체") return exerciseHistory;
    if (progressFilter === "3대 운동") return exerciseHistory.filter((h) => isBig3(h.name));
    return exerciseHistory.filter((h) => h.bodyParts.includes(progressFilter as BodyPart));
  }, [exerciseHistory, progressFilter]);
  const [selectedExercise, setSelectedExercise] = useState<string | null>(null);
  const activeExercise = filteredExerciseHistory.find((h) => h.name === selectedExercise) ?? filteredExerciseHistory[0] ?? null;

  const exerciseDelta = (points: { weight: number; unit: string }[]) => ({
    delta: Math.round((points[points.length - 1].weight - points[0].weight) * 10) / 10,
    unit: points[points.length - 1].unit,
  });

  const tabs = [
    "인적사항", "수업 기록",
    ...(exerciseHistory.length > 0 ? ["진행 추이"] : []),
    "인바디", "체력측정", "평가",
    ...(client.gender === "female" ? ["생리주기"] : []),
  ];
  const [tab, setTab] = useState(initialTab && tabs.includes(initialTab) ? initialTab : tabs[0]);
  const [exportingReport, setExportingReport] = useState<TrialReportData | null>(null);
  const [cycleForm, setCycleForm] = useState({
    lastStartDate: client.menstrualCycle?.lastStartDate ?? "",
    cycleLength: client.menstrualCycle?.cycleLength ?? 28,
    periodLength: client.menstrualCycle?.periodLength ?? 5,
    memo: client.menstrualCycle?.memo ?? "",
  });
  const [cycleLoading, setCycleLoading] = useState(false);
  const [expandedSession, setExpandedSession] = useState<number | null>(null);

  const painAreas: PainArea[] = client.painAreas ? JSON.parse(client.painAreas) : [];

  const phase: MenstrualPhase | null = client.menstrualCycle
    ? getMenstrualPhase(client.menstrualCycle.lastStartDate, client.menstrualCycle.cycleLength, client.menstrualCycle.periodLength)
    : null;

  const handleDelete = async () => {
    if (!confirm(`${client.name} 회원을 삭제하시겠습니까?`)) return;
    await fetch(`/api/clients/${client.id}`, { method: "DELETE" });
    router.push("/clients");
    router.refresh();
  };

  const saveCycle = async () => {
    setCycleLoading(true);
    await fetch(`/api/clients/${client.id}/menstrual`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cycleForm),
    });
    setCycleLoading(false);
    router.refresh();
  };

  const deleteSession = async (sessionId: number) => {
    if (!confirm("이 수업 기록을 삭제하시겠습니까?")) return;
    await fetch(`/api/sessions/${sessionId}`, { method: "DELETE" });
    router.refresh();
  };

  const deleteReport = async (reportId: number) => {
    if (!confirm("이 평가 리포트를 삭제하시겠습니까?")) return;
    await fetch(`/api/trial-reports/${reportId}`, { method: "DELETE" });
    router.refresh();
  };

  const deleteFitnessTest = async (testId: number) => {
    if (!confirm("이 체력측정 기록을 삭제하시겠습니까? (인바디 기록은 남습니다)")) return;
    await fetch(`/api/fitness-tests/${testId}`, { method: "DELETE" });
    router.refresh();
  };

  const [fitnessReportFor, setFitnessReportFor] = useState<FitnessTest | null>(null);
  const fitnessReportItems: FitnessReportItem[] | null = fitnessReportFor
    ? buildFitnessReportItems({
        sex: client.gender === "female" ? "female" : "male",
        age: client.birthDate ? calcAgeAtDate(client.birthDate, fitnessReportFor.date) : null,
        dominantHand: client.dominantHand === "left" ? "left" : "right",
        medicationAffectsHR: client.medicationAffectsHR,
        bpLimits,
        weightKg: client.inBodyRecords.find((r) => r.date === fitnessReportFor.date)?.weight ?? null,
        waistCm1: client.inBodyRecords.find((r) => r.date === fitnessReportFor.date)?.waistCm1 ?? null,
        waistCm2: client.inBodyRecords.find((r) => r.date === fitnessReportFor.date)?.waistCm2 ?? null,
        restingSbp: fitnessReportFor.restingSbp,
        restingDbp: fitnessReportFor.restingDbp,
        gripRight1: fitnessReportFor.gripRight1,
        gripRight2: fitnessReportFor.gripRight2,
        gripRight3: fitnessReportFor.gripRight3,
        gripLeft1: fitnessReportFor.gripLeft1,
        gripLeft2: fitnessReportFor.gripLeft2,
        gripLeft3: fitnessReportFor.gripLeft3,
        pushupVariant: fitnessReportFor.pushupVariant,
        pushupReps: fitnessReportFor.pushupReps,
        wallSitLevel: fitnessReportFor.wallSitLevel,
        wallSitSeconds: fitnessReportFor.wallSitSeconds,
        cardioMode: fitnessReportFor.cardioMode,
        tmSpeedKmh: fitnessReportFor.tmSpeedKmh,
        tmHrLast15s: fitnessReportFor.tmHrLast15s,
        tmHrMin3: fitnessReportFor.tmHrMin3,
        stepRecoveryHr1min: fitnessReportFor.stepRecoveryHr1min,
      })
    : null;

  return (
    <div className="max-w-4xl mx-auto px-5 pb-28 lg:pb-10 space-y-5">
      {/* 상단 바 */}
      <header className="sticky top-0 z-10 -mx-5 bg-white h-14 px-2 flex items-center justify-between">
        <Link href="/clients" aria-label="회원 목록" className="w-11 h-11 flex items-center justify-center text-gray-900">
          <ChevronLeft size={26} strokeWidth={2} />
        </Link>
        <div className="flex items-center">
          <Link href={`/clients/${client.id}/edit`} aria-label="회원 정보 수정" title="수정" className="press w-11 h-11 flex items-center justify-center text-gray-700">
            <Edit size={21} strokeWidth={2} />
          </Link>
          <button onClick={handleDelete} aria-label="회원 삭제" title="삭제" className="press w-11 h-11 flex items-center justify-center text-gray-500">
            <Trash2 size={21} strokeWidth={2} />
          </button>
        </div>
      </header>

      <div className="space-y-1.5">
        <div className="flex items-center gap-2">
          <h1 className="text-[28px] leading-snug font-bold text-gray-900 truncate">{client.name} 님</h1>
          {phase && (
            <span className={`text-[13px] px-2.5 py-1 rounded-full font-medium shrink-0 ${PHASE_COLORS[phase]}`}>
              {PHASE_LABELS[phase]}
            </span>
          )}
        </div>
        <p className="text-[15px] text-gray-500 break-keep">
          {client.gender === "female" ? "여성" : "남성"}
          {client.birthDate && ` · ${calcAge(client.birthDate)}세`}
          {client.job && ` · ${client.job}`}
          {client.startDate && ` · ${formatDate(client.startDate)}부터`}
        </p>
      </div>

      {/* 바로가기 */}
      <div className="grid grid-cols-3 gap-2">
        <Link href={`/sessions/record?clientId=${client.id}`} className="press rounded-2xl bg-gray-50 py-3.5 flex flex-col items-center gap-2 text-[13px] font-medium text-gray-700">
          <span className="w-10 h-10 rounded-full bg-indigo-50 flex items-center justify-center text-indigo-600"><Mic size={20} strokeWidth={2} /></span>
          수업 기록
        </Link>
        <button type="button" onClick={() => setTab("인바디")} className="press rounded-2xl bg-gray-50 py-3.5 flex flex-col items-center gap-2 text-[13px] font-medium text-gray-700">
          <span className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center text-gray-700"><ClipboardList size={20} strokeWidth={2} /></span>
          인바디
        </button>
        <Link href={`/monthly-report/${client.id}`} className="press rounded-2xl bg-gray-50 py-3.5 flex flex-col items-center gap-2 text-[13px] font-medium text-gray-700">
          <span className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center text-gray-700"><TrendingUp size={20} strokeWidth={2} /></span>
          리포트
        </Link>
      </div>

      {/* 탭 */}
      <div role="tablist" className="flex gap-5 border-b border-gray-100 overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cn(
              "py-2.5 text-[17px] whitespace-nowrap border-b-2 -mb-px transition-colors",
              tab === t ? "border-gray-900 text-gray-900 font-bold" : "border-transparent text-gray-500 font-medium"
            )}
          >
            {t === "인적사항" ? "정보" : t === "수업 기록" ? "수업" : t}
          </button>
        ))}
      </div>

      {/* 인적사항 탭 */}
      {tab === "인적사항" && (
        <div className="flex flex-col gap-5 lg:grid lg:grid-cols-2">
          <InfoCard title="기본 정보">
            <InfoRow label="이름" value={client.name} />
            <InfoRow label="성별" value={client.gender === "female" ? "여성" : "남성"} />
            <InfoRow label="생년월일" value={client.birthDate ? `${client.birthDate} (${calcAge(client.birthDate)}세)` : "-"} />
            <InfoRow label="연락처" value={client.phone} />
            <InfoRow label="직업" value={client.job} />
            <InfoRow label="PT 시작일" value={client.startDate ? formatDate(client.startDate) : null} />
            <InfoRow label="목표" value={client.goal} />
          </InfoCard>

          <InfoCard title="운동 경험">
            <InfoRow label="레벨" value={client.exerciseLevel ? EXERCISE_LEVEL_LABELS[client.exerciseLevel] : null} />
            <InfoRow label="경력" value={client.exerciseHistory} multiline />
          </InfoCard>

          <InfoCard title="병력 / 통증">
            <InfoRow label="병력" value={client.medicalHistory} multiline />
            <InfoRow label="복용 약물" value={client.medications} />
            {painAreas.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-gray-500">통증 부위</p>
                <div className="flex flex-wrap gap-1.5">
                  {painAreas.map((p, i) => (
                    <span key={i} className={cn("text-xs px-2.5 py-1 rounded-full border", PAIN_INTENSITY_COLORS[p.intensity])}>
                      {p.area} · {PAIN_INTENSITY_LABELS[p.intensity]}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </InfoCard>

          <InfoCard title="생활 습관">
            <InfoRow label="식사 횟수" value={client.mealCount ? `하루 ${client.mealCount}회` : null} />
            <InfoRow label="수면 시간" value={client.sleepHours ? `${client.sleepHours}시간` : null} />
            <InfoRow label="식사 패턴" value={client.mealPattern} multiline />
          </InfoCard>

          <PackagePanel clientId={client.id} packages={client.packages} />
          <HabitPanel
            clientId={client.id}
            weeklyExercise={client.weeklySelfExercises}
            dailyWeights={client.dailyWeights}
            sensitiveHealthAgreed={client.consents.some((c) => c.type === "sensitive_health" && c.agreed)}
          />
          <ConsentPanel clientId={client.id} consents={client.consents} />

          {client.memo && (
            <div className="lg:col-span-2">
              <InfoCard title="메모">
                <p className="text-sm text-gray-700 whitespace-pre-wrap">{client.memo}</p>
              </InfoCard>
            </div>
          )}
        </div>
      )}

      {/* 수업 기록 탭 */}
      {tab === "수업 기록" && (
        <div className="space-y-4">
          <WorkoutPlanPanel clientId={client.id} plans={client.workoutPlans} knownExercises={knownExercises} />

          <div className="flex justify-end">
            <Link
              href={`/sessions/new?clientId=${client.id}`}
              className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors"
            >
              <Plus size={16} />
              수업 기록 추가
            </Link>
          </div>

          {client.sessions.length === 0 ? (
            <div className="bg-gray-50 rounded-2xl p-12 text-center">
              <p className="text-gray-400">수업 기록이 없습니다.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {client.sessions.map((s) => (
                <div key={s.id} className="bg-gray-50 rounded-2xl overflow-hidden">
                  <div
                    className="px-4 py-3 cursor-pointer hover:bg-gray-100 transition-colors"
                    onClick={() => setExpandedSession(expandedSession === s.id ? null : s.id)}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-sm font-semibold text-gray-900 shrink-0">{formatDate(s.date)}</span>
                        <span className={cn(
                          "text-xs px-2 py-0.5 rounded-full shrink-0",
                          s.sessionType === "individual" ? "bg-indigo-50 text-indigo-600" : "bg-violet-50 text-violet-600"
                        )}>
                          {s.sessionType === "individual" ? "1:1" : "그룹"}
                        </span>
                        {s.duration && <span className="text-xs text-gray-400 shrink-0">{s.duration}분</span>}
                      </div>
                      {expandedSession === s.id ? <ChevronUp size={16} className="text-gray-400 shrink-0" /> : <ChevronDown size={16} className="text-gray-400 shrink-0" />}
                    </div>
                    <div className="flex items-center justify-between mt-2">
                      <span className="text-xs text-gray-400">{s.exercises.length}개 운동</span>
                      <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                        <SessionExportButton session={s} clientName={client.name} />
                        <NotionShareButton sessionId={s.id} existingUrl={s.notionUrl} />
                        <Link
                          href={`/sessions/${s.id}/edit`}
                          onClick={(e) => e.stopPropagation()}
                          className="p-1.5 hover:text-indigo-600 text-gray-300 transition-colors"
                        >
                          <Pencil size={14} />
                        </Link>
                        <button
                          onClick={(e) => { e.stopPropagation(); deleteSession(s.id); }}
                          className="p-1.5 hover:text-red-500 text-gray-300 transition-colors"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>

                  {expandedSession === s.id && (
                    <div className="border-t border-gray-100 px-5 py-4 space-y-3">
                      {s.exercises.length > 0 && (
                        <div className="overflow-x-auto">
                          <table className="w-full text-sm">
                            <thead>
                              <tr className="text-xs text-gray-400">
                                <th className="text-left pb-2 pr-2 font-medium w-6">#</th>
                                <th className="text-left pb-2 pr-3 font-medium whitespace-nowrap">운동명</th>
                                <th className="text-left pb-2 pr-3 font-medium whitespace-nowrap">세트</th>
                                <th className="text-left pb-2 pr-3 font-medium whitespace-nowrap">횟수</th>
                                <th className="text-left pb-2 pr-3 font-medium whitespace-nowrap">중량</th>
                                <th className="text-left pb-2 font-medium whitespace-nowrap">메모</th>
                              </tr>
                            </thead>
                            <tbody>
                              {s.exercises.map((e, i) => (
                                <Fragment key={e.id}>
                                  <tr className="border-t border-gray-50">
                                    <td className="py-1.5 pr-2 text-gray-400 text-xs">{i + 1}</td>
                                    <td className="py-1.5 pr-3 font-medium text-gray-900 whitespace-nowrap">
                                      {e.name}
                                      {e.bodyParts.length > 0 && (
                                        <span className="ml-1.5 inline-flex gap-1">
                                          {e.bodyParts.map((p) => (
                                            <span key={p} className="text-[10px] font-normal px-1.5 py-0.5 rounded-full bg-indigo-50 text-indigo-500 whitespace-nowrap">
                                              {BODY_PART_LABELS[p as BodyPart] ?? p}
                                            </span>
                                          ))}
                                        </span>
                                      )}
                                    </td>
                                    <td className="py-1.5 pr-3 text-gray-600 whitespace-nowrap">{e.sets ?? "-"}</td>
                                    <td className="py-1.5 pr-3 text-gray-600 whitespace-nowrap">{e.reps ?? "-"}</td>
                                    <td className="py-1.5 pr-3 text-gray-600 whitespace-nowrap">{formatWeight(e) || "-"}</td>
                                    <td className="py-1.5 text-gray-500 text-xs min-w-[8rem] break-keep">{e.memo ?? ""}</td>
                                  </tr>
                                  <tr className="border-t-0">
                                    <td />
                                    <td colSpan={5} className="pb-2">
                                      <ExerciseVideoUpload exerciseId={e.id} initialVideoUrls={e.videoUrls ?? []} />
                                    </td>
                                  </tr>
                                </Fragment>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                      {s.trainerNote && (
                        <div className="bg-white rounded-xl px-4 py-3 space-y-0.5">
                          <p className="flex items-center gap-1 text-xs font-semibold text-gray-500 mb-1">
                            <Lock size={12} strokeWidth={2} /> 트레이너 메모
                          </p>
                          <NoteText text={s.trainerNote} size="sm" />
                        </div>
                      )}
                      {s.memo && (
                        <div className="bg-white rounded-xl px-4 py-3 space-y-0.5">
                          <p className="text-xs font-semibold text-gray-500 mb-1">회원 피드백</p>
                          <NoteText text={s.memo} size="sm" />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 진행 추이 탭 */}
      {tab === "진행 추이" && (
        <div className="space-y-4">
          {progressFilters.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {progressFilters.map((f) => (
                <button
                  key={f}
                  onClick={() => setProgressFilter(f)}
                  className={cn(
                    "shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition-colors",
                    progressFilter === f ? "bg-indigo-600 text-white" : "bg-gray-100 text-gray-500 hover:bg-gray-200"
                  )}
                >
                  {f === "전체" || f === "3대 운동" ? f : BODY_PART_LABELS[f as BodyPart]}
                </button>
              ))}
            </div>
          )}

          {filteredExerciseHistory.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-8">해당 부위 기록이 없어요</p>
          ) : (
            <>
              {activeExercise && (
                <div className="bg-gray-50 rounded-2xl p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <TrendingUp size={16} className="text-indigo-500" />
                      <p className="text-base font-semibold text-gray-900">{activeExercise.name}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {(() => {
                        const { delta, unit } = exerciseDelta(activeExercise.points);
                        return (
                          <span
                            className={cn("text-xs font-semibold px-1.5 py-0.5 rounded-full", {
                              "bg-emerald-50 text-emerald-600": delta > 0,
                              "bg-rose-50 text-rose-500": delta < 0,
                              "bg-gray-50 text-gray-400": delta === 0,
                            })}
                          >
                            {delta > 0 ? "+" : ""}{delta}{unit}
                          </span>
                        );
                      })()}
                      <span className="text-xs text-gray-400">{activeExercise.points.length}회 기록</span>
                    </div>
                  </div>
                  <ProgressTrendChart points={activeExercise.points} />
                </div>
              )}

              <div className="bg-gray-50 rounded-2xl overflow-hidden divide-y divide-gray-50">
                {filteredExerciseHistory.map(({ name, points }) => {
                  const { delta, unit } = exerciseDelta(points);
                  const active = name === activeExercise?.name;
                  return (
                    <button
                      key={name}
                      onClick={() => setSelectedExercise(name)}
                      className={cn(
                        "w-full flex items-center justify-between gap-2 px-4 py-3 text-left transition-colors",
                        active ? "bg-indigo-50" : "hover:bg-gray-100"
                      )}
                    >
                      <span className={cn("text-sm font-medium truncate", active ? "text-indigo-700" : "text-gray-700")}>{name}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={cn("text-xs font-semibold px-1.5 py-0.5 rounded-full", {
                            "bg-emerald-50 text-emerald-600": delta > 0,
                            "bg-rose-50 text-rose-500": delta < 0,
                            "bg-gray-50 text-gray-400": delta === 0,
                          })}
                        >
                          {delta > 0 ? "+" : ""}{delta}{unit}
                        </span>
                        <span className="text-xs text-gray-400">{points.length}회</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* 인바디 탭 */}
      {tab === "인바디" && (
        <InBodyPanel clientId={client.id} records={client.inBodyRecords} />
      )}

      {/* 체력측정 탭 */}
      {tab === "체력측정" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Link
              href={`/clients/${client.id}/fitness-test/new`}
              className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors"
            >
              <Plus size={16} />
              새 측정
            </Link>
          </div>

          {client.assessments.length === 0 ? (
            <div className="bg-gray-50 rounded-2xl p-12 text-center">
              <p className="text-gray-400">체력측정 기록이 없습니다. 4주 간격으로 기록해 보세요.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {client.assessments.map((t) => (
                <div key={t.id} className="bg-gray-50 rounded-2xl px-4 py-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-gray-900">{formatDate(t.date)}</p>
                    <p className="text-xs text-gray-500">
                      {t.cardioMode ? CARDIO_MODE_LABELS[t.cardioMode as CardioMode] : "심폐 미측정"}
                      {t.pushupReps != null && ` · 푸쉬업 ${t.pushupReps}회`}
                    </p>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button onClick={() => setFitnessReportFor(t)} className="p-1.5 hover:text-indigo-600 text-gray-300 transition-colors" title="결과 리포트">
                      <ImageIcon size={14} />
                    </button>
                    <Link href={`/clients/${client.id}/fitness-test/${t.id}/edit`} className="p-1.5 hover:text-indigo-600 text-gray-300 transition-colors">
                      <Pencil size={14} />
                    </Link>
                    <button onClick={() => deleteFitnessTest(t.id)} className="p-1.5 hover:text-red-500 text-gray-300 transition-colors">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {fitnessReportFor && fitnessReportItems && (
            <FitnessTestResultModal
              clientName={client.name}
              date={formatDate(fitnessReportFor.date)}
              items={fitnessReportItems}
              onClose={() => setFitnessReportFor(null)}
            />
          )}
        </div>
      )}

      {/* 평가 탭 */}
      {tab === "평가" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Link
              href={`/trial-reports/new?clientId=${client.id}`}
              className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors"
            >
              <Plus size={16} />
              새 평가 작성
            </Link>
          </div>

          {client.trialReports.length === 0 ? (
            <div className="bg-gray-50 rounded-2xl p-12 text-center">
              <p className="text-gray-400">평가 리포트가 없습니다.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {client.trialReports.map((r) => {
                const kind = toReportKind(r.kind);
                const content = normalizeTrialReportContent(r.content);
                return (
                  <div key={r.id} className="bg-gray-50 rounded-2xl px-4 py-3 flex items-center justify-between gap-2">
                    <Link href={`/trial-reports/${r.id}/edit`} className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-gray-900">
                        {formatDate(r.date)}
                        <span className={cn("ml-2 text-xs px-2 py-0.5 rounded-full", kind === "trial" ? "bg-amber-50 text-amber-700" : "bg-indigo-50 text-indigo-600")}>
                          {REPORT_KIND_META[kind].short}
                        </span>
                      </p>
                      {content.goal && <p className="text-xs text-gray-500 truncate">{content.goal}</p>}
                    </Link>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button onClick={() => setExportingReport({ name: client.name, date: r.date, kind, content })} className="p-1.5 hover:text-indigo-600 text-gray-300 transition-colors" title="리포트 이미지">
                        <ImageIcon size={14} />
                      </button>
                      <Link href={`/trial-reports/${r.id}/edit`} className="p-1.5 hover:text-indigo-600 text-gray-300 transition-colors">
                        <Pencil size={14} />
                      </Link>
                      <button onClick={() => deleteReport(r.id)} className="p-1.5 hover:text-red-500 text-gray-300 transition-colors">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {exportingReport && <TrialReportExportModal data={exportingReport} onClose={() => setExportingReport(null)} />}
        </div>
      )}

      {/* 생리주기 탭 */}
      {tab === "생리주기" && (
        <div className="flex flex-col gap-5 lg:grid lg:grid-cols-2">
          {phase && (
            <div className={cn("lg:col-span-2 rounded-xl p-5 space-y-3", {
              "bg-rose-50": phase === "menstrual",
              "bg-emerald-50": phase === "follicular",
              "bg-violet-50": phase === "ovulation",
              "bg-amber-50": phase === "luteal",
            })}>
              <div className="flex items-center gap-3">
                <span className={`text-sm font-semibold px-3 py-1 rounded-full ${PHASE_COLORS[phase]}`}>현재: {PHASE_LABELS[phase]}</span>
                <span className="text-sm font-semibold text-gray-700">{PHASE_GUIDE[phase].title}</span>
              </div>
              <ul className="grid grid-cols-2 gap-1.5">
                {PHASE_GUIDE[phase].tips.map((tip) => (
                  <li key={tip} className="flex items-center gap-2 text-sm text-gray-700">
                    <span className="w-1.5 h-1.5 rounded-full bg-gray-400 shrink-0" />
                    {tip}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="lg:col-span-2 bg-gray-50 rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-gray-700">생리주기 설정</h3>
            <div className="grid grid-cols-1 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-gray-500">마지막 생리 시작일</label>
                <input
                  type="date"
                  value={cycleForm.lastStartDate}
                  onChange={(e) => setCycleForm((f) => ({ ...f, lastStartDate: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-gray-500">생리 주기 (일): {cycleForm.cycleLength}일</label>
                <input type="range" min={21} max={40} value={cycleForm.cycleLength}
                  onChange={(e) => setCycleForm((f) => ({ ...f, cycleLength: Number(e.target.value) }))}
                  className="w-full accent-indigo-600 mt-2" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-gray-500">생리 기간 (일): {cycleForm.periodLength}일</label>
                <input type="range" min={2} max={10} value={cycleForm.periodLength}
                  onChange={(e) => setCycleForm((f) => ({ ...f, periodLength: Number(e.target.value) }))}
                  className="w-full accent-indigo-600 mt-2" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-gray-500">메모</label>
                <input
                  value={cycleForm.memo}
                  onChange={(e) => setCycleForm((f) => ({ ...f, memo: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="특이사항"
                />
              </div>
            </div>
            <button
              onClick={saveCycle}
              disabled={cycleLoading || !cycleForm.lastStartDate}
              className="w-full py-2.5 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 transition-colors"
            >
              {cycleLoading ? "저장 중..." : "저장"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function InfoCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-gray-50 rounded-2xl p-5 space-y-3">
      <h4 className="text-sm font-semibold text-gray-700">{title}</h4>
      {children}
    </div>
  );
}

function InfoRow({ label, value, multiline }: { label: string; value: string | number | null | undefined; multiline?: boolean }) {
  if (!value && value !== 0) return null;
  return (
    <div className="space-y-0.5">
      <p className="text-xs font-medium text-gray-400">{label}</p>
      <p className={cn("text-sm text-gray-800", multiline ? "whitespace-pre-wrap" : "")}>{value}</p>
    </div>
  );
}
