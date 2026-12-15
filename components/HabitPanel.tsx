"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { mondayOf, todayLocal, formatDate } from "@/lib/utils";

type WeeklyRow = { weekStart: string; count: number };
type DailyWeightRow = { id: number; date: string; weightKg: number };

export default function HabitPanel({
  clientId,
  weeklyExercise,
  dailyWeights,
  sensitiveHealthAgreed,
}: {
  clientId: number;
  weeklyExercise: WeeklyRow[];
  dailyWeights: DailyWeightRow[];
  sensitiveHealthAgreed: boolean;
}) {
  const router = useRouter();
  const thisWeek = mondayOf(todayLocal());
  const currentCount = weeklyExercise.find((w) => w.weekStart === thisWeek)?.count ?? 0;
  const [savingWeekly, setSavingWeekly] = useState(false);

  const [weightDate, setWeightDate] = useState(todayLocal());
  const [weightValue, setWeightValue] = useState("");
  const [savingWeight, setSavingWeight] = useState(false);

  const setWeeklyCount = async (count: number) => {
    setSavingWeekly(true);
    await fetch(`/api/clients/${clientId}/weekly-exercise`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ weekStart: thisWeek, count }),
    });
    setSavingWeekly(false);
    router.refresh();
  };

  const addWeight = async () => {
    const val = Number(weightValue);
    if (!val) return;
    setSavingWeight(true);
    await fetch(`/api/clients/${clientId}/daily-weights`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: weightDate, weightKg: val }),
    });
    setSavingWeight(false);
    setWeightValue("");
    router.refresh();
  };

  const removeWeight = async (id: number) => {
    await fetch(`/api/daily-weights/${id}`, { method: "DELETE" });
    router.refresh();
  };

  const recentWeights = [...dailyWeights].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7);

  return (
    <div className="bg-gray-50 rounded-2xl p-5 space-y-4">
      <h4 className="text-sm font-semibold text-gray-700">습관</h4>

      {!sensitiveHealthAgreed && (
        <p className="text-xs text-amber-600 bg-amber-50 rounded-lg px-3 py-2">
          건강정보(민감정보) 수집·이용 동의가 없어 새 기록 입력이 제한됩니다. 아래 동의 항목에서 동의를 받은 뒤 입력해주세요.
        </p>
      )}

      <div className="space-y-1.5">
        <p className="text-xs font-medium text-gray-500">이번 주({formatDate(thisWeek)}~) 개인 운동 횟수</p>
        <div className="flex gap-1.5">
          {Array.from({ length: 8 }, (_, i) => i).map((n) => (
            <button
              key={n}
              type="button"
              disabled={savingWeekly || !sensitiveHealthAgreed}
              onClick={() => setWeeklyCount(n)}
              className={`w-8 h-8 rounded-lg text-xs font-semibold border transition-colors disabled:opacity-50 ${
                currentCount === n ? "bg-indigo-600 text-white border-indigo-600" : "bg-white border-gray-200 text-gray-500"
              }`}
            >
              {n}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="text-xs font-medium text-gray-500">아침 체중</p>
        {sensitiveHealthAgreed && (
          <div className="flex gap-2">
            <input type="date" value={weightDate} onChange={(e) => setWeightDate(e.target.value)} className="px-2 py-1.5 border border-gray-200 rounded-lg text-xs bg-white" />
            <input
              type="number"
              step={0.1}
              value={weightValue}
              onChange={(e) => setWeightValue(e.target.value)}
              placeholder="kg"
              className="w-20 px-2 py-1.5 border border-gray-200 rounded-lg text-xs bg-white"
            />
            <button onClick={addWeight} disabled={savingWeight} className="px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-medium disabled:opacity-50">
              기록
            </button>
          </div>
        )}
        {recentWeights.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {recentWeights.map((w) => (
              <span key={w.id} className="flex items-center gap-1 text-[11px] bg-white border border-gray-200 rounded-full pl-2 pr-1 py-0.5 text-gray-600">
                {formatDate(w.date).slice(5)} · {w.weightKg}kg
                <button onClick={() => removeWeight(w.id)} className="text-gray-300 hover:text-red-500">
                  <Trash2 size={10} />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
