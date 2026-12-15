import {
  calcAgeAtDate,
  gripDominantAvg,
  gripDominantMax,
  gripZ,
  gripZLabel,
  relativeGripPct,
  relativeGripGrade,
  pushupGradeEligible,
  pushupGrade,
  ebbelingEligible,
  ebbelingVO2max,
  vo2maxGrade,
  stepRecoveryHrChange,
} from "@/lib/fitnessCalc";
import { PUSHUP_BAND_LABELS_KO } from "@/lib/norms";
import {
  WALL_SIT_LEVEL_LABELS,
  CARDIO_MODE_LABELS,
  GRIP_Z_LABEL_KO,
  GRADE_LABEL_KO,
  type WallSitLevel,
  type CardioMode,
} from "@/lib/types";

type Sex = "male" | "female";

export type BodyCompPoint = {
  date: string;
  weight: number | null;
  skeletalMuscleMass: number | null;
  bodyFatMass: number | null;
  waistAvg: number | null;
};

export type AssessmentLite = {
  date: string;
  weight: number | null;
  gripRight1: number | null;
  gripRight2: number | null;
  gripRight3: number | null;
  gripLeft1: number | null;
  gripLeft2: number | null;
  gripLeft3: number | null;
  pushupVariant: string | null;
  pushupReps: number | null;
  wallSitLevel: string | null;
  wallSitSeconds: number | null;
  cardioMode: string | null;
  tmSpeedKmh: number | null;
  tmHrLast15s: number | null;
  tmHrMin3: number | null;
  stepBoxHeightCm: number | null;
  stepCadencePerMin: number | null;
  stepRecoveryHr1min: number | null;
};

export type PainFearPoint = { date: string; painNrs: number | null; fearScore: number | null };

type Props = {
  sex: Sex;
  birthDate: string | null;
  dominantHand: "left" | "right";
  medicationAffectsHR: boolean;
  bodyCompTrend: BodyCompPoint[];
  latestTest: AssessmentLite | null;
  previousTest: AssessmentLite | null;
  monthlyAttendanceRate: number | null;
  weeklyExerciseWeeksLogged: number;
  weeklyExerciseTotalCount: number;
  weeksInMonth: number;
  dailyWeightDaysLogged: number;
  painFearSeries: PainFearPoint[];
};

function fmtDate(d: string) {
  const [, m, day] = d.split("-");
  return `${Number(m)}/${Number(day)}`;
}

function diffNote(curr: number | null, prev: number | null, unit: string, digits = 1) {
  if (curr == null || prev == null) return null;
  const d = Math.round((curr - prev) * 10 ** digits) / 10 ** digits;
  if (d === 0) return "지난 회차와 동일";
  return `지난 회차 대비 ${d > 0 ? "+" : ""}${d}${unit}`;
}

