"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { formatDate, cn } from "@/lib/utils";

type Package = { id: number; totalSessions: number; startDate: string; expiryDate: string | null; memo: string | null; usedSessions: number };

const todayStr = () => new Date().toISOString().slice(0, 10);

export default function PackagePanel({ clientId, packages }: { clientId: number; packages: Package[] }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ totalSessions: "20", startDate: todayStr(), expiryDate: "", memo: "" });
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    await fetch(`/api/clients/${clientId}/packages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        totalSessions: Number(form.totalSessions),
        startDate: form.startDate,
        expiryDate: form.expiryDate || null,
        memo: form.memo || null,
      }),
    });
    setSaving(false);
    setAdding(false);
    setForm({ totalSessions: "20", startDate: todayStr(), expiryDate: "", memo: "" });
    router.refresh();
  };

  const remove = async (id: number) => {
    if (!confirm("이 이용권을 삭제하시겠습니까?")) return;
    await fetch(`/api/packages/${id}`, { method: "DELETE" });
    router.refresh();
  };

  return (
    <div className="bg-gray-50 rounded-2xl p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-semibold text-gray-700">이용권</h4>
        <button type="button" onClick={() => setAdding((v) => !v)} className="flex items-center gap-1 text-xs font-medium text-indigo-600">
          <Plus size={14} /> 추가
        </button>
      </div>

      {adding && (
        <div className="bg-white rounded-xl p-3 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <Field label="총 회차">
              <input
                type="number"
                value={form.totalSessions}
                onChange={(e) => setForm((f) => ({ ...f, totalSessions: e.target.value }))}
                className="w-full px-2 py-1.5 border border-gray-200 rounded-lg text-sm"
              />
            </Field>
            <Field label="시작일">
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
                className="w-full px-2 py-1.5 border border-gray-200 rounded-lg text-sm"
              />
            </Field>
            <Field label="만료일 (선택)">
              <input
                type="date"
                value={form.expiryDate}
                onChange={(e) => setForm((f) => ({ ...f, expiryDate: e.target.value }))}
                className="w-full px-2 py-1.5 border border-gray-200 rounded-lg text-sm"
              />
            </Field>
            <Field label="메모">
              <input
                value={form.memo}
                onChange={(e) => setForm((f) => ({ ...f, memo: e.target.value }))}
                className="w-full px-2 py-1.5 border border-gray-200 rounded-lg text-sm"
              />
            </Field>
          </div>
          <button
            onClick={save}
            disabled={saving}
            className="w-full py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium disabled:opacity-50"
          >
            {saving ? "저장 중..." : "저장"}
          </button>
        </div>
      )}

      {packages.length === 0 ? (
        <p className="text-xs text-gray-400">등록된 이용권이 없어요.</p>
      ) : (
        <div className="space-y-2">
          {packages.map((p) => {
            const remaining = p.totalSessions - p.usedSessions;
            return (
              <div key={p.id} className="bg-white rounded-xl px-3 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-900">
                    총 {p.totalSessions}회 ·{" "}
                    <span className={cn(remaining <= 3 ? "text-rose-500" : "text-gray-700")}>잔여 {remaining}회</span>
                  </p>
                  <p className="text-[11px] text-gray-400">
                    {formatDate(p.startDate)} 시작{p.expiryDate ? ` · ${formatDate(p.expiryDate)} 만료` : ""}
                  </p>
                </div>
                <button onClick={() => remove(p.id)} className="p-1.5 text-gray-300 hover:text-red-500 transition-colors shrink-0">
                  <Trash2 size={14} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <label className="text-[11px] font-medium text-gray-500">{label}</label>
      {children}
    </div>
  );
}
