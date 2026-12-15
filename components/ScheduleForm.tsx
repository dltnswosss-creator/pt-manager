"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Trash2, CheckCircle } from "lucide-react";

type Location = { id: number; name: string; color: string; address: string | null };
type Client = { id: number; name: string };

type ScheduleData = {
  id?: number;
  date: string;
  startTime: string;
  endTime: string;
  type: string;
  status: string;
  clientId: number | null;
  participants: string[];
  locationId: number | null;
  memo: string;
  cancelReason: string | null;
  painNrs: number | null;
  painLocation: string;
  fearScore: number | null;
  sessionRpe: number | null;
  conditionNote: string;
};

type Props = {
  initial?: Partial<ScheduleData>;
  mode: "create" | "edit";
};

const defaultForm = (): ScheduleData => ({
  date: new Date().toISOString().split("T")[0],
  startTime: "10:00",
  endTime: "11:00",
  type: "individual",
  status: "scheduled",
  clientId: null,
  participants: [],
  locationId: null,
  memo: "",
  cancelReason: null,
  painNrs: null,
  painLocation: "",
  fearScore: null,
  sessionRpe: null,
  conditionNote: "",
});

export default function ScheduleForm({ initial, mode }: Props) {
  const router = useRouter();
  const [form, setForm] = useState<ScheduleData>({ ...defaultForm(), ...initial });
  const [locations, setLocations] = useState<Location[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [sensitiveHealthAgreed, setSensitiveHealthAgreed] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch("/api/locations").then((r) => r.json()),
      fetch("/api/clients").then((r) => r.json()),
    ]).then(([locs, cls]) => {
      setLocations(locs);
      setClients(cls);
    });
  }, []);

  // 통증·두려움·RPE 등 주관 지표는 "건강정보(민감정보) 수집·이용" 동의가 있어야 입력 가능
  useEffect(() => {
    if (!form.clientId) {
      setSensitiveHealthAgreed(true);
      return;
    }
    fetch(`/api/clients/${form.clientId}/consents`)
      .then((r) => r.json())
      .then((consents: { type: string; agreed: boolean }[]) => {
        setSensitiveHealthAgreed(consents.some((c) => c.type === "sensitive_health" && c.agreed));
      })
      .catch(() => setSensitiveHealthAgreed(true));
  }, [form.clientId]);

  function set<K extends keyof ScheduleData>(key: K, value: ScheduleData[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    const payload = {
      ...form,
      participants: [],
    };

    try {
      if (mode === "create") {
        await fetch("/api/schedules", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        await fetch(`/api/schedules/${form.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      }
      router.push("/schedule");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete() {
    if (!confirm("이 일정을 삭제하시겠습니까?")) return;
    await fetch(`/api/schedules/${form.id}`, { method: "DELETE" });
    router.push("/schedule");
    router.refresh();
  }

  async function handleComplete() {
    if (!confirm("수업을 완료 처리하고 기록을 생성하시겠습니까?")) return;
    setCompleting(true);
    try {
      const res = await fetch(`/api/schedules/${form.id}/complete`, { method: "POST" });
      const data = await res.json();
      router.push(data.redirect);
      router.refresh();
    } finally {
      setCompleting(false);
    }
  }

  async function handleCancel() {
    if (!confirm("이 일정을 취소 처리하시겠습니까?")) return;
    await fetch(`/api/schedules/${form.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "cancelled", cancelReason: form.cancelReason }),
    });
    router.push("/schedule");
    router.refresh();
  }

  async function handleNoShow() {
    if (!confirm("이 일정을 노쇼(미출석)로 처리하시겠습니까?")) return;
    await fetch(`/api/schedules/${form.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "no_show" }),
    });
    router.push("/schedule");
    router.refresh();
  }

  const isScheduled = form.status === "scheduled";

  return (
    <form onSubmit={handleSubmit} className="space-y-5 max-w-lg">
      {/* 날짜 + 시간 */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div className="col-span-2 sm:col-span-3">
          <label className="block text-xs font-medium text-gray-600 mb-1">날짜</label>
          <input
            type="date"
            required
            value={form.date}
            onChange={(e) => set("date", e.target.value)}
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">시작 시간</label>
          <input
            type="time"
            required
            value={form.startTime}
            onChange={(e) => set("startTime", e.target.value)}
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">종료 시간</label>
          <input
            type="time"
            value={form.endTime}
            onChange={(e) => set("endTime", e.target.value)}
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300"
          />
        </div>
        <div className="col-span-2 sm:col-span-1">
          <label className="block text-xs font-medium text-gray-600 mb-1">수업 유형</label>
          <select
            value={form.type}
            onChange={(e) => set("type", e.target.value)}
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300"
          >
            <option value="individual">1:1</option>
          </select>
        </div>
      </div>

      {/* 장소 */}
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">장소</label>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => set("locationId", null)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              form.locationId === null
                ? "bg-gray-800 text-white border-gray-800"
                : "border-gray-200 text-gray-500 hover:bg-gray-100"
            }`}
          >
            미지정
          </button>
          {locations.map((loc) => (
            <button
              key={loc.id}
              type="button"
              onClick={() => set("locationId", loc.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors flex items-center gap-1.5 ${
                form.locationId === loc.id
                  ? "text-white border-transparent"
                  : "border-gray-200 text-gray-600 hover:bg-gray-100"
              }`}
              style={
                form.locationId === loc.id
                  ? { backgroundColor: loc.color, borderColor: loc.color }
                  : {}
              }
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: loc.color }}
              />
              {loc.name}
            </button>
          ))}
        </div>
        {locations.length === 0 && (
          <p className="text-xs text-gray-400 mt-1">
            <a href="/schedule/locations" className="text-indigo-500 hover:underline">
              장소를 먼저 등록해주세요
            </a>
          </p>
        )}
      </div>

      {/* 회원 */}
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">회원</label>
        <select
          value={form.clientId ?? ""}
          onChange={(e) => set("clientId", e.target.value ? Number(e.target.value) : null)}
          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300"
        >
          <option value="">회원 선택</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* 메모 */}
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">메모</label>
        <textarea
          value={form.memo}
          onChange={(e) => set("memo", e.target.value)}
          rows={2}
          placeholder="특이사항, 준비물 등"
          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300 resize-none"
        />
      </div>

      {/* 빠른 입력 (30초): 출석/통증/두려움/RPE/컨디션 — 건강정보(민감정보) 동의 필요 */}
      {mode === "edit" && (
        <div className="bg-gray-50 rounded-lg p-3 space-y-3">
          <p className="text-xs font-semibold text-gray-600">빠른 입력</p>
          {!sensitiveHealthAgreed ? (
            <p className="text-xs text-amber-600 bg-amber-50 rounded-lg px-3 py-2">
              이 회원은 건강정보(민감정보) 수집·이용 동의가 없어 통증·두려움·RPE 입력이 제한됩니다. 회원 상세 &gt; 인적사항에서 동의를 받은 뒤 입력해주세요.
            </p>
          ) : (
            <>
              <ScaleField label="통증 (가장 불편한 곳 몇 점?)" value={form.painNrs} onChange={(v) => set("painNrs", v)} />
              {form.painNrs != null && form.painNrs > 0 && (
                <input
                  value={form.painLocation}
                  onChange={(e) => set("painLocation", e.target.value)}
                  placeholder="통증 부위"
                  className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-300"
                />
              )}
              <ScaleField label="오늘 운동이 얼마나 걱정되세요?" value={form.fearScore} onChange={(v) => set("fearScore", v)} />
              <ScaleField label="세션 RPE (수업 후 체감 강도)" value={form.sessionRpe} onChange={(v) => set("sessionRpe", v)} />
              <input
                value={form.conditionNote}
                onChange={(e) => set("conditionNote", e.target.value)}
                placeholder="컨디션 한 줄 (수면·피로 등)"
                className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-300"
              />
            </>
          )}
        </div>
      )}

      {/* 취소 사유 (취소 처리 전에 선택) */}
      {mode === "edit" && isScheduled && (
        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-gray-600">취소 시 사유 (취소 버튼 전에 선택)</label>
          <div className="flex flex-wrap gap-2">
            {[
              { value: "work", label: "업무/일정" },
              { value: "pain", label: "통증" },
              { value: "condition", label: "컨디션" },
              { value: "other", label: "기타" },
            ].map((r) => (
              <button
                key={r.value}
                type="button"
                onClick={() => set("cancelReason", form.cancelReason === r.value ? null : r.value)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  form.cancelReason === r.value ? "bg-gray-800 text-white border-gray-800" : "border-gray-200 text-gray-500 hover:bg-gray-100"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 상태 표시 (수정 시) */}
      {mode === "edit" && !isScheduled && (
        <div
          className={`text-sm font-medium px-3 py-2 rounded-lg ${
            form.status === "completed"
              ? "bg-emerald-50 text-emerald-700"
              : "bg-gray-100 text-gray-500"
          }`}
        >
          {form.status === "completed" ? "완료된 일정" : "취소된 일정"}
        </div>
      )}

      {/* 버튼 */}
      <div className="flex items-center gap-2 pt-2">
        <button
          type="submit"
          disabled={loading}
          className="flex-1 bg-indigo-600 text-white py-2.5 rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 transition-colors"
        >
          {loading ? "저장 중..." : mode === "create" ? "일정 등록" : "수정 저장"}
        </button>

        {mode === "edit" && isScheduled && (
          <>
            <button
              type="button"
              onClick={handleComplete}
              disabled={completing}
              className="flex items-center gap-1.5 px-4 py-2.5 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 disabled:opacity-50 transition-colors"
            >
              <CheckCircle size={15} />
              완료
            </button>
            <button
              type="button"
              onClick={handleCancel}
              className="px-4 py-2.5 border border-gray-200 text-gray-500 rounded-lg text-sm font-medium hover:bg-gray-100 transition-colors"
            >
              취소
            </button>
            <button
              type="button"
              onClick={handleNoShow}
              className="px-4 py-2.5 border border-gray-200 text-gray-500 rounded-lg text-sm font-medium hover:bg-gray-100 transition-colors"
            >
              노쇼
            </button>
          </>
        )}

        {mode === "edit" && (
          <button
            type="button"
            onClick={handleDelete}
            className="p-2.5 border border-red-200 text-red-400 rounded-lg hover:bg-red-50 transition-colors"
          >
            <Trash2 size={16} />
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={() => router.back()}
        className="w-full text-xs text-gray-400 hover:text-gray-600 py-1 transition-colors"
      >
        취소하고 돌아가기
      </button>
    </form>
  );
}

// 0~10 숫자 버튼 스케일 — 같은 값을 다시 누르면 입력 취소(null)
function ScaleField({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <div className="space-y-1">
      <label className="block text-xs font-medium text-gray-600">{label}</label>
      <div className="flex flex-wrap gap-1">
        {Array.from({ length: 11 }, (_, i) => i).map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(value === n ? null : n)}
            className={`w-7 h-7 rounded-md text-xs font-semibold border transition-colors ${
              value === n ? "bg-indigo-600 text-white border-indigo-600" : "border-gray-200 text-gray-500 hover:bg-gray-100"
            }`}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}
