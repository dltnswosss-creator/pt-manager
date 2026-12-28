"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronDown, ChevronUp, Image as ImageIcon, Plus, Trash2, X } from "lucide-react";
import { ROADMAP_STAGE_META } from "@/lib/types";
import {
  BASIC_MOVEMENT_GROUP, CUSTOM_TEST_GROUP, REPORT_KIND_META, TEST_CATALOG, TEST_RESULT_LABELS, TEST_RESULT_ORDER,
  displayName, emptyTrialReportContent, sortTests,
  type ReportKind, type TrialFinding, type TrialNote, type TrialReportContent, type TrialTest,
} from "@/lib/trialReport";
import { cn } from "@/lib/utils";
import { FIGURES, FigureView, getFigure, type FigureParams } from "./figures";
import TrialReportExportModal from "./TrialReportExportModal";
import type { TrialReportData } from "./TrialReportPages";

type ClientOption = { id: number; name: string };

type Props = {
  mode: "create" | "edit";
  reportId?: number;
  // 새로 만들 때: kind=member면 회원 움직임 평가 (client로 회원 지정)
  kind?: ReportKind;
  client?: ClientOption | null;
  initial?: { name: string; date: string; kind: ReportKind; clientId: number | null; content: TrialReportContent };
  // 회원 평가의 회원 선택 / 체험 리포트의 "회원에 연결"
  clients: ClientOption[];
};

const STAGE_PLACEHOLDERS = [
  "골반 정렬 되찾기\n호흡과 코어로 골반을 중립에 두는 감각을 익혀요.",
  "고관절 움직임 넓히기\n제한된 방향의 가동성을 늘리고 좌우 균형을 맞춰요.",
  "힘 쓰는 몸 만들기\n바른 정렬을 유지한 채 근력 운동 강도를 올려요.",
];

const todayStr =() => new Date().toISOString().slice(0, 10);
const inputCls =
  "w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500";

function newFinding(figureKey: string | null): TrialFinding {
  const def = figureKey ? getFigure(figureKey) : undefined;
  if (!def) return { figure: null, params: {}, title: "", description: "", auto: false };
  const params = { ...def.defaults };
  return { figure: def.key, params, ...def.summary(params), auto: true };
}

// 그림/값이 바뀌었을 때: 자동 문구 모드면 제목·설명도 같이 갱신
function withFigure(f: TrialFinding, figure: string | null, params: FigureParams): TrialFinding {
  const def = figure ? getFigure(figure) : undefined;
  if (!def) return { ...f, figure: null, params: {} };
  const next = { ...f, figure, params };
  return f.auto ? { ...next, ...def.summary({ ...def.defaults, ...params }) } : next;
}

