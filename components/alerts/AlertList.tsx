"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { ALERT_LEVEL_LABELS, ALERT_LEVEL_COLORS, type AlertLevel } from "@/lib/types";
import { formatDate, cn } from "@/lib/utils";

type Alert = {
  id: number;
  code: string;
  level: AlertLevel;
  message: string;
  status: string;
  snoozedUntil: string | null;
  resolutionNote: string | null;
  conditionCleared: boolean;
  createdAt: string;
  client: { id: number; name: string };
};

export default function AlertList({ alerts }: { alerts: Alert[] }) {
  const router = useRouter();
  const [recomputing, setRecomputing] = useState(false);
  const [noteDrafts, setNoteDrafts] = useState<Record<number, string>>({});

  const recompute = async () => {
    setRecomputing(true);
    await fetch("/api/alerts/recompute", { method: "POST" });
    setRecomputing(false);
    router.refresh();
  };

  const act = async (id: number, body: Record<string, unknown>) => {
    await fetch(`/api/alerts/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, resolutionNote: noteDrafts[id] }),
    });
    router.refresh();
  };

  return (
    <div className="space-y-4">
      <button
        onClick={recompute}
        disabled={recomputing}
        className="flex items-center gap-1.5 text-xs font-medium text-indigo-600 py-1.5 px-3 rounded-lg hover:bg-indigo-50 disabled:opacity-50 transition-colors"
      >
        <RefreshCw size={13} className={recomputing ? "animate-spin" : ""} />
        다시 계산
      </button>

      {alerts.length === 0 ? (
        <div className="bg-gray-50 rounded-2xl p-12 text-center">
          <p className="text-gray-400">처리할 알림이 없어요</p>
        </div>
      ) : (
        <div className="space-y-3">
          {alerts.map((a) => (
            <div key={a.id} className="bg-gray-50 rounded-2xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={cn("text-[11px] font-semibold px-2 py-0.5 rounded-full border", ALERT_LEVEL_COLORS[a.level])}>
                      {ALERT_LEVEL_LABELS[a.level]}
                    </span>
                    <span className="text-[11px] text-gray-400">{a.code}</span>
                    {a.conditionCleared && (
                      <span className="text-[11px] text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">조건 해소됨</span>
                    )}
                  </div>
                  <Link href={`/clients/${a.client.id}`} className="text-[15px] font-semibold text-gray-900 hover:underline">
                    {a.client.name}
                  </Link>
                  <p className="text-sm text-gray-700 mt-0.5">{a.message}</p>
                  <p className="text-[11px] text-gray-400 mt-0.5">{formatDate(a.createdAt.slice(0, 10))}</p>
                </div>
              </div>

              {a.status === "open" ? (
                <>
                  <input
                    value={noteDrafts[a.id] ?? ""}
                    onChange={(e) => setNoteDrafts((d) => ({ ...d, [a.id]: e.target.value }))}
                    placeholder="연락 결과 한 줄 (선택)"
                    className="w-full px-3 py-1.5 border border-gray-200 rounded-lg text-xs bg-white"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => act(a.id, { status: "done" })} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-900 text-white">
                      연락 완료
                    </button>
                    <button onClick={() => act(a.id, { status: "snoozed", snoozeDays: 1 })} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-gray-200 text-gray-600">
                      나중에(1일)
                    </button>
                    <button onClick={() => act(a.id, { status: "snoozed", snoozeDays: 3 })} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-gray-200 text-gray-600">
                      나중에(3일)
                    </button>
                    <button onClick={() => act(a.id, { status: "snoozed", snoozeDays: 7 })} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-gray-200 text-gray-600">
                      나중에(7일)
                    </button>
                    <button onClick={() => act(a.id, { status: "dismissed" })} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-gray-200 text-gray-600">
                      해당 없음
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-gray-500">
                    {a.status === "snoozed" && a.snoozedUntil && `${formatDate(a.snoozedUntil)}까지 보류`}
                    {a.status === "done" && "연락 완료 처리됨"}
                    {a.status === "dismissed" && "해당 없음 처리됨"}
                    {a.resolutionNote && ` · ${a.resolutionNote}`}
                  </p>
                  <button onClick={() => act(a.id, { status: "open" })} className="text-xs text-gray-400 hover:text-gray-600 shrink-0">
                    다시 열기
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
