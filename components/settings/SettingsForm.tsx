"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Settings = {
  restingSbpLimit: number;
  restingDbpLimit: number;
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

const FIELDS: { key: keyof Settings; label: string; unit?: string; step?: number }[] = [
  { key: "restingSbpLimit", label: "안정 시 수축기 혈압 상한", unit: "mmHg" },
  { key: "restingDbpLimit", label: "안정 시 이완기 혈압 상한", unit: "mmHg" },
  { key: "alertNoShowDays", label: "A01: 수업 공백 (주의)", unit: "일" },
  { key: "alertSilenceDays", label: "A02: 수업 공백 (경고)", unit: "일" },
  { key: "alertAttendanceWindowDays", label: "A03: 출석률 집계 기간", unit: "일" },
  { key: "alertAttendanceRate", label: "A03: 출석률 기준", step: 0.05 },
  { key: "alertPainNrsThreshold", label: "A05: 통증 절대값 기준", unit: "점" },
  { key: "alertPainJump", label: "A05: 직전 대비 급증 기준", unit: "점" },
  { key: "alertPainWindowDays", label: "A05: 집계 기간", unit: "일" },
  { key: "alertPainCount", label: "A05: 통증 취소 횟수 기준", unit: "회" },
  { key: "alertRemainingSessions", label: "A06: 잔여 회차 기준", unit: "회" },
  { key: "alertAssessmentDueDays", label: "A07: 재측정 주기", unit: "일" },
  { key: "alertNoExerciseWeeks", label: "A08: 개인 운동 공백 기준", unit: "주" },
  { key: "alertNoWeightDays", label: "A09: 체중 기록 공백 기준", unit: "일" },
  { key: "alertExpirySoonDays", label: "A10: 만료 임박 기준", unit: "일" },
];

export default function SettingsForm({ initial }: { initial: Settings }) {
  const router = useRouter();
  const [form, setForm] = useState<Record<string, string>>(
    Object.fromEntries(FIELDS.map((f) => [f.key, String(initial[f.key])]))
  );
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const save = async () => {
    setSaving(true);
    const body = Object.fromEntries(FIELDS.map((f) => [f.key, Number(form[f.key])]));
    await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setSaving(false);
    setSaved(true);
    router.refresh();
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="space-y-4">
      <div className="bg-gray-50 rounded-2xl p-4 divide-y divide-gray-100">
        {FIELDS.map((f) => (
          <div key={f.key} className="flex items-center justify-between gap-3 py-2.5">
            <label className="text-sm text-gray-700">{f.label}</label>
            <div className="flex items-center gap-1.5 shrink-0">
              <input
                type="number"
                step={f.step ?? 1}
                value={form[f.key]}
                onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))}
                className="w-20 px-2 py-1.5 border border-gray-200 rounded-lg text-sm text-right bg-white"
              />
              {f.unit && <span className="text-xs text-gray-400 w-6">{f.unit}</span>}
            </div>
          </div>
        ))}
      </div>
      <button
        onClick={save}
        disabled={saving}
        className="w-full py-3 bg-indigo-600 text-white rounded-xl text-[15px] font-semibold disabled:opacity-50"
      >
        {saving ? "저장 중..." : saved ? "저장됨" : "저장"}
      </button>
      <p className="text-[11px] text-gray-400">
        모든 값은 근거 없이 정한 이음PT 운영값이에요. 운영하면서 자유롭게 조정하세요.
      </p>
    </div>
  );
}