function FindingEditor({
  finding,
  onChange,
  onRemove,
  onMove,
  index,
  total,
}: {
  finding: TrialFinding;
  onChange: (f: TrialFinding) => void;
  onRemove: () => void;
  onMove: (dir: -1 | 1) => void;
  index: number;
  total: number;
}) {
  const def = finding.figure ? getFigure(finding.figure) : undefined;
  const params = def ? { ...def.defaults, ...finding.params } : {};

  return (
    <div className="bg-gray-50 rounded-2xl p-4 space-y-3">
      <div className="flex items-center gap-2">
        <select
          value={finding.figure ?? ""}
          onChange={(e) => {
            const key = e.target.value || null;
            const nextDef = key ? getFigure(key) : undefined;
            onChange(withFigure(finding, key, nextDef ? { ...nextDef.defaults } : {}));
          }}
          className={cn(inputCls, "flex-1 bg-white")}
        >
          <option value="">그림 없음 (글만)</option>
          {FIGURES.map((f) => (
            <option key={f.key} value={f.key}>{f.label}</option>
          ))}
        </select>
        <button type="button" disabled={index === 0} onClick={() => onMove(-1)} className="p-2 text-gray-400 disabled:opacity-30">
          <ChevronUp size={18} />
        </button>
        <button type="button" disabled={index === total - 1} onClick={() => onMove(1)} className="p-2 text-gray-400 disabled:opacity-30">
          <ChevronDown size={18} />
        </button>
        <button type="button" onClick={onRemove} className="p-2 text-gray-400 hover:text-red-500">
          <X size={18} />
        </button>
      </div>

      {def && (
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_220px] gap-3 items-start">
          <div className="bg-white rounded-xl p-3 border border-gray-100">
            <FigureView kind={def.key} params={params} />
          </div>
          <div className="space-y-2.5">
            {def.fields.map((field) => (
              <div key={field.key} className="space-y-1">
                <p className="text-xs font-medium text-gray-500">{field.label}</p>
                {field.options.length > 4 ? (
                  <select
                    value={String(params[field.key])}
                    onChange={(e) => {
                      const opt = field.options.find((o) => String(o.value) === e.target.value);
                      if (opt) onChange(withFigure(finding, def.key, { ...params, [field.key]: opt.value }));
                    }}
                    className={cn(inputCls, "bg-white")}
                  >
                    {field.options.map((o) => (
                      <option key={String(o.value)} value={String(o.value)}>{o.label}</option>
                    ))}
                  </select>
                ) : (
                  <div className="flex gap-1">
                    {field.options.map((o) => (
                      <button
                        key={String(o.value)}
                        type="button"
                        onClick={() => onChange(withFigure(finding, def.key, { ...params, [field.key]: o.value }))}
                        className={cn(
                          "flex-1 py-1.5 rounded-lg text-xs font-medium transition-colors",
                          String(params[field.key]) === String(o.value)
                            ? "bg-indigo-600 text-white"
                            : "bg-white text-gray-500 border border-gray-200"
                        )}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <input
        value={finding.title}
        onChange={(e) => onChange({ ...finding, title: e.target.value, auto: false })}
        placeholder="제목 (예: 전방 경사 체형)"
        className={cn(inputCls, "bg-white font-semibold")}
      />
      <textarea
        value={finding.description}
        onChange={(e) => onChange({ ...finding, description: e.target.value, auto: false })}
        rows={3}
        placeholder={"설명 — 줄바꿈하면 문단이 나뉘어요. **강조할 부분**은 별표 두 개로 감싸세요."}
        className={cn(inputCls, "bg-white leading-relaxed")}
      />
      {def && !finding.auto && (
        <button
          type="button"
          onClick={() => onChange({ ...finding, ...def.summary(params), auto: true })}
          className="text-xs text-indigo-600 font-medium"
        >
          자동 문구로 되돌리기
        </button>
      )}
    </div>
  );
}

function FindingSection({
  title,
  hint,
  findings,
  defaultFigure,
  onChange,
}: {
  title: string;
  hint: string;
  findings: TrialFinding[];
  defaultFigure: string;
  onChange: (f: TrialFinding[]) => void;
}) {
  const move = (i: number, dir: -1 | 1) => {
    const next = [...findings];
    const j = i + dir;
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-sm font-semibold text-gray-700">{title}</h2>
        <p className="text-xs text-gray-400 mt-0.5">{hint}</p>
      </div>
      {findings.map((f, i) => (
        <FindingEditor
          key={i}
          finding={f}
          index={i}
          total={findings.length}
          onChange={(nf) => onChange(findings.map((x, idx) => (idx === i ? nf : x)))}
          onRemove={() => onChange(findings.filter((_, idx) => idx !== i))}
          onMove={(dir) => move(i, dir)}
        />
      ))}
      <button
        type="button"
        onClick={() => onChange([...findings, newFinding(defaultFigure)])}
        className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-dashed border-gray-300 text-sm text-gray-500 hover:bg-gray-50"
      >
        <Plus size={16} /> 항목 추가
      </button>
    </section>
  );
}

function TestSection({ tests, onChange }: { tests: TrialTest[]; onChange: (t: TrialTest[]) => void }) {
  const [customName, setCustomName] = useState("");
  const has = (group: string, name: string) => tests.some((t) => t.group === group && t.name === name);
  const toggle = (group: string, name: string) =>
    onChange(
      has(group, name)
        ? tests.filter((t) => !(t.group === group && t.name === name))
        : sortTests([...tests, { group, name, result: "", note: "" }])
    );
  const update = (i: number, patch: Partial<TrialTest>) => onChange(tests.map((t, idx) => (idx === i ? { ...t, ...patch } : t)));
  const addCustom = () => {
    const name = customName.trim();
    if (!name || has(CUSTOM_TEST_GROUP, name)) return;
    onChange(sortTests([...tests, { group: CUSTOM_TEST_GROUP, name, result: "", note: "" }]));
    setCustomName("");
  };

  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-sm font-semibold text-gray-700">평가 항목</h2>
        <p className="text-xs text-gray-400 mt-0.5">진행한 항목만 눌러서 선택하세요 · 선택한 항목만 리포트에 나와요</p>
      </div>
      <div className="bg-gray-50 rounded-2xl p-4 space-y-3">
        {TEST_CATALOG.map((c) => (
          <div key={c.group} className="space-y-1.5">
            <p className="text-xs font-semibold text-gray-500">{c.group}</p>
            <div className="flex flex-wrap gap-1.5">
              {c.items.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => toggle(c.group, name)}
                  className={cn(
                    "px-3 py-1.5 rounded-full text-xs font-medium transition-colors",
                    has(c.group, name) ? "bg-indigo-600 text-white" : "bg-white text-gray-600 border border-gray-200"
                  )}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>
        ))}
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-gray-500">{CUSTOM_TEST_GROUP}</p>
          <div className="flex gap-2">
            <input
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  addCustom();
                }
              }}
              placeholder="평가지에 없는 평가 이름 (예: 토마스 테스트)"
              className={cn(inputCls, "bg-white")}
            />
            <button
              type="button"
              onClick={addCustom}
              className="flex-none flex items-center gap-1 px-3 rounded-lg bg-white border border-gray-200 text-sm text-gray-600 hover:bg-gray-100"
            >
              <Plus size={15} /> 추가
            </button>
          </div>
        </div>
      </div>

      {tests.length > 0 && (
        <div className="space-y-2">
          {tests.map((t, i) => (
            <div key={`${t.group}-${t.name}`} className="border border-gray-200 rounded-xl p-3 space-y-2">
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-gray-400 flex-none">{t.group}</span>
                <span className="text-sm font-semibold text-gray-900 flex-1 min-w-0 truncate">{t.name}</span>
                <button type="button" onClick={() => onChange(tests.filter((_, idx) => idx !== i))} className="p-1 text-gray-400 hover:text-red-500">
                  <X size={16} />
                </button>
              </div>
              <div className="flex gap-1">
                {TEST_RESULT_ORDER.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => update(i, { result: t.result === r ? "" : r })}
                    className={cn(
                      "flex-1 py-1.5 rounded-lg text-xs font-medium transition-colors",
                      t.result === r ? "bg-indigo-600 text-white" : "bg-white text-gray-500 border border-gray-200"
                    )}
                  >
                    {TEST_RESULT_LABELS[r].mark} {TEST_RESULT_LABELS[r].label}
                  </button>
                ))}
              </div>
              <input
                value={t.note}
                onChange={(e) => update(i, { note: e.target.value })}
                placeholder={t.group === CUSTOM_TEST_GROUP ? "간단 기록 (예: 왼쪽 고관절 굴곡근 짧음)" : "메모 (선택)"}
                className={inputCls}
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default function TrialReportForm({ mode, reportId, kind: kindProp, client, initial, clients }: Props) {
  const router = useRouter();
  const kind: ReportKind = initial?.kind ?? kindProp ?? "trial";
  const meta = REPORT_KIND_META[kind];
  const init = initial?.content ?? {
    ...emptyTrialReportContent(),
    // 회원 평가는 예전 고정 6항목을 미리 골라둔다 (안 한 항목은 빼면 됨)
    tests: kind === "member" ? (TEST_CATALOG.find((c) => c.group === BASIC_MOVEMENT_GROUP)?.items ?? []).map((name) => ({ group: BASIC_MOVEMENT_GROUP, name, result: "" as const, note: "" })) : [],
    states: [newFinding("pelvicTilt")],
    causes: [newFinding("pelvicRotation")],
  };
  const [clientId, setClientId] = useState<number | null>(initial?.clientId ?? client?.id ?? null);
  const linkedClient = clients.find((c) => c.id === clientId) ?? (client && client.id === clientId ? client : null);
  const [typedName, setName] = useState(initial?.name ?? client?.name ?? "");
  // 회원 평가는 이름을 회원 정보에서 가져온다
  const name = kind === "member" ? (linkedClient?.name ?? typedName) : typedName;
  const backHref = clientId ? `/clients/${clientId}?tab=평가` : "/trial-reports";
  const [strengthsText, setStrengthsText] = useState((init.strengths ?? []).join("\n"));
  const [date, setDate] = useState(initial?.date ?? todayStr());
  const [tests, setTests] = useState<TrialTest[]>(init.tests);
  const [states, setStates] = useState<TrialFinding[]>(init.states);
  const [notes, setNotes] = useState<TrialNote[]>(init.notes);
  const [causes, setCauses] = useState<TrialFinding[]>(init.causes);
  const [prioritiesText, setPrioritiesText] = useState(init.priorities.join("\n"));
  const [goal, setGoal] = useState(init.goal);
  const [stageTexts, setStageTexts] = useState<string[]>(
    init.stages.map((s) => [s.title, s.description].filter(Boolean).join("\n"))
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [exportData, setExportData] = useState<TrialReportData | null>(null);

  const buildContent = (): TrialReportContent => ({
    tests: tests.map((t) => ({ ...t, note: t.note.trim() })),
    strengths: strengthsText.split("\n").map((s) => s.trim()).filter(Boolean),
    states,
    notes,
    causes,
    priorities: prioritiesText.split("\n").map((s) => s.trim()).filter(Boolean),
    goal: goal.trim(),
    stages: stageTexts.map((t) => {
      const lines = t.split("\n");
      return { title: (lines[0] ?? "").trim(), description: lines.slice(1).join("\n").trim() };
    }),
  });

  const save = async () => {
    if (kind === "member" && !clientId) {
      setError("회원을 선택해주세요");
      return;
    }
    if (!name.trim()) {
      setError("이름을 입력해주세요");
      return;
    }
    setError("");
    setSaving(true);
    try {
      const res = await fetch(mode === "create" ? "/api/trial-reports" : `/api/trial-reports/${reportId}`, {
        method: mode === "create" ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, date, kind, clientId, content: buildContent() }),
      });
      if (!res.ok) {
        setError("저장에 실패했어요. 다시 시도해주세요.");
        return;
      }
      const saved = await res.json();
      if (mode === "create" && saved?.id) router.replace(`/trial-reports/${saved.id}/edit`);
      else router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!reportId || !confirm(`이 ${meta.title}를 삭제하시겠습니까?`)) return;
    await fetch(`/api/trial-reports/${reportId}`, { method: "DELETE" });
    router.push(backHref);
    router.refresh();
  };

  return (
    <div className="max-w-2xl mx-auto px-5 pb-28 pt-6 space-y-7">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs text-gray-400">
            {kind === "member" ? (linkedClient ? `${displayName(linkedClient.name)} 회원님` : "회원 평가") : "회원 등록 없이 작성"}
          </p>
          <h1 className="text-xl font-bold text-gray-900">{meta.title}</h1>
        </div>
        <Link href={backHref} className="text-sm text-gray-400 hover:text-gray-600">닫기</Link>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-gray-500">{kind === "member" ? "회원" : "이름"}</label>
          {kind === "member" ? (
            <select
              value={clientId ?? ""}
              onChange={(e) => setClientId(e.target.value ? Number(e.target.value) : null)}
              className={cn(inputCls, "bg-white")}
            >
              <option value="">회원 선택</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>{displayName(c.name)}</option>
              ))}
            </select>
          ) : (
            <input value={typedName} onChange={(e) => setName(e.target.value)} placeholder="박형미" className={inputCls} />
          )}
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-gray-500">{meta.dateLabel}</label>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
        </div>
      </div>

      {kind === "trial" && (
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-gray-500">회원에 연결 (등록한 회원이면 그 회원의 평가 탭에도 보여요)</label>
          <select
            value={clientId ?? ""}
            onChange={(e) => setClientId(e.target.value ? Number(e.target.value) : null)}
            className={cn(inputCls, "bg-white")}
          >
            <option value="">연결 안 함</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>{displayName(c.name)}</option>
            ))}
          </select>
        </div>
      )}

      <TestSection tests={tests} onChange={setTests} />

      <section className="space-y-1.5">
        <label className="text-xs font-medium text-gray-500">이미 잘하고 계신 점 (한 줄에 하나씩 · 비워두면 리포트에서 빠져요)</label>
        <textarea
          value={strengthsText}
          onChange={(e) => setStrengthsText(e.target.value)}
          rows={2}
          placeholder={"한 발 서기 균형이 좋아요\n호흡이 안정적이에요"}
          className={inputCls}
        />
      </section>

      <FindingSection
        title="지금 몸의 상태"
        hint="그림을 고르고 좌/우 정도를 찍으면 문구가 자동으로 채워져요"
        findings={states}
        defaultFigure="pelvicTilt"
        onChange={setStates}
      />

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-gray-700">부위별 소견</h2>
          <p className="text-xs text-gray-400 mt-0.5">비어 있는 카드는 리포트에 나오지 않아요 · 내용은 한 줄에 하나씩</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {notes.map((n, i) => (
            <div key={i} className="bg-gray-50 rounded-2xl p-4 space-y-2">
              <div className="flex items-center gap-2">
                <input
                  value={n.title}
                  onChange={(e) => setNotes(notes.map((x, idx) => (idx === i ? { ...x, title: e.target.value } : x)))}
                  placeholder={i % 2 === 0 ? "왼쪽 고관절" : "오른쪽 고관절"}
                  className={cn(inputCls, "bg-white font-semibold")}
                />
                <button type="button" onClick={() => setNotes(notes.filter((_, idx) => idx !== i))} className="p-1.5 text-gray-400 hover:text-red-500">
                  <X size={16} />
                </button>
              </div>
              <textarea
                value={n.body}
                onChange={(e) => setNotes(notes.map((x, idx) => (idx === i ? { ...x, body: e.target.value } : x)))}
                rows={3}
                placeholder={i % 2 === 0 ? "굴곡(다리를 접어 올릴 때) 시 찝힘\n내회전(안쪽으로 돌리기) 제한" : "외회전(바깥쪽으로 돌리기) 제한"}
                className={cn(inputCls, "bg-white")}
              />
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setNotes([...notes, { title: "", body: "" }])}
          className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-dashed border-gray-300 text-sm text-gray-500 hover:bg-gray-50"
        >
          <Plus size={16} /> 소견 카드 추가
        </button>
      </section>

      <FindingSection
        title="예상되는 원인"
        hint="상태의 원인이 되는 패턴을 그림으로 설명해요"
        findings={causes}
        defaultFigure="pelvicRotation"
        onChange={setCauses}
      />

      <section className="space-y-1.5">
        <label className="text-xs font-medium text-gray-500">먼저 함께 할 것 (한 줄에 하나씩)</label>
        <textarea
          value={prioritiesText}
          onChange={(e) => setPrioritiesText(e.target.value)}
          rows={3}
          placeholder={"골반 정렬을 되돌리는 호흡과 코어 운동\n왼쪽 고관절 내회전 가동성 회복"}
          className={inputCls}
        />
      </section>

      <section className="space-y-1.5">
        <label className="text-xs font-medium text-gray-500">말씀하신 목표</label>
        <input value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="허리 통증 없이 오래 앉아 있기" className={inputCls} />
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-gray-700">앞으로의 운동 방향</h2>
          <p className="text-xs text-gray-400 mt-0.5">첫 줄: 제목 · 둘째 줄부터: 설명 · 비워두면 리포트에서 빠져요</p>
        </div>
        {stageTexts.map((text, i) => (
          <div key={i} className="bg-gray-50 rounded-2xl p-4 space-y-2">
            <p className="text-xs font-semibold text-gray-500">{ROADMAP_STAGE_META[i].phase} · {ROADMAP_STAGE_META[i].weekRange}</p>
            <textarea
              value={text}
              onChange={(e) => setStageTexts(stageTexts.map((t, idx) => (idx === i ? e.target.value : t)))}
              rows={3}
              placeholder={STAGE_PLACEHOLDERS[i]}
              className={cn(inputCls, "bg-white leading-relaxed")}
            />
          </div>
        ))}
      </section>

      {error && <p className="text-sm text-red-500">{error}</p>}

      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 p-4 flex gap-2 lg:static lg:border-0 lg:p-0">
        {mode === "edit" && (
          <button onClick={remove} className="px-4 py-3 rounded-xl border border-gray-200 text-gray-500 hover:bg-gray-50 transition-colors">
            <Trash2 size={16} />
          </button>
        )}
        <button
          type="button"
          onClick={() => setExportData({ name: name.trim(), date, kind, content: buildContent() })}
          className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-indigo-200 text-indigo-600 font-medium text-sm hover:bg-indigo-50 transition-colors"
        >
          <ImageIcon size={16} /> 리포트 이미지
        </button>
        <button
          onClick={save}
          disabled={saving}
          className="flex-1 py-3 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700 disabled:opacity-60 transition-colors"
        >
          {saving ? "저장 중..." : "저장"}
        </button>
      </div>

      {exportData && <TrialReportExportModal data={exportData} onClose={() => setExportData(null)} />}
    </div>
  );
}
