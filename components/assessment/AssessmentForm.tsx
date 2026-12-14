"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Image as ImageIcon, Trash2 } from "lucide-react";
import {
  ASSESSMENT_STATUS_LABELS, ASSESSMENT_STATUS_ORDER, ROADMAP_STAGE_META,
  emptyMovementAssessmentItems, emptyRoadmapStages,
  type MovementAssessmentItem, type RoadmapStage,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import AssessmentExportModal from "./AssessmentExportModal";

type Props = {
  clientId: number;
  clientName: string;
  mode: "create" | "edit";
  assessmentId?: number;
  initial?: {
    date: string;
    items: MovementAssessmentItem[];
    strengths: string[];
    priorities: string[];
    goal: string | null;
    stages: RoadmapStage[];
  };
};

const todayStr = () => new Date().toISOString().slice(0, 10);

function formatDotDate(iso: string) {
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${y}. ${Number(m)}. ${Number(d)}`;
}

// 로드맵 단계 입력칸을 하나로 통일: 1번째 줄=제목, 그 다음 줄=설명, #으로 시작하는 줄=태그
function stageToText(s: RoadmapStage): string {
  const lines = [s.title, s.description].filter((l) => l.length > 0);
  if (s.tags.length > 0) lines.push(s.tags.map((t) => `#${t}`).join(" "));
  return lines.join("\n");
}

function textToStage(text: string): RoadmapStage {
  const lines = text.split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
  const tagLineIdx = lines.findIndex((l) => l.startsWith("#"));
  const tags = tagLineIdx >= 0 ? lines[tagLineIdx].split(/\s+/).map((t) => t.replace(/^#/, "")).filter(Boolean) : [];
  const contentLines = tagLineIdx >= 0 ? lines.slice(0, tagLineIdx) : lines;
  return { title: contentLines[0] ?? "", description: contentLines.slice(1).join(" "), tags };
}

function toStageTexts(stages: RoadmapStage[]): string[] {
  const base = stages.length === 3 ? stages : emptyRoadmapStages();
  return base.map(stageToText);
}

export default function AssessmentForm({ clientId, clientName, mode, assessmentId, initial }: Props) {
  const router = useRouter();
  const [date, setDate] = useState(initial?.date ?? todayStr());
  const [items, setItems] = useState<MovementAssessmentItem[]>(initial?.items?.length === 6 ? initial.items : emptyMovementAssessmentItems());
  const [strengthsText, setStrengthsText] = useState((initial?.strengths ?? []).join("\n"));
  const [prioritiesText, setPrioritiesText] = useState((initial?.priorities ?? []).join("\n"));
  const [goal, setGoal] = useState(initial?.goal ?? "");
  const [stageTexts, setStageTexts] = useState<string[]>(toStageTexts(initial?.stages ?? []));
  const [saving, setSaving] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [savedOnce, setSavedOnce] = useState(mode === "edit");

  const updateItem = (i: number, patch: Partial<MovementAssessmentItem>) => {
    setItems((prev) => prev.map((it, idx) => (idx === i ? { ...it, ...patch } : it)));
  };

  const updateStageText = (i: number, text: string) => {
    setStageTexts((prev) => prev.map((s, idx) => (idx === i ? text : s)));
  };

  const buildPayload = () => ({
    date,
    items,
    strengths: strengthsText.split("\n").map((s) => s.trim()).filter(Boolean),
    priorities: prioritiesText.split("\n").map((s) => s.trim()).filter(Boolean),
    goal,
    stages: stageTexts.map(textToStage),
  });

  const save = async () => {
    setSaving(true);
    try {
      const url = mode === "create" ? `/api/clients/${clientId}/assessments` : `/api/clients/${clientId}/assessments/${assessmentId}`;
      const method = mode === "create" ? "POST" : "PUT";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload()),
      });
      const saved = await res.json();
      setSavedOnce(true);
      if (mode === "create" && saved?.id) {
        router.replace(`/clients/${clientId}/assessment/${saved.id}/edit`);
      } else {
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!assessmentId) return;
    if (!confirm("이 평가 기록을 삭제하시겠습니까?")) return;
    await fetch(`/api/clients/${clientId}/assessments/${assessmentId}`, { method: "DELETE" });
    router.push(`/clients/${clientId}`);
    router.refresh();
  };

  const payload = buildPayload();

  return (
    <div className="max-w-2xl mx-auto px-5 pb-28 pt-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs text-gray-400">{clientName} 회원님</p>
          <h1 className="text-xl font-bold text-gray-900">움직임평가 & 운동 로드맵</h1>
        </div>
        <Link href={`/clients/${clientId}`} className="text-sm text-gray-400 hover:text-gray-600">닫기</Link>
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-medium text-gray-500">평가일</label>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </div>

      {/* 항목별 결과 */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-gray-700">항목별 결과</h2>
        <div className="space-y-3">
          {items.map((item, i) => (
            <div key={item.name} className="bg-gray-50 rounded-2xl p-4 space-y-2.5">
              <p className="text-sm font-semibold text-gray-900">{item.name}</p>
              <input
                value={item.comment}
                onChange={(e) => updateItem(i, { comment: e.target.value })}
                placeholder="관찰 내용 (예: 내려갈 때 무릎이 안쪽으로 살짝 모여요)"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <div className="flex gap-1.5">
                {ASSESSMENT_STATUS_ORDER.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => updateItem(i, { status: s })}
                    className={cn(
                      "flex-1 py-1.5 rounded-lg text-xs font-medium transition-colors",
                      item.status === s ? "bg-indigo-600 text-white" : "bg-white text-gray-500 border border-gray-200"
                    )}
                  >
                    {ASSESSMENT_STATUS_LABELS[s]}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 잘하는 점 / 먼저 할 것 */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-gray-500">이미 잘하고 계신 점 (한 줄에 하나씩)</label>
          <textarea
            value={strengthsText}
            onChange={(e) => setStrengthsText(e.target.value)}
            rows={3}
            placeholder={"엉덩이를 쓰는 감각이 좋아요\n어깨가 부드럽게 움직여요"}
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-gray-500">먼저 함께 할 것 (한 줄에 하나씩)</label>
          <textarea
            value={prioritiesText}
            onChange={(e) => setPrioritiesText(e.target.value)}
            rows={3}
            placeholder={"무릎 방향 잡고 앉기\n숨 쉬면서 버티기"}
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </section>

      {/* 목표 */}
      <section className="space-y-1.5">
        <label className="text-xs font-medium text-gray-500">회원님이 말씀하신 목표</label>
        <input
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          placeholder="계단을 무릎 걱정 없이 편하게 오르내리기"
          className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </section>

      {/* 12주 로드맵 */}
      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-gray-700">12주 로드맵</h2>
          <p className="text-xs text-gray-400 mt-0.5">첫 줄: 제목 · 둘째 줄부터: 설명 · #으로 시작하면 태그</p>
        </div>
        <div className="space-y-3">
          {stageTexts.map((text, i) => (
            <div key={i} className="bg-gray-50 rounded-2xl p-4 space-y-2">
              <p className="text-xs font-semibold text-gray-500">{ROADMAP_STAGE_META[i].phase} · {ROADMAP_STAGE_META[i].weekRange}</p>
              <textarea
                value={text}
                onChange={(e) => updateStageText(i, e.target.value)}
                rows={5}
                placeholder={"편하게 움직이기\n몸이 운동에 적응하는 시기예요. 무게보다 바른 움직임을 먼저 익혀요.\n#숨쉬며버티기 #무릎방향잡고앉기 #한발균형"}
                className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          ))}
        </div>
      </section>

      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 p-4 flex gap-2 lg:static lg:border-0 lg:p-0">
        {mode === "edit" && (
          <button onClick={remove} className="px-4 py-3 rounded-xl border border-gray-200 text-gray-500 hover:bg-gray-50 transition-colors">
            <Trash2 size={16} />
          </button>
        )}
        {savedOnce && (
          <button
            onClick={() => setExportOpen(true)}
            className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-indigo-200 text-indigo-600 font-medium text-sm hover:bg-indigo-50 transition-colors"
          >
            <ImageIcon size={16} /> 이미지로
          </button>
        )}
        <button
          onClick={save}
          disabled={saving}
          className="flex-1 py-3 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700 disabled:opacity-60 transition-colors"
        >
          {saving ? "저장 중..." : "저장"}
        </button>
      </div>

      {exportOpen && (
        <AssessmentExportModal
          clientName={clientName}
          date={formatDotDate(date)}
          items={payload.items}
          strengths={payload.strengths}
          priorities={payload.priorities}
          goal={payload.goal}
          stages={payload.stages}
          onClose={() => setExportOpen(false)}
        />
      )}
    </div>
  );
}
