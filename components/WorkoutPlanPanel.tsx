"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, Plus, Pencil, Trash2 } from "lucide-react";
import { parseQuickInput, type QuickExerciseInput } from "@/lib/quickInput";
import { formatDate } from "@/lib/utils";

// 수업 전에 미리 적어 두는 그날 운동 계획. 날짜별로 하나씩만 저장되고(다시 저장하면 덮어씀),
// 그 날짜의 수업 기록을 작성할 때(SessionForm) 계획 대비 실제 수행을 비교해 보여주는 데 쓰인다.

type Plan = { id: number; date: string; exercises: QuickExerciseInput[] };

const todayStr = () => new Date().toISOString().slice(0, 10);

const lineFromExercise = (e: QuickExerciseInput) => {
  const parts = [e.name];
  if (e.weight) parts.push(`${e.weight}${e.unit}`);
  if (e.reps) parts.push(`${e.reps}reps`);
  if (e.sets) parts.push(`${e.sets}sets`);
  return parts.join(" / ");
};

export default function WorkoutPlanPanel({
  clientId,
  plans,
  knownExercises,
}: {
  clientId: number;
  plans: Plan[];
  knownExercises: string[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [editingDate, setEditingDate] = useState<string | null>(null);
  const [date, setDate] = useState(todayStr());
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);

  const startAdd = () => {
    setEditingDate(null);
    setDate(todayStr());
    setText("");
    setOpen(true);
  };

  const startEdit = (plan: Plan) => {
    setEditingDate(plan.date);
    setDate(plan.date);
    setText(plan.exercises.map(lineFromExercise).join("\n"));
    setOpen(true);
  };

  const save = async () => {
    const exercises = parseQuickInput(text, knownExercises);
    if (!date || exercises.length === 0) return;
    setSaving(true);
    await fetch(`/api/clients/${clientId}/plan`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date, exercises }),
    });
    setSaving(false);
    setOpen(false);
    router.refresh();
  };

  const remove = async (planDate: string) => {
    if (!confirm("이 계획을 삭제하시겠습니까?")) return;
    await fetch(`/api/clients/${clientId}/plan?date=${planDate}`, { method: "DELETE" });
    router.refresh();
  };

  return (
    <div className="bg-gray-50 rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-1.5">
          <CalendarClock size={15} className="text-gray-500" /> 수업 계획
        </h3>
        <button
          type="button"
          onClick={startAdd}
          className="flex items-center gap-1.5 text-xs text-indigo-600 font-medium py-1.5 px-3 rounded-lg hover:bg-indigo-100 active:bg-indigo-200 transition-colors"
        >
          <Plus size={14} /> 계획 추가
        </button>
      </div>

      {plans.length === 0 && !open && (
        <p className="text-xs text-gray-400">다음 수업 전에 미리 할 운동을 적어두면, 기록할 때 실제 수행과 비교해서 보여줘요.</p>
      )}

      {plans.length > 0 && (
        <div className="space-y-2">
          {plans.map((p) => (
            <div key={p.id} className="bg-white rounded-xl p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-gray-700">{formatDate(p.date)}</span>
                <div className="flex items-center gap-0.5">
                  <button type="button" onClick={() => startEdit(p)} className="p-1.5 text-gray-300 hover:text-indigo-500 transition-colors">
                    <Pencil size={13} />
                  </button>
                  <button type="button" onClick={() => remove(p.date)} className="p-1.5 text-gray-300 hover:text-red-400 transition-colors">
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
              <p className="text-xs text-gray-500">
                {p.exercises.map((e) => e.name).join(" · ")}
              </p>
            </div>
          ))}
        </div>
      )}

      {open && (
        <div className="bg-indigo-50/60 border border-indigo-100 rounded-xl p-3 space-y-2">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            disabled={!!editingDate}
            className="w-full px-3 py-2 border border-indigo-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-gray-100 disabled:text-gray-500"
          />
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="w-full h-32 px-3 py-2.5 border border-indigo-200 rounded-xl text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white resize-none"
            placeholder={"스쿼트 / 20kg / 12reps\n데드리프트 / 30kg / 10reps\n플랭크"}
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="text-xs text-gray-500 font-medium py-2 px-3 rounded-lg hover:bg-white transition-colors">
              취소
            </button>
            <button
              type="button"
              onClick={save}
              disabled={saving || !text.trim()}
              className="text-xs text-white font-medium py-2 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 disabled:opacity-40 transition-colors"
            >
              {saving ? "저장 중..." : "저장"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