function Sparkline({ values }: { values: (number | null)[] }) {
  const pts = values.filter((v): v is number => v != null);
  if (pts.length < 2) return null;
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const range = max - min || 1;
  const w = 100;
  const h = 28;
  const step = w / (values.length - 1);
  const coords = values
    .map((v, i) => (v == null ? null : `${i * step},${h - ((v - min) / range) * h}`))
    .filter((c): c is string => c != null);
  if (coords.length < 2) return null;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-16 h-5 shrink-0 text-indigo-400" preserveAspectRatio="none">
      <polyline points={coords.join(" ")} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Row({ label, value, note, spark }: { label: string; value: React.ReactNode; note?: string | null; spark?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <span className="text-sm text-gray-600 shrink-0">{label}</span>
      <div className="flex items-center gap-2 min-w-0">
        {spark}
        <div className="text-right min-w-0">
          <div className="text-sm font-semibold text-gray-900">{value}</div>
          {note && <div className="text-[11px] text-gray-400">{note}</div>}
        </div>
      </div>
    </div>
  );
}

function gripResult(t: AssessmentLite, sex: Sex, age: number | null, dominantHand: "left" | "right") {
  const reps = dominantHand === "right" ? [t.gripRight1, t.gripRight2, t.gripRight3] : [t.gripLeft1, t.gripLeft2, t.gripLeft3];
  if (!reps.every((v): v is number => v != null)) return null;
  const avg = gripDominantAvg(reps as [number, number, number]);
  const max = gripDominantMax(reps as number[]);
  const z = age != null ? gripZ(avg, sex, age) : null;
  const relPct = t.weight != null ? relativeGripPct(max, t.weight) : null;
  const grade = relPct != null && age != null ? relativeGripGrade(relPct, sex, age) : null;
  return { avg, max, z, relPct, grade };
}

function pushupResult(t: AssessmentLite, sex: Sex, age: number | null) {
  if (t.pushupReps == null || !t.pushupVariant) return null;
  const eligible = pushupGradeEligible(sex, t.pushupVariant);
  const grade = eligible && age != null ? pushupGrade(sex, age, t.pushupReps) : null;
  return { reps: t.pushupReps, eligible, grade };
}

function cardioResult(t: AssessmentLite, sex: Sex, age: number | null, medicationAffectsHR: boolean, prev: AssessmentLite | null) {
  if (t.cardioMode === "treadmill" && t.tmSpeedKmh != null && t.tmHrLast15s != null) {
    const eligible = age != null && ebbelingEligible(age, t.tmSpeedKmh, medicationAffectsHR);
    if (!eligible) return { mode: "treadmill" as const, vo2max: null, grade: null };
    const vo2max = ebbelingVO2max(t.tmSpeedKmh, t.tmHrLast15s, age!, sex);
    const grade = age != null ? vo2maxGrade(vo2max, sex, age) : null;
    return { mode: "treadmill" as const, vo2max, grade };
  }
  if (t.cardioMode === "stepbox" && t.stepBoxHeightCm != null && t.stepCadencePerMin != null && t.stepRecoveryHr1min != null) {
    const change = stepRecoveryHrChange(
      t.stepBoxHeightCm,
      t.stepCadencePerMin,
      t.stepRecoveryHr1min,
      prev?.stepBoxHeightCm != null && prev?.stepCadencePerMin != null && prev?.stepRecoveryHr1min != null
        ? { heightCm: prev.stepBoxHeightCm, cadence: prev.stepCadencePerMin, recoveryHr: prev.stepRecoveryHr1min }
        : null
    );
    return { mode: "stepbox" as const, recoveryHr: t.stepRecoveryHr1min, change };
  }
  return null;
}

export default function FitnessTrendSection({
  sex,
  birthDate,
  dominantHand,
  medicationAffectsHR,
  bodyCompTrend,
  latestTest,
  previousTest,
  monthlyAttendanceRate,
  weeklyExerciseWeeksLogged,
  weeklyExerciseTotalCount,
  weeksInMonth,
  dailyWeightDaysLogged,
  painFearSeries,
}: Props) {
  const hasBodyComp = bodyCompTrend.length > 0;
  const hasTest = latestTest != null;
  const hasHabit = monthlyAttendanceRate != null || weeklyExerciseWeeksLogged > 0 || dailyWeightDaysLogged > 0;
  const hasPainFear = painFearSeries.length > 0;

  if (!hasBodyComp && !hasTest && !hasHabit && !hasPainFear) return null;

  const age = latestTest && birthDate ? calcAgeAtDate(birthDate, latestTest.date) : null;
  const grip = latestTest ? gripResult(latestTest, sex, age, dominantHand) : null;
  const pushup = latestTest ? pushupResult(latestTest, sex, age) : null;
  const cardio = latestTest ? cardioResult(latestTest, sex, age, medicationAffectsHR, previousTest) : null;
  const prevGrip = previousTest ? gripResult(previousTest, sex, age, dominantHand) : null;

  return (
    <div className="space-y-5">
      {hasBodyComp && (
        <div className="space-y-2">
          <p className="text-sm font-semibold text-gray-700">체성분 추세 (최근 {bodyCompTrend.length}회)</p>
          <div className="bg-white rounded-xl px-3 py-1 divide-y divide-gray-50">
            <Row
              label="체중"
              value={`${bodyCompTrend.at(-1)?.weight ?? "-"}kg`}
              note={bodyCompTrend.length > 1 ? `${fmtDate(bodyCompTrend[0].date)} → ${fmtDate(bodyCompTrend.at(-1)!.date)}` : undefined}
              spark={<Sparkline values={bodyCompTrend.map((p) => p.weight)} />}
            />
            <Row
              label="골격근량"
              value={`${bodyCompTrend.at(-1)?.skeletalMuscleMass ?? "-"}kg`}
              spark={<Sparkline values={bodyCompTrend.map((p) => p.skeletalMuscleMass)} />}
            />
            <Row
              label="체지방량"
              value={`${bodyCompTrend.at(-1)?.bodyFatMass ?? "-"}kg`}
              spark={<Sparkline values={bodyCompTrend.map((p) => p.bodyFatMass)} />}
            />
            <Row
              label="허리둘레"
              value={`${bodyCompTrend.at(-1)?.waistAvg ?? "-"}cm`}
              spark={<Sparkline values={bodyCompTrend.map((p) => p.waistAvg)} />}
            />
          </div>
        </div>
      )}

      {hasTest && (
        <div className="space-y-2">
          <p className="text-sm font-semibold text-gray-700">근력 · 심폐 ({fmtDate(latestTest!.date)} 측정)</p>
          <div className="bg-white rounded-xl px-3 py-1 divide-y divide-gray-50">
            {grip && (
              <Row
                label="악력 (주사용 손)"
                value={`${grip.avg}kg`}
                note={[
                  grip.z != null ? GRIP_Z_LABEL_KO[gripZLabel(grip.z)] : null,
                  grip.grade ? `참고 등급 · ${GRADE_LABEL_KO[grip.grade]}` : null,
                  diffNote(grip.avg, prevGrip?.avg ?? null, "kg"),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              />
            )}
            {pushup && (
              <Row
                label="푸쉬업"
                value={`${pushup.reps}회`}
                note={pushup.eligible ? (pushup.grade ? `참고 등급 · ${PUSHUP_BAND_LABELS_KO[pushup.grade]}` : undefined) : "등급 대상 아님"}
              />
            )}
            {latestTest!.wallSitLevel && latestTest!.wallSitSeconds != null && (
              <Row
                label="월스쿼트"
                value={`${latestTest!.wallSitSeconds}초`}
                note={WALL_SIT_LEVEL_LABELS[latestTest!.wallSitLevel as WallSitLevel]}
              />
            )}
            {cardio?.mode === "treadmill" && (
              <Row
                label="심폐 (트레드밀)"
                value={cardio.vo2max != null ? `${cardio.vo2max.toFixed(1)} ml/kg/min` : "등급 조건 밖"}
                note={cardio.grade ? `참고 등급 · ${GRADE_LABEL_KO[cardio.grade.grade]} (국민체력100 공식 측정 아님)` : undefined}
              />
            )}
            {cardio?.mode === "stepbox" && (
              <Row
                label="심폐 (스텝박스)"
                value={`회복 심박 ${cardio.recoveryHr}bpm`}
                note={cardio.change != null ? `지난 회차 대비 ${cardio.change > 0 ? "+" : ""}${cardio.change}bpm` : "비교할 이전 기록 없음"}
              />
            )}
            {latestTest!.cardioMode && !cardio && (
              <Row label={CARDIO_MODE_LABELS[latestTest!.cardioMode as CardioMode]} value="기록 부족" />
            )}
          </div>
        </div>
      )}

      {hasHabit && (
        <div className="space-y-2">
          <p className="text-sm font-semibold text-gray-700">습관</p>
          <div className="bg-white rounded-xl px-3 py-1 divide-y divide-gray-50">
            {monthlyAttendanceRate != null && (
              <Row label="출석률" value={`${Math.round(monthlyAttendanceRate * 100)}%`} />
            )}
            <Row
              label="개인 운동"
              value={`주 평균 ${(weeklyExerciseTotalCount / Math.max(weeksInMonth, 1)).toFixed(1)}회`}
              note={`${weeklyExerciseWeeksLogged}/${Math.round(weeksInMonth)}주 기록`}
            />
            <Row label="아침 체중 기록" value={`${dailyWeightDaysLogged}일`} />
          </div>
        </div>
      )}

      {hasPainFear && (
        <div className="space-y-2">
          <p className="text-sm font-semibold text-gray-700">몸의 느낌</p>
          <div className="bg-white rounded-xl px-3 py-2 space-y-1">
            {(() => {
              const pains = painFearSeries.filter((p) => p.painNrs != null).map((p) => p.painNrs!);
              const fears = painFearSeries.filter((p) => p.fearScore != null).map((p) => p.fearScore!);
              const avgPain = pains.length > 0 ? pains.reduce((a, b) => a + b, 0) / pains.length : null;
              const avgFear = fears.length > 0 ? fears.reduce((a, b) => a + b, 0) / fears.length : null;
              const highPainCount = pains.filter((p) => p >= 7).length;
              return (
                <>
                  {avgPain != null && (
                    <p className="text-sm text-gray-700">
                      통증 점수 평균 {avgPain.toFixed(1)}점 ({pains.length}회 기록){highPainCount > 0 ? ` · 7점 이상 ${highPainCount}회` : ""}
                    </p>
                  )}
                  {avgFear != null && <p className="text-sm text-gray-700">두려움 점수 평균 {avgFear.toFixed(1)}점 ({fears.length}회 기록)</p>}
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
