import type { ExerciseVolume } from "@/lib/monthlyReport";

const kg = (n: number) => `${Math.round(n).toLocaleString("ko-KR")}kg`;

function change(current: number, previous: number | null): { text: string; up: boolean } | null {
  if (!previous) return null;
  const pct = Math.round(((current - previous) / previous) * 100);
  if (pct === 0) return { text: "지난달과 같음", up: false };
  return { text: `지난달보다 ${pct > 0 ? "+" : ""}${pct}%`, up: pct > 0 };
}

// 볼륨(중량 × 횟수의 합). 운동별 변화는 수업 횟수가 달라도 비교되도록 수업 1회 평균으로 본다
export default function VolumeSection({ total, previousTotal, exercises, limit }: {
  total: number;
  previousTotal: number | null;
  exercises: ExerciseVolume[];
  limit?: number;
}) {
  if (total <= 0) return null;
  const shown = limit ? exercises.slice(0, limit) : exercises;
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold text-gray-700">총 볼륨 (중량 × 횟수)</p>
      <div className="bg-white rounded-xl p-4 space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-2xl font-bold text-gray-900">{kg(total)}</p>
          {!!previousTotal && <p className="text-xs text-gray-500">지난달 {kg(previousTotal)}</p>}
        </div>
        <div className="border-t border-gray-100 pt-3 space-y-2">
          <p className="text-[11px] text-gray-400">운동별 볼륨 · 수업 1회 평균</p>
          {shown.map((e) => {
            const diff = change(e.perSession, e.previousPerSession);
            return (
              <div key={e.name} className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-gray-700 break-keep">{e.name}</span>
                <span className="shrink-0 text-right">
                  <span className="font-semibold text-gray-900">{kg(e.perSession)}</span>
                  {diff && <span className={`ml-2 text-xs ${diff.up ? "text-emerald-600" : "text-gray-500"}`}>{diff.text}</span>}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
