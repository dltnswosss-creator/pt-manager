"use client";

import { useState } from "react";
import { relativeGripPct, relativeGripGrade } from "@/lib/fitnessCalc";
import { GRADE_LABEL_KO } from "@/lib/types";

type Sex = "male" | "female";

function num(v: string): number | null {
  if (v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function Field({ label, unit, value, onChange, placeholder }: { label: string; unit: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <label className="space-y-1 block">
      <span className="text-xs font-medium text-gray-500">
        {label} ({unit})
      </span>
      <input
        type="number"
        inputMode="decimal"
        step="0.1"
        min="0"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm"
      />
    </label>
  );
}

// 측정 기준표의 상대악력 계산기 — 성별은 상단 탭을 따름. 나이를 넣으면 국민체력100 참고 등급까지 표시
export default function RelativeGripCalculator({ sex }: { sex: Sex }) {
  const [weight, setWeight] = useState("");
  const [grip, setGrip] = useState("");
  const [age, setAge] = useState("");

  const w = num(weight);
  const g = num(grip);
  const a = num(age);
  const pct = w != null && g != null ? relativeGripPct(g, w) : null;
  const grade = pct != null && a != null ? relativeGripGrade(pct, sex, Math.floor(a)) : null;

  return (
    <div className="bg-white rounded-xl p-3 space-y-3">
      <p className="text-xs font-semibold text-gray-700">상대악력 계산기 · {sex === "male" ? "남성" : "여성"}</p>
      <div className="grid grid-cols-3 gap-2">
        <Field label="체중" unit="kg" value={weight} onChange={setWeight} />
        <Field label="악력 최고값" unit="kg" value={grip} onChange={setGrip} />
        <Field label="나이" unit="세" value={age} onChange={setAge} placeholder="선택" />
      </div>
      <div className="flex items-baseline justify-between gap-3 pt-1 border-t border-gray-100">
        <span className="text-sm text-gray-600">상대악력</span>
        <div className="text-right">
          <div className="text-lg font-bold text-gray-900">{pct != null ? `${pct}%` : "-"}</div>
          {pct != null && (
            <div className="text-[11px] text-gray-400">
              {a == null ? "나이를 넣으면 참고 등급이 나와요" : grade ? `참고 등급 · ${GRADE_LABEL_KO[grade]}` : "19~64세만 등급 산출"}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
