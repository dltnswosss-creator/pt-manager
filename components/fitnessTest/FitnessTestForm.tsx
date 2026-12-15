"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  calcAgeAtDate,
  waistAvg,
  waistDiffFromCutoff,
  gripDominantAvg,
  gripDominantMax,
  gripZ,
  gripZLabel,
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
} from "@/lib/fitnessCalc";
import { PUSHUP_BAND_LABELS_KO } from "@/lib/norms";
import {
  PUSHUP_VARIANT_LABELS,
  WALL_SIT_LEVEL_LABELS,
  CARDIO_MODE_LABELS,
  GRIP_Z_LABEL_KO,
  GRADE_LABEL_KO,
  type PushupVariant,
  type WallSitLevel,
  type CardioMode,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import NumberStepper from "@/components/NumberStepper";

type Sex = "male" | "female";

type FitnessTestData = {
  date: string;
  weight: number | null;
  skeletalMuscleMass: number | null;
  bodyFatMass: number | null;
  bodyFatPercent: number | null;
  bmr: number | null;
  totalBodyWaterL: number | null;
  waistCm1: number | null;
  waistCm2: number | null;
  biaConditionsOk: boolean | null;
  menstruation: boolean | null;
  restingSbp: number | null;
  restingDbp: number | null;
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
  boxSquatReps1min: number | null;
  boxHeightCm: number | null;
  cardioMode: string | null;
  tmSpeedKmh: number | null;
  tmHrLast15s: number | null;
  tmHrMin3: number | null;
  stepBoxHeightCm: number | null;
  stepCadencePerMin: number | null;
  stepRecoveryHr1min: number | null;
  testStoppedReason: string | null;
  trainerNote: string | null;
};

type Props = {
  clientId: number;
  sex: Sex;
  birthDate: string | null;
  dominantHand: "left" | "right";
  medicationAffectsHR: boolean;
  mode: "create" | "edit";
  testId?: number;
  bpLimits: { sbp: number; dbp: number };
  initial?: Partial<FitnessTestData>;
  previous?: Partial<FitnessTestData> | null;
};

const todayStr = () => new Date().toISOString().slice(0, 10);

function n(v: string): number | null {
  if (v.trim() === "") return null;
  const num = Number(v);
  return Number.isFinite(num) ? num : null;
}

function toStr(v: number | null | undefined): string {
  return v == null ? "" : String(v);
}

function NumField({
  label, value, onChange, step = 1, min = 0, unit,
}: { label: string; value: string; onChange: (v: string) => void; step?: number; min?: number; unit?: string }) {
  return (
    <div className="space-y-1">
      <label className="text-xs font-medium text-gray-500">{label}{unit ? ` (${unit})` : ""}</label>
      <NumberStepper value={value} onChange={onChange} step={step} min={min} />
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="bg-gray-50 rounded-2xl p-4 space-y-3">
      <div>
        <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
        {hint && <p className="text-[11px] text-gray-400 mt-0.5">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

function ResultRow({ label, value, note }: { label: string; value: React.ReactNode; note?: string }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5">
      <span className="text-sm text-gray-600 shrink-0">{label}</span>
      <div className="text-right min-w-0">
        <div className="text-sm font-semibold text-gray-900">{value}</div>
        {note && <div className="text-[11px] text-gray-400">{note}</div>}
      </div>
    </div>
  );
}

export default function FitnessTestForm({ clientId, sex, birthDate, dominantHand, medicationAffectsHR, mode, testId, bpLimits, initial, previous }: Props) {
  const router = useRouter();
  const [date, setDate] = useState(initial?.date ?? todayStr());
  const [weight, setWeight] = useState(toStr(initial?.weight));
  const [skeletalMuscleMass, setSkeletalMuscleMass] = useState(toStr(initial?.skeletalMuscleMass));
  const [bodyFatMass, setBodyFatMass] = useState(toStr(initial?.bodyFatMass));
  const [bodyFatPercent, setBodyFatPercent] = useState(toStr(initial?.bodyFatPercent));
  const [bmr, setBmr] = useState(toStr(initial?.bmr));
  const [totalBodyWaterL, setTotalBodyWaterL] = useState(toStr(initial?.totalBodyWaterL));
  const [waistCm1, setWaistCm1] = useState(toStr(initial?.waistCm1));
  const [waistCm2, setWaistCm2] = useState(toStr(initial?.waistCm2));
  const [biaConditionsOk, setBiaConditionsOk] = useState(initial?.biaConditionsOk ?? true);
  const [menstruation, setMenstruation] = useState(initial?.menstruation ?? false);

  const [restingSbp, setRestingSbp] = useState(toStr(initial?.restingSbp));
  const [restingDbp, setRestingDbp] = useState(toStr(initial?.restingDbp));

  const [gripRight1, setGripRight1] = useState(toStr(initial?.gripRight1));
  const [gripRight2, setGripRight2] = useState(toStr(initial?.gripRight2));
  const [gripRight3, setGripRight3] = useState(toStr(initial?.gripRight3));
  const [gripLeft1, setGripLeft1] = useState(toStr(initial?.gripLeft1));
  const [gripLeft2, setGripLeft2] = useState(toStr(initial?.gripLeft2));
  const [gripLeft3, setGripLeft3] = useState(toStr(initial?.gripLeft3));

  const [pushupVariant, setPushupVariant] = useState<PushupVariant>((initial?.pushupVariant as PushupVariant) ?? (sex === "male" ? "standard" : "knee"));
  const [pushupReps, setPushupReps] = useState(toStr(initial?.pushupReps));

  const [wallSitLevel, setWallSitLevel] = useState<WallSitLevel>((initial?.wallSitLevel as WallSitLevel) ?? "1_shallow");
  const [wallSitSeconds, setWallSitSeconds] = useState(toStr(initial?.wallSitSeconds));
  const [boxSquatReps1min, setBoxSquatReps1min] = useState(toStr(initial?.boxSquatReps1min));
  const [boxHeightCm, setBoxHeightCm] = useState(toStr(initial?.boxHeightCm));

  const [cardioMode, setCardioMode] = useState<CardioMode>((initial?.cardioMode as CardioMode) ?? "treadmill");
  const [tmSpeedKmh, setTmSpeedKmh] = useState(toStr(initial?.tmSpeedKmh));
  const [tmHrLast15s, setTmHrLast15s] = useState(toStr(initial?.tmHrLast15s));
  const [tmHrMin3, setTmHrMin3] = useState(toStr(initial?.tmHrMin3));
  const [stepBoxHeightCm, setStepBoxHeightCm] = useState(toStr(initial?.stepBoxHeightCm ?? (sex === "male" ? 30 : 20)));
  const [stepCadencePerMin, setStepCadencePerMin] = useState(toStr(initial?.stepCadencePerMin ?? (sex === "male" ? 30 : 24)));
  const [stepRecoveryHr1min, setStepRecoveryHr1min] = useState(toStr(initial?.stepRecoveryHr1min));

  const [testStoppedReason, setTestStoppedReason] = useState(initial?.testStoppedReason ?? "");
  const [trainerNote, setTrainerNote] = useState(initial?.trainerNote ?? "");
  const [saving, setSaving] = useState(false);

  const age = birthDate ? calcAgeAtDate(birthDate, date) : null;
  const weightNum = n(weight);

  const bpUnsafe = (n(restingSbp) ?? 0) >= bpLimits.sbp || (n(restingDbp) ?? 0) >= bpLimits.dbp;

  // ---------- 허리둘레 ----------
  const waist1 = n(waistCm1);
  const waist2 = n(waistCm2);
  const waistAvgVal = waist1 != null && waist2 != null ? waistAvg(waist1, waist2) : null;
  const waistDiff = waistAvgVal != null ? waistDiffFromCutoff(waistAvgVal, sex) : null;
  const prevWaistAvg =
    previous?.waistCm1 != null && previous?.waistCm2 != null ? waistAvg(previous.waistCm1, previous.waistCm2) : null;

  // ---------- 악력 ----------
  const dominantReps =
    dominantHand === "right"
      ? [n(gripRight1), n(gripRight2), n(gripRight3)]
      : [n(gripLeft1), n(gripLeft2), n(gripLeft3)];
  const dominantRepsFilled = dominantReps.every((v): v is number => v != null);
  const gripAvg = dominantRepsFilled ? gripDominantAvg(dominantReps as [number, number, number]) : null;
  const gripMax = dominantRepsFilled ? gripDominantMax(dominantReps as number[]) : null;
  const z = gripAvg != null && age != null ? gripZ(gripAvg, sex, age) : null;
  const relPct = gripMax != null && weightNum != null ? relativeGripPct(gripMax, weightNum) : null;
  const gripGrade = relPct != null && age != null ? relativeGripGrade(relPct, sex, age) : null;

  // ---------- 푸쉬업 ----------
  const pushupEligible = pushupGradeEligible(sex, pushupVariant);
  const pushupRepsNum = n(pushupReps);
  const pushupGradeVal = pushupEligible && pushupRepsNum != null && age != null ? pushupGrade(sex, age, pushupRepsNum) : null;

  // ---------- 심폐 ----------
  const speedNum = n(tmSpeedKmh);
  const hrLast15Num = n(tmHrLast15s);
  const hrMin3Num = n(tmHrMin3);
  const cardioEligible = speedNum != null && hrLast15Num != null && age != null && ebbelingEligible(age, speedNum, medicationAffectsHR);
  const vo2max = cardioEligible ? ebbelingVO2max(speedNum!, hrLast15Num!, age!, sex) : null;
  const vo2Grade = vo2max != null && age != null ? vo2maxGrade(vo2max, sex, age) : null;
  const referenceOnlyAge = age != null && isVo2maxReferenceOnlyAge(age);
  const steadyWarn = hrLast15Num != null && hrMin3Num != null ? steadyStateWarning(hrLast15Num, hrMin3Num) : false;
  const hrChangeAtSameSpeed =
    speedNum != null && hrLast15Num != null
      ? sameSpeedHrChange(speedNum, hrLast15Num, previous?.tmSpeedKmh ?? null, previous?.tmHrLast15s ?? null)
      : null;

  const stepHeightNum = n(stepBoxHeightCm);
  const stepCadenceNum = n(stepCadencePerMin);
  const stepRecoveryNum = n(stepRecoveryHr1min);
  const stepRecoveryChange =
    stepHeightNum != null && stepCadenceNum != null && stepRecoveryNum != null
      ? stepRecoveryHrChange(
          stepHeightNum,
          stepCadenceNum,
          stepRecoveryNum,
          previous?.stepBoxHeightCm != null && previous?.stepCadencePerMin != null && previous?.stepRecoveryHr1min != null
            ? { heightCm: previous.stepBoxHeightCm, cadence: previous.stepCadencePerMin, recoveryHr: previous.stepRecoveryHr1min }
            : null
        )
      : null;

  const targetHrRange = age != null ? { lo: Math.round((220 - age) * 0.5), hi: Math.round((220 - age) * 0.7) } : null;

  const showBoxSquat = wallSitLevel === "3_90deg" && (n(wallSitSeconds) ?? 0) >= 120;

  const save = async () => {
    setSaving(true);
    try {
      await fetch(`/api/clients/${clientId}/inbody`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date,
          weight: weightNum,
          skeletalMuscleMass: n(skeletalMuscleMass),
          bodyFatMass: n(bodyFatMass),
          bodyFatPercent: n(bodyFatPercent),
          bmr: n(bmr) != null ? Math.round(n(bmr)!) : null,
          totalBodyWaterL: n(totalBodyWaterL),
          waistCm1: waist1,
          waistCm2: waist2,
          biaConditionsOk,
          menstruation: sex === "female" ? menstruation : null,
        }),
      });

      const url = mode === "create" ? `/api/clients/${clientId}/fitness-tests` : `/api/fitness-tests/${testId}`;
      const method = mode === "create" ? "POST" : "PUT";
      await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date,
          restingSbp: n(restingSbp),
          restingDbp: n(restingDbp),
          gripRight1: n(gripRight1),
          gripRight2: n(gripRight2),
          gripRight3: n(gripRight3),
          gripLeft1: n(gripLeft1),
          gripLeft2: n(gripLeft2),
          gripLeft3: n(gripLeft3),
          pushupVariant,
          pushupReps: pushupRepsNum,
          wallSitLevel,
          wallSitSeconds: n(wallSitSeconds),
          boxSquatReps1min: showBoxSquat ? n(boxSquatReps1min) : null,
          boxHeightCm: showBoxSquat ? n(boxHeightCm) : null,
          cardioMode,
          tmSpeedKmh: cardioMode === "treadmill" ? speedNum : null,
          tmHrLast15s: cardioMode === "treadmill" ? hrLast15Num : null,
          tmHrMin3: cardioMode === "treadmill" ? hrMin3Num : null,
          stepBoxHeightCm: cardioMode === "stepbox" ? stepHeightNum : null,
          stepCadencePerMin: cardioMode === "stepbox" ? stepCadenceNum : null,
          stepRecoveryHr1min: cardioMode === "stepbox" ? stepRecoveryNum : null,
          testStoppedReason: testStoppedReason || null,
          trainerNote: trainerNote || null,
        }),
      });

      router.push(`/clients/${clientId}`);
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 pb-24">
      <Section title="측정일 · 안전 확인">
        <div className="space-y-1">
          <label className="text-xs font-medium text-gray-500">측정일</label>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <NumField label="수축기 혈압" value={restingSbp} onChange={setRestingSbp} unit="mmHg" />
          <NumField label="이완기 혈압" value={restingDbp} onChange={setRestingDbp} unit="mmHg" />
        </div>
        {bpUnsafe && (
          <p className="text-xs text-rose-600 bg-rose-50 rounded-lg px-3 py-2">
            안정 시 혈압이 기준값(수축기 {bpLimits.sbp} · 이완기 {bpLimits.dbp}) 이상이에요. 쉬었다가 다시 측정하고, 재측정에서도 높으면 오늘은 심폐 검사를 진행하지 마세요.
          </p>
        )}
      </Section>

      <Section title="인바디 결과" hint="측정 조건: 2시간 공복, 배뇨 후, 운동 전">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <NumField label="체중" value={weight} onChange={setWeight} step={0.1} unit="kg" />
          <NumField label="골격근량" value={skeletalMuscleMass} onChange={setSkeletalMuscleMass} step={0.1} unit="kg" />
          <NumField label="체지방량" value={bodyFatMass} onChange={setBodyFatMass} step={0.1} unit="kg" />
          <NumField label="체지방률" value={bodyFatPercent} onChange={setBodyFatPercent} step={0.1} unit="%" />
          <NumField label="체수분" value={totalBodyWaterL} onChange={setTotalBodyWaterL} step={0.1} unit="L" />
          <NumField label="기초대사량" value={bmr} onChange={setBmr} step={10} unit="kcal" />
        </div>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={biaConditionsOk} onChange={(e) => setBiaConditionsOk(e.target.checked)} className="accent-indigo-600" />
          측정 조건을 충족했어요
        </label>
        {sex === "female" && (
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={menstruation} onChange={(e) => setMenstruation(e.target.checked)} className="accent-indigo-600" />
            측정일 생리 중
          </label>
        )}
      </Section>

      <Section title="허리둘레" hint="2회 측정">
        <div className="grid grid-cols-2 gap-3">
          <NumField label="1회차" value={waistCm1} onChange={setWaistCm1} step={0.5} unit="cm" />
          <NumField label="2회차" value={waistCm2} onChange={setWaistCm2} step={0.5} unit="cm" />
        </div>
        {waistAvgVal != null && waistDiff != null && (
          <ResultRow
            label="평균"
            value={`${waistAvgVal}cm`}
            note={`기준선보다 ${Math.abs(waistDiff)}cm ${waistDiff >= 0 ? "위" : "아래"}${
              prevWaistAvg != null ? ` · 지난 회차 대비 ${(waistAvgVal - prevWaistAvg).toFixed(1)}cm` : ""
            }`}
          />
        )}
      </Section>

      <Section title="악력" hint={`주사용 손(${dominantHand === "right" ? "오른손" : "왼손"})부터 번갈아 3회씩`}>
        <div className="grid grid-cols-3 gap-3">
          <NumField label="오른손 1" value={gripRight1} onChange={setGripRight1} step={0.5} unit="kg" />
          <NumField label="오른손 2" value={gripRight2} onChange={setGripRight2} step={0.5} unit="kg" />
          <NumField label="오른손 3" value={gripRight3} onChange={setGripRight3} step={0.5} unit="kg" />
          <NumField label="왼손 1" value={gripLeft1} onChange={setGripLeft1} step={0.5} unit="kg" />
          <NumField label="왼손 2" value={gripLeft2} onChange={setGripLeft2} step={0.5} unit="kg" />
          <NumField label="왼손 3" value={gripLeft3} onChange={setGripLeft3} step={0.5} unit="kg" />
        </div>
        {gripAvg != null && (
          <div className="bg-white rounded-xl px-3 py-2 divide-y divide-gray-50">
            <ResultRow label="주사용 손 평균" value={`${gripAvg}kg`} note={z != null ? GRIP_Z_LABEL_KO[gripZLabel(z)] : "또래 비교 기준 없음(20세 미만)"} />
            {gripMax != null && <ResultRow label="주사용 손 최고값" value={`${gripMax}kg`} />}
            {relPct != null && <ResultRow label="상대악력" value={`${relPct}%`} note={gripGrade ? `참고 등급 · ${GRADE_LABEL_KO[gripGrade]}` : "19~64세만 등급 산출"} />}
          </div>
        )}
      </Section>

      <Section title="푸쉬업">
        <div className="flex flex-wrap gap-2">
          {(Object.keys(PUSHUP_VARIANT_LABELS) as PushupVariant[]).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setPushupVariant(v)}
              className={cn(
                "px-3 py-1.5 rounded-full text-xs font-medium transition-colors",
                pushupVariant === v ? "bg-indigo-600 text-white" : "bg-white border border-gray-200 text-gray-600"
              )}
            >
              {PUSHUP_VARIANT_LABELS[v]}
            </button>
          ))}
        </div>
        <NumField label="횟수" value={pushupReps} onChange={setPushupReps} unit="회" />
        {pushupRepsNum != null && (
          <ResultRow
            label="결과"
            value={`${pushupRepsNum}회`}
            note={pushupEligible ? (pushupGradeVal ? `참고 등급 · ${PUSHUP_BAND_LABELS_KO[pushupGradeVal]}` : "20~69세만 등급 산출") : "이 변형은 등급 대상 아님 (단계+횟수만 기록)"}
          />
        )}
      </Section>

      <Section title="월스쿼트">
        <div className="flex flex-wrap gap-2">
          {(Object.keys(WALL_SIT_LEVEL_LABELS) as WallSitLevel[]).map((lv) => (
            <button
              key={lv}
              type="button"
              onClick={() => setWallSitLevel(lv)}
              className={cn(
                "px-3 py-1.5 rounded-full text-xs font-medium transition-colors",
                wallSitLevel === lv ? "bg-indigo-600 text-white" : "bg-white border border-gray-200 text-gray-600"
              )}
            >
              {WALL_SIT_LEVEL_LABELS[lv]}
            </button>
          ))}
        </div>
        <NumField label="유지 시간 (최대 120초)" value={wallSitSeconds} onChange={setWallSitSeconds} unit="초" />
        {showBoxSquat && (
          <div className="grid grid-cols-2 gap-3 pt-1">
            <NumField label="박스 스쿼트 1분 횟수" value={boxSquatReps1min} onChange={setBoxSquatReps1min} unit="회" />
            <NumField label="박스 높이" value={boxHeightCm} onChange={setBoxHeightCm} unit="cm" />
          </div>
        )}
      </Section>

      <Section title="심폐 체력" hint="트레드밀 또는 스텝박스 중 하나만">
        <div className="flex gap-2">
          {(Object.keys(CARDIO_MODE_LABELS) as CardioMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setCardioMode(m)}
              className={cn(
                "flex-1 px-3 py-2 rounded-xl text-sm font-medium transition-colors",
                cardioMode === m ? "bg-indigo-600 text-white" : "bg-white border border-gray-200 text-gray-600"
              )}
            >
              {CARDIO_MODE_LABELS[m]}
            </button>
          ))}
        </div>

        {cardioMode === "treadmill" ? (
          <div className="space-y-3">
            {targetHrRange && (
              <p className="text-xs text-indigo-600 bg-indigo-50 rounded-lg px-3 py-2">
                목표 심박 범위 (220-나이의 50~70%): {targetHrRange.lo}~{targetHrRange.hi}bpm
              </p>
            )}
            <div className="grid grid-cols-3 gap-3">
              <NumField label="속도" value={tmSpeedKmh} onChange={setTmSpeedKmh} step={0.1} unit="km/h" />
              <NumField label="4분 마지막 15초 HR" value={tmHrLast15s} onChange={setTmHrLast15s} unit="bpm" />
              <NumField label="3분 HR" value={tmHrMin3} onChange={setTmHrMin3} unit="bpm" />
            </div>
            {steadyWarn && <p className="text-xs text-amber-600 bg-amber-50 rounded-lg px-3 py-2">심박이 아직 안정되지 않았어요 — 1분 더 연장을 권장해요 (저장은 가능).</p>}
            {vo2max != null ? (
              <div className="bg-white rounded-xl px-3 py-2 divide-y divide-gray-50">
                <ResultRow label="추정 VO2max" value={`${vo2max.toFixed(1)} ml/kg/min`} note={referenceOnlyAge ? "60~64세: 참고용 수치" : undefined} />
                {vo2Grade && (
                  <ResultRow
                    label="참고 등급"
                    value={GRADE_LABEL_KO[vo2Grade.grade]}
                    note={`국민체력100 공식 측정 아님${vo2Grade.borderline ? " · 등급 경계 근접" : ""}`}
                  />
                )}
                {hrChangeAtSameSpeed != null && (
                  <ResultRow label="같은 속도 대비" value={`심박 ${hrChangeAtSameSpeed > 0 ? "+" : ""}${hrChangeAtSameSpeed}bpm`} />
                )}
              </div>
            ) : (
              speedNum != null &&
              hrLast15Num != null && (
                <p className="text-xs text-gray-400">
                  {age == null ? "생년월일 정보가 없어 등급을 계산할 수 없어요" : medicationAffectsHR ? "심박에 영향 주는 약물 복용 중 — 등급 계산 제외" : "나이(20~64세)·속도(3.2~7.2km/h) 조건 밖이라 등급을 계산하지 않아요"}
                </p>
              )
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-3">
              <NumField label="박스 높이" value={stepBoxHeightCm} onChange={setStepBoxHeightCm} unit="cm" />
              <NumField label="박자/분" value={stepCadencePerMin} onChange={setStepCadencePerMin} unit="회" />
              <NumField label="휴식 1분 HR" value={stepRecoveryHr1min} onChange={setStepRecoveryHr1min} unit="bpm" />
            </div>
            {stepRecoveryNum != null && (
              <ResultRow
                label="회복 심박"
                value={`${stepRecoveryNum}bpm`}
                note={stepRecoveryChange != null ? `지난 회차 대비 ${stepRecoveryChange > 0 ? "+" : ""}${stepRecoveryChange}bpm` : "높이·박자가 같은 이전 기록이 없어 비교 불가"}
              />
            )}
          </div>
        )}
      </Section>

      <Section title="메모">
        <div className="space-y-1">
          <label className="text-xs font-medium text-gray-500">중단 사유 (있는 경우)</label>
          <input
            value={testStoppedReason}
            onChange={(e) => setTestStoppedReason(e.target.value)}
            placeholder="가슴 통증, 어지러움, 회원 요청 등"
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-gray-500">트레이너 메모 (비공개)</label>
          <textarea
            value={trainerNote}
            onChange={(e) => setTrainerNote(e.target.value)}
            rows={3}
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
          />
        </div>
      </Section>

      <button
        onClick={save}
        disabled={saving || !date}
        className="w-full py-3 bg-indigo-600 text-white rounded-xl text-[15px] font-semibold disabled:opacity-50"
      >
        {saving ? "저장 중..." : "저장"}
      </button>
    </div>
  );
}
