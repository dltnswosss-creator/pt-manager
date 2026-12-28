"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { COMMON_EXERCISES, BODY_PART_ORDER, BODY_PART_LABELS, isLikelyNonMainExercise, type BodyPart, type SessionAnalysis } from "@/lib/types";
import { cn, uploadWithProgress, todayLocal } from "@/lib/utils";
import { maybeCompressVideo } from "@/lib/video";
import { parseQuickInputWithFeedback, type QuickExerciseInput } from "@/lib/quickInput";
import NumberStepper from "@/components/NumberStepper";
import FeedbackRecorderButton from "@/components/FeedbackRecorderButton";
import { AI_HANDOFF_KEY, recordingKey, videoKey, type PendingVideo } from "@/lib/sessionRecording";
import { analyzeExerciseVideo } from "@/lib/videoAnalysis";
import { mergeVideoAnalysis, UNKNOWN_EXERCISE } from "@/lib/videoMerge";
import NoteText from "@/components/NoteText";
import { replaceSection } from "@/lib/noteSections";
import { notionLink } from "@/lib/notionLink";
import {
  Plus, Trash2, Video, CheckCircle, Loader2, X,
  Check, ChevronUp, ChevronDown, ChevronLeft, ClipboardPaste, Mic, Lock, AlertTriangle, Sparkles,
} from "lucide-react";

type ExerciseRow = {
  name: string; sets: string; reps: string; weight: string;
  unit: string; memo: string; isMain: boolean;
  bodyParts: string[];
  videoUrls: string[];
  videoUploading: boolean;
  videoProgress: number;
  videoStage: "compressing" | "uploading";
  expanded: boolean;
  // 녹음 AI 결과 확인용 (저장하지 않음): 확인 필요 사항, 근거 문장, 한 번에 고치기 후보
  warnings: string[];
  evidence: string[];
  swapSuggested: boolean;
  nameSuggestion: string | null;
  // AI가 처음 쓴 운동 이름. 저장할 때 트레이너가 다른 이름으로 고쳤으면 별칭으로 학습한다
  aiName: string | null;
  // 영상 분석 값이 들어간 카드 / 영상 분석 중
  fromVideo: boolean;
  videoAnalyzing: boolean;
};
type Client = { id: number; name: string };
type ClientHistoryEntry = { name: string; sets: string; reps: string; weight: string; unit: string; bodyParts: string[]; lastDate: string };
type SuggestionItem = { name: string; fromHistory: boolean } & Partial<Omit<ClientHistoryEntry, "name">>;

const hasSecondaryData = (e: { bodyParts: string[]; memo: string; videoUrls: string[] }) =>
  e.bodyParts.length > 0 || e.memo.trim() !== "" || e.videoUrls.length > 0;

const formatShortMD = (dateStr: string) => {
  const d = new Date(dateStr);
  return `${d.getMonth() + 1}/${d.getDate()}`;
};

const emptyExercise = (): ExerciseRow => ({
  name: "", sets: "", reps: "", weight: "", unit: "kg", memo: "", isMain: true,
  bodyParts: [],
  videoUrls: [], videoUploading: false, videoProgress: 0, videoStage: "uploading",
  expanded: false,
  warnings: [], evidence: [], swapSuggested: false, nameSuggestion: null, aiName: null,
  fromVideo: false, videoAnalyzing: false,
});

// 녹음 분석 결과(AI) → 운동 카드
const rowsFromAnalysis = (result: SessionAnalysis): ExerciseRow[] =>
  result.exercises.map((e) => {
    const merged: ExerciseRow = {
      ...emptyExercise(),
      name: e.name,
      sets: e.sets != null ? String(e.sets) : "",
      reps: e.reps ?? "",
      weight: e.weight != null ? String(e.weight) : "",
      unit: e.unit,
      memo: e.memo ?? "",
      isMain: e.isMain,
      bodyParts: e.bodyParts.filter((p): p is BodyPart => (BODY_PART_ORDER as string[]).includes(p)),
      warnings: e.warnings ?? [],
      evidence: e.evidence ?? [],
      swapSuggested: !!e.swapSuggested,
      nameSuggestion: e.nameSuggestion ?? null,
      aiName: e.name,
    };
    return { ...merged, expanded: hasSecondaryData(merged) };
  });

// 녹음 중 찍은 영상을 같은 이름의 운동 카드에 합친다. 매칭되는 운동이 없으면 새 카드로 추가.
// 영상 분석 결과가 있으면 비어 있는 중량·횟수를 채우고, 이미 있는 값과 어긋나면 "확인해 주세요"로 알린다.
const mergeVideosIntoRows = (rows: ExerciseRow[], videos: PendingVideo[]): ExerciseRow[] => {
  const norm = (s: string) => s.replace(/\s/g, "").toLowerCase();
  const result = rows.map((r) => ({ ...r }));
  for (const v of videos) {
    const name = v.exerciseName || v.analysis?.exercise || "";
    let idx = name ? result.findIndex((r) => norm(r.name) === norm(name)) : -1;
    if (idx === -1) {
      result.push({
        ...emptyExercise(),
        name: name || UNKNOWN_EXERCISE,
        warnings: name ? [] : ["영상으로 운동 이름을 알아내지 못했어요. 이름을 입력해 주세요"],
      });
      idx = result.length - 1;
    }
    let row: ExerciseRow = { ...result[idx], videoUrls: [...result[idx].videoUrls, v.url], expanded: true };
    if (v.analysis) row = mergeVideoAnalysis(row, v.analysis);
    result[idx] = row;
  }
  return result;
};

// 메모 섹션 제목. 보이스 피드백은 자기 섹션만 바꾸고 나머지(오늘 나눈 이야기, 다음 수업 제안)는 남긴다
const FEEDBACK_HEADING = "📝 오늘 수업 피드백";
const CONVERSATION_HEADING = "💬 오늘 나눈 이야기";
const REMEMBER_HEADING = "기억해둘 것";
const SUGGESTION_HEADING = "다음 수업 제안";
const MEMO_HEADINGS = [FEEDBACK_HEADING, CONVERSATION_HEADING, "💪 운동 피드백", "🍎 영양&생활습관 피드백"];
const NOTE_HEADINGS = [REMEMBER_HEADING, SUGGESTION_HEADING, "수업 메모"];

const bullets = (list: string[] | undefined) => (list ?? []).map((k) => k.trim()).filter(Boolean).map((k) => `- ${k}`).join("\n");

// 녹음 분석 결과(AI) → 트레이너 전용 메모 (기억해둘 대화, 다음 수업 제안). 노션·회원에게 공유되지 않는다
const trainerNoteFromAnalysis = (result: SessionAnalysis): string => {
  const sections: string[] = [];
  const remember = bullets(result.rememberNotes);
  if (remember) sections.push(`${REMEMBER_HEADING}\n${remember}`);
  const suggestions = bullets(result.suggestions);
  if (suggestions) sections.push(`${SUGGESTION_HEADING}\n${suggestions}`);
  return sections.join("\n\n");
};

// 녹음 분석 결과(AI) → 회원에게 보내는 메모 (종합 수업 피드백 + 함께 나눈 이야기, 노션 일지에 들어감)
const memoFromAnalysis = (result: SessionAnalysis): string => {
  const sections: string[] = [];
  if (result.sessionFeedback?.trim()) sections.push(`${FEEDBACK_HEADING}\n${result.sessionFeedback.trim()}`);
  const conversation = bullets(result.conversation);
  if (conversation) sections.push(`${CONVERSATION_HEADING}\n${conversation}`);
  return sections.join("\n\n");
};

// 숫자만 있는 횟수/중량일 때만 서로 바꿀 수 있다 ("12/10/8" 같은 세트별 횟수는 중량이 될 수 없음)
const canSwap = (e: ExerciseRow) =>
  (e.reps === "" || /^\d+(\.\d+)?$/.test(e.reps)) && (e.weight === "" || /^\d+(\.\d+)?$/.test(e.weight)) && (e.reps !== "" || e.weight !== "");

// AI 기록에서 확인이 필요한 점 + 한 번에 고치기 버튼
function ExerciseCheck({ row, onSwap, onRename, onDismiss }: {
  row: ExerciseRow;
  onSwap: () => void;
  onRename: (name: string) => void;
  onDismiss: () => void;
}) {
  if (row.warnings.length === 0) return null;
  return (
    <div className="rounded-xl bg-amber-50 px-3.5 py-3 space-y-2">
      <p className="flex items-center gap-1 text-[13px] font-semibold text-amber-700">
        <AlertTriangle size={14} strokeWidth={2.2} /> 확인해 주세요
      </p>
      <ul className="space-y-1">
        {row.warnings.map((w, i) => (
          <li key={i} className="text-[13px] leading-snug text-amber-800 break-keep">{w}</li>
        ))}
      </ul>
      {row.evidence.length > 0 && (
        <div className="space-y-0.5">
          {row.evidence.map((q, i) => (
            <p key={i} className="text-[12px] leading-snug text-amber-700/80 break-keep">녹음: “{q}”</p>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-1.5 pt-0.5">
        {row.swapSuggested && canSwap(row) && (
          <button type="button" onClick={onSwap} className="press h-8 px-3 rounded-lg bg-white text-[13px] font-semibold text-amber-800">
            중량↔횟수 바꾸기
          </button>
        )}
        {row.nameSuggestion && row.nameSuggestion !== row.name && (
          <button type="button" onClick={() => onRename(row.nameSuggestion!)} className="press h-8 px-3 rounded-lg bg-white text-[13px] font-semibold text-amber-800">
            &lsquo;{row.nameSuggestion}&rsquo;로 바꾸기
          </button>
        )}
        <button type="button" onClick={onDismiss} className="press h-8 px-3 rounded-lg text-[13px] font-semibold text-amber-700">
          맞아요
        </button>
      </div>
    </div>
  );
}

export default function SessionForm({
  clients,
  defaultClientId,
}: {
  clients: Client[];
  defaultClientId?: number;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [clientId, setClientId] = useState<number | "">(defaultClientId ?? "");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [duration, setDuration] = useState("60");
  const [memo, setMemo] = useState("");
  // 트레이너만 보는 메모: 노션 일지에 넣지 않는다
  const [trainerNote, setTrainerNote] = useState("");
  const [transcript, setTranscript] = useState("");
  // 이 기록의 녹음 문장이 보관된 회원 (저장하면 그 녹음 문장을 지움). 녹음과 무관하면 undefined
  const [recordingSource, setRecordingSource] = useState<number | "" | undefined>(undefined);
  const [exercises, setExercises] = useState<ExerciseRow[]>([emptyExercise()]);
  const [suggestion, setSuggestion] = useState<{ idx: number; results: SuggestionItem[] } | null>(null);
  const [clientHistory, setClientHistory] = useState<Map<string, ClientHistoryEntry>>(new Map());
  // 수업 전에 미리 적어둔 그날 계획 (회원+날짜 기준). 있으면 AI 기록 결과와 비교해 보여준다.
  const [plan, setPlan] = useState<QuickExerciseInput[] | null>(null);
  const [saved, setSaved] = useState(false);
  const [notionUrl, setNotionUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const [aiFilled, setAiFilled] = useState(false);
  // AI가 채운 기록은 먼저 요약("이렇게 기록할게요")으로 보여주고, 고칠 때만 전체 양식을 연다
  const [editFull, setEditFull] = useState(false);
  // 정밀 분석(균형형 모델, 약 80원): 기본 경량 모델 결과가 이상할 때만 트레이너가 눌러서 다시 분석
  const [preciseLoading, setPreciseLoading] = useState(false);
  const [preciseDone, setPreciseDone] = useState(false);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [quickInputOpen, setQuickInputOpen] = useState(false);
  const [quickInputText, setQuickInputText] = useState("");
  const [quickInputFeedback, setQuickInputFeedback] = useState<string | null>(null);
  const videoInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  // 이 화면에서 올린 영상의 원본 파일 (업로드본은 소리가 없어서 분석은 원본으로). 영상 URL → 파일
  const originalVideosRef = useRef<Map<string, File>>(new Map());
  const [analyzingUrl, setAnalyzingUrl] = useState<string | null>(null);
  const draftLoadedRef = useRef(false);

  const draftKey = `pt-manager:session-draft:${defaultClientId ?? "general"}`;

  // 임시 저장된 작성 중인 기록 복원 (녹음 화면에서 AI가 작성해 넘긴 결과가 있으면 그걸 우선 적용)
  useEffect(() => {
    // 개발 모드(StrictMode)에서 effect가 두 번 실행돼도 복원은 한 번만
    // (두 번째 실행 때는 AI 결과가 이미 지워졌고, 임시 저장도 초기값으로 덮어써진 뒤라 결과가 사라짐)
    if (draftLoadedRef.current) return;
    // 서버(UTC)에서 렌더링한 초기 날짜를 브라우저 기준 오늘로 맞춘다 (임시 저장된 날짜가 있으면 아래에서 덮어씀)
    setDate(todayLocal());
    let handoff: { clientId: number | null; recordingClientId?: number | null; transcript: string; analysis: SessionAnalysis; videos?: PendingVideo[] } | null = null;
    try {
      const rawHandoff = localStorage.getItem(AI_HANDOFF_KEY);
      if (rawHandoff) {
        localStorage.removeItem(AI_HANDOFF_KEY);
        handoff = JSON.parse(rawHandoff);
      }
    } catch {}

    try {
      const raw = localStorage.getItem(draftKey);
      const draft = raw ? JSON.parse(raw) : null;
      const draftHasContent = !!draft && (
        !!draft.memo?.trim() ||
        (Array.isArray(draft.exercises) && draft.exercises.some((e: Partial<ExerciseRow>) => e.name?.trim()))
      );

      if (handoff && (!draftHasContent || confirm("작성 중이던 수업 기록이 있어요. 녹음으로 AI가 작성한 내용으로 바꿀까요?"))) {
        if (handoff.clientId) setClientId(handoff.clientId);
        else if (draft?.clientId !== undefined) setClientId(draft.clientId);
        setTranscript(handoff.transcript);
        setRecordingSource(handoff.recordingClientId ?? "");
        const rows = rowsFromAnalysis(handoff.analysis);
        const mergedRows = handoff.videos?.length ? mergeVideosIntoRows(rows, handoff.videos) : rows;
        setExercises(mergedRows.length ? mergedRows : [emptyExercise()]);
        setMemo(memoFromAnalysis(handoff.analysis));
        setTrainerNote(trainerNoteFromAnalysis(handoff.analysis));
        setAiFilled(true);
      } else if (draft) {
        if (draft.clientId !== undefined) setClientId(draft.clientId);
        if (draft.date) setDate(draft.date);
        if (draft.duration !== undefined) setDuration(draft.duration);
        if (draft.memo !== undefined) setMemo(draft.memo);
        if (typeof draft.trainerNote === "string") setTrainerNote(draft.trainerNote);
        if (typeof draft.transcript === "string") setTranscript(draft.transcript);
        if (draft.recordingSource !== undefined) setRecordingSource(draft.recordingSource);
        if (Array.isArray(draft.exercises) && draft.exercises.length) {
          setExercises(draft.exercises.map((e: Partial<ExerciseRow> & { videoUrl?: string | null }) => {
            const merged = {
              ...emptyExercise(), ...e,
              videoUrls: Array.isArray(e.videoUrls) ? e.videoUrls : (e.videoUrl ? [e.videoUrl] : []),
              videoUploading: false,
              videoAnalyzing: false,
              videoProgress: 0,
              videoStage: "uploading" as const,
            };
            return { ...merged, expanded: hasSecondaryData(merged) };
          }));
        }
        setDraftRestored(true);
      }
    } catch {}
    draftLoadedRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 작성 중인 내용을 자동 저장 (입력된 내용이 없으면 저장하지 않음)
  useEffect(() => {
    if (!draftLoadedRef.current || saved) return;
    const isEmpty = !clientId && !memo.trim() && !trainerNote.trim() && !transcript.trim() &&
      exercises.every((e) => !e.name.trim() && !e.sets && !e.reps && !e.weight && !e.memo.trim() && e.videoUrls.length === 0);
    try {
      if (isEmpty) {
        localStorage.removeItem(draftKey);
      } else {
        // 녹음 전사본도 함께 저장해 두어, 녹음 중 페이지가 새로고침되거나 브라우저가 꺼져도 복구할 수 있게 한다
        localStorage.setItem(draftKey, JSON.stringify({ clientId, date, duration, memo, trainerNote, transcript, recordingSource, exercises }));
      }
    } catch {}
  }, [draftKey, clientId, date, duration, memo, trainerNote, transcript, recordingSource, exercises, saved]);

  // 저장 완료 시 임시 기록 삭제
  useEffect(() => {
    if (saved) {
      try { localStorage.removeItem(draftKey); } catch {}
    }
  }, [saved, draftKey]);

  const discardDraft = () => {
    try { localStorage.removeItem(draftKey); } catch {}
    setClientId(defaultClientId ?? "");
    setDate(todayLocal());
    setDuration("60");
    setMemo("");
    setTrainerNote("");
    setTranscript("");
    setRecordingSource(undefined);
    setExercises([emptyExercise()]);
    setDraftRestored(false);
    setAiFilled(false);
    setEditFull(false);
  };

  const moveExercise = (i: number, dir: -1 | 1) => {
    setExercises((prev) => {
      const j = i + dir;
      if (j < 0 || j >= prev.length) return prev;
      const copy = [...prev];
      [copy[i], copy[j]] = [copy[j], copy[i]];
      return copy;
    });
  };

  // 회원별 운동 히스토리: 운동명 자동완성에 "예전에 한 운동"을 띄워주기 위해 수집
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!clientId) {
        if (!cancelled) setClientHistory(new Map());
        return;
      }
      try {
        const res = await fetch(`/api/clients/${clientId}`);
        const data = await res.json();
        if (cancelled) return;
        const map = new Map<string, ClientHistoryEntry>();
        const sessions = Array.isArray(data.sessions) ? data.sessions : [];
        for (const s of sessions) {
          for (const e of s.exercises ?? []) {
            if (map.has(e.name)) continue;
            map.set(e.name, {
              name: e.name,
              sets: e.sets != null ? String(e.sets) : "",
              reps: e.reps ?? "",
              weight: e.weight != null ? String(e.weight) : "",
              unit: e.unit ?? "kg",
              bodyParts: e.bodyParts ?? [],
              lastDate: s.date,
            });
          }
        }
        setClientHistory(map);
      } catch {
        if (!cancelled) setClientHistory(new Map());
      }
    })();
    return () => { cancelled = true; };
  }, [clientId]);

  // 이 회원+날짜로 미리 적어둔 계획이 있으면 불러온다 (계획 대비 실제 수행 비교용)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!clientId || !date) { setPlan(null); return; }
      try {
        const res = await fetch(`/api/clients/${clientId}/plan?date=${date}`);
        const data = await res.json();
        if (cancelled) return;
        setPlan(Array.isArray(data?.exercises) ? data.exercises : null);
      } catch {
        if (!cancelled) setPlan(null);
      }
    })();
    return () => { cancelled = true; };
  }, [clientId, date]);

  const buildSuggestions = (query: string): SuggestionItem[] => {
    const q = query.toLowerCase();
    const historyNames = Array.from(clientHistory.keys());
    const historyMatches = (q ? historyNames.filter((n) => n.toLowerCase().includes(q)) : historyNames).slice(0, 6);
    const historySet = new Set(historyMatches);
    const commonMatches = q
      ? COMMON_EXERCISES.filter((ex) => ex.toLowerCase().includes(q) && !historySet.has(ex)).slice(0, 5)
      : [];
    const results: SuggestionItem[] = [
      ...historyMatches.map((n) => ({ name: n, fromHistory: true, ...clientHistory.get(n) })),
      ...commonMatches.map((n) => ({ name: n, fromHistory: false })),
    ];
    return results.slice(0, 8);
  };

  // 파싱된 운동은 기존 카드 목록 뒤에 이어붙이고, 피드백은 특이사항 메모에 반영한다 (성공 시 true)
  const applyQuickInputText = (text: string) => {
    const parsed = parseQuickInputWithFeedback(text, COMMON_EXERCISES);
    if (parsed.exercises.length === 0 && !parsed.feedback) return false;

    if (parsed.exercises.length > 0) {
      const newRows: ExerciseRow[] = parsed.exercises.map((p) => {
        const merged = { ...emptyExercise(), ...p, isMain: !isLikelyNonMainExercise(p.name) };
        return { ...merged, expanded: hasSecondaryData(merged) };
      });
      setExercises((prev) => {
        const kept = prev.filter((e) =>
          e.name.trim() || e.sets || e.reps || e.weight || e.memo.trim() || e.videoUrls.length > 0
        );
        return [...kept, ...newRows];
      });
    }

    if (parsed.feedback) {
      setMemo((prev) => (prev.trim() ? `${prev.trim()}\n\n${parsed.feedback}` : parsed.feedback));
    }

    setQuickInputText("");
    setQuickInputOpen(false);
    const parts: string[] = [];
    if (parsed.exercises.length > 0) parts.push(`${parsed.exercises.length}개 운동`);
    if (parsed.feedback) parts.push("피드백");
    setQuickInputFeedback(`${parts.join(" + ")}을 추가했어요`);
    setTimeout(() => setQuickInputFeedback(null), 2500);
    return true;
  };

  const applyQuickInput = () => {
    if (!applyQuickInputText(quickInputText)) {
      alert("인식된 내용이 없어요. 형식을 확인해주세요.\n예) 스쿼트 / 10kg / 10reps");
    }
  };

  // 붙여넣는 즉시 자동으로 운동 목록에 반영 (적용 버튼 클릭 불필요)
  const handleQuickInputPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const text = e.clipboardData.getData("text");
    if (!text.trim()) return;
    e.preventDefault();
    if (!applyQuickInputText(text)) {
      setQuickInputText(text);
    }
  };

  const setEx = (i: number, k: keyof ExerciseRow, v: string) => {
    setExercises((prev) => prev.map((e, idx) => {
      if (idx !== i) return e;
      // 스트레칭·폼롤러 등으로 이름을 바꾸면 월간 리포트 집계에서 자동 제외되도록 isMain을 함께 갱신
      const isMain = k === "name" ? !isLikelyNonMainExercise(v) : e.isMain;
      // 트레이너가 이름·횟수·중량을 직접 고쳤으면 그 운동의 확인 표시는 끝난 것으로 본다
      const checked = k === "name" || k === "reps" || k === "weight" || k === "sets";
      return { ...e, [k]: v, isMain, ...(checked ? { warnings: [], swapSuggested: false, nameSuggestion: null } : {}) };
    }));
    if (k === "name") {
      const results = buildSuggestions(v);
      setSuggestion(results.length ? { idx: i, results } : null);
    }
  };

  // 확인 박스의 한 번에 고치기
  const swapWeightReps = (i: number) =>
    setExercises((prev) => prev.map((e, idx) => idx === i
      ? { ...e, weight: e.reps, reps: e.weight, warnings: [], swapSuggested: false }
      : e));
  const renameExercise = (i: number, name: string) =>
    setExercises((prev) => prev.map((e, idx) => idx === i
      ? { ...e, name, isMain: !isLikelyNonMainExercise(name), warnings: [], nameSuggestion: null, swapSuggested: false }
      : e));
  const dismissCheck = (i: number) =>
    setExercises((prev) => prev.map((e, idx) => idx === i ? { ...e, warnings: [], swapSuggested: false, nameSuggestion: null } : e));

  const focusNameSuggestions = (i: number, currentName: string) => {
    const results = buildSuggestions(currentName);
    if (results.length) setSuggestion({ idx: i, results });
  };

  const applySuggestion = (i: number, item: SuggestionItem) => {
    setExercises((prev) => prev.map((e, idx) => {
      if (idx !== i) return e;
      if (!item.fromHistory) return { ...e, name: item.name, warnings: [], swapSuggested: false, nameSuggestion: null };
      const next = {
        ...e,
        warnings: [], swapSuggested: false, nameSuggestion: null,
        name: item.name,
        sets: item.sets ?? e.sets,
        reps: item.reps ?? e.reps,
        weight: item.weight ?? e.weight,
        unit: item.unit ?? e.unit,
        bodyParts: item.bodyParts ?? e.bodyParts,
      };
      return { ...next, expanded: next.expanded || hasSecondaryData(next) };
    }));
    setSuggestion(null);
  };

  const knownExerciseNames = () => [...new Set([...[...clientHistory.values()].map((h) => h.name), ...COMMON_EXERCISES])];

  const runPreciseAnalysis = async () => {
    if (!transcript.trim() || preciseLoading) return;
    if (!confirm("더 정확한 AI로 다시 분석할까요? (약 80원)\n지금 고친 운동·피드백 내용은 새 결과로 바뀌어요. 영상은 그대로 남아요.")) return;
    setPreciseLoading(true);
    try {
      const res = await fetch("/api/sessions/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript, knownExercises: knownExerciseNames(), clientId: clientId || null, precise: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "정밀 분석에 실패했어요");
      const analysis = data as SessionAnalysis;
      setExercises((prev) => {
        const rows = rowsFromAnalysis(analysis);
        // 붙여 둔 영상은 같은 이름의 새 카드로 옮기고, 맞는 카드가 없으면 원래 카드를 그대로 둔다
        const norm = (x: string) => x.replace(/\s/g, "").toLowerCase();
        for (const old of prev.filter((r) => r.videoUrls.length > 0)) {
          const idx = rows.findIndex((r) => norm(r.name) === norm(old.name));
          if (idx !== -1) rows[idx] = { ...rows[idx], videoUrls: [...rows[idx].videoUrls, ...old.videoUrls], expanded: true };
          else rows.push(old);
        }
        return rows.length ? rows : [emptyExercise()];
      });
      setMemo(memoFromAnalysis(analysis));
      setTrainerNote(trainerNoteFromAnalysis(analysis));
      setPreciseDone(true);
    } catch (err) {
      alert(err instanceof Error ? err.message : "정밀 분석에 실패했어요");
    } finally {
      setPreciseLoading(false);
    }
  };

  // 버튼을 눌렀을 때만 영상 분석 (경량 모델 + 영상 소리, 영상당 몇 원). 끝나면 비어 있는 칸만 채운다
  const analyzeVideoFor = async (url: string) => {
    const file = originalVideosRef.current.get(url);
    if (!file || analyzingUrl) return;
    const row = exercises.find((e) => e.videoUrls.includes(url));
    setAnalyzingUrl(url);
    try {
      const result = await analyzeExerciseVideo(file, {
        exerciseHint: row?.name.trim() || null,
        knownExercises: knownExerciseNames(),
        clientId: clientId || null,
      });
      // 분석하는 동안 카드 순서가 바뀌었을 수 있어 영상 URL로 카드를 찾는다
      setExercises((prev) => prev.map((e) => e.videoUrls.includes(url) ? { ...mergeVideoAnalysis(e, result), expanded: true } : e));
    } catch (err) {
      alert(err instanceof Error ? err.message : "영상 분석에 실패했어요");
    } finally {
      setAnalyzingUrl(null);
    }
  };

  const handleVideoSelect = async (i: number, file: File) => {
    if (file.size > 200 * 1024 * 1024) {
      alert("영상은 200MB 이하만 업로드 가능합니다.");
      return;
    }
    setExercises((prev) => prev.map((e, idx) =>
      idx === i ? { ...e, videoUploading: true, videoProgress: 0, videoStage: "compressing" } : e
    ));
    try {
      const { blob, fileName } = await maybeCompressVideo(file);
      setExercises((prev) => prev.map((e, idx) => idx === i ? { ...e, videoStage: "uploading" } : e));
      const res = await fetch("/api/upload/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileName, fileSize: blob.size }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "영상 업로드에 실패했습니다.");
        setExercises((prev) => prev.map((e, idx) => idx === i ? { ...e, videoUploading: false } : e));
        return;
      }
      await uploadWithProgress(data.signedUrl, blob, (pct) => {
        setExercises((prev) => prev.map((e, idx) => idx === i ? { ...e, videoProgress: pct } : e));
      });
      originalVideosRef.current.set(data.publicUrl, file);
      setExercises((prev) => prev.map((e, idx) =>
        idx === i ? { ...e, videoUploading: false, videoUrls: [...e.videoUrls, data.publicUrl] } : e
      ));
    } catch (err) {
      const timedOut = err instanceof Error && err.message === "upload timed out";
      alert(timedOut
        ? "업로드가 너무 오래 걸려 취소했습니다. 네트워크 상태를 확인하고 다시 시도해주세요."
        : "영상 업로드에 실패했습니다. 네트워크 상태를 확인하고 다시 시도해주세요.");
      setExercises((prev) => prev.map((e, idx) => idx === i ? { ...e, videoUploading: false } : e));
    }
    if (videoInputRefs.current[i]) videoInputRefs.current[i]!.value = "";
  };

  const toggleMain = (i: number) => {
    setExercises((prev) => prev.map((e, idx) => (idx === i ? { ...e, isMain: !e.isMain } : e)));
  };

  const toggleExpanded = (i: number) => {
    setExercises((prev) => prev.map((e, idx) => (idx === i ? { ...e, expanded: !e.expanded } : e)));
  };

  const toggleBodyPart = (i: number, part: BodyPart) => {
    setExercises((prev) => prev.map((e, idx) => (idx === i ? {
      ...e,
      bodyParts: e.bodyParts.includes(part) ? e.bodyParts.filter((p) => p !== part) : [...e.bodyParts, part],
    } : e)));
  };

  const removeVideo = (i: number, videoIdx: number) => {
    setExercises((prev) => prev.map((e, idx) =>
      idx === i ? { ...e, videoUrls: e.videoUrls.filter((_, vi) => vi !== videoIdx) } : e
    ));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId) return;
    setLoading(true);
    const payload = {
      clientId: Number(clientId),
      date,
      sessionType: "individual",
      duration: duration ? Number(duration) : null,
      memo: memo || null,
      trainerNote: trainerNote.trim() || null,
      transcript: transcript.trim() || null,
      exercises: exercises
        .filter((e) => e.name.trim())
        .map((e) => ({
          name: e.name,
          sets: e.sets ? Number(e.sets) : null,
          reps: e.reps || null,
          weight: e.weight ? Number(e.weight) : null,
          unit: e.unit,
          memo: e.memo || null,
          isMain: e.isMain,
          bodyParts: e.bodyParts,
          videoUrls: e.videoUrls,
        })),
    };
    const res = await fetch("/api/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = await res.json();
      // AI가 쓴 이름을 트레이너가 고쳐서 저장했으면, 다음 녹음부터 자동으로 고쳐지게 학습시킨다 (실패해도 저장에는 영향 없음)
      const pairs = exercises
        .filter((e) => e.aiName && e.name.trim() && e.aiName.replace(/\s/g, "") !== e.name.trim().replace(/\s/g, ""))
        .map((e) => ({ from: e.aiName!, to: e.name.trim() }));
      if (pairs.length) {
        fetch("/api/exercise-aliases", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pairs }),
        }).catch(() => {});
      }
      setNotionUrl(notionLink(data.notionUrl ?? null));
      setSaved(true);
      // 녹음 화면에 보관된 그 회원의 문장/영상들도 이 기록으로 확정됐으므로 비운다
      if (recordingSource !== undefined) {
        try {
          localStorage.removeItem(recordingKey(recordingSource));
          localStorage.removeItem(videoKey(recordingSource));
        } catch {}
      }
    }
    setLoading(false);
  };

  const copyNotion = async () => {
    if (!notionUrl) return;
    await navigator.clipboard.writeText(notionUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const clientName = clients.find((c) => c.id === clientId)?.name;
  const filledExercises = exercises.filter((e) => e.name.trim());

  // 계획 대비 실제 수행 비교: 이름 기준으로 "계획대로" / "추가" / "계획했지만 안 함"
  const normName = (s: string) => s.trim().toLowerCase();
  const planNames = plan ? new Set(plan.map((e) => normName(e.name))) : null;
  const missingFromPlan = plan
    ? plan.filter((e) => !filledExercises.some((x) => normName(x.name) === normName(e.name)))
    : [];

  // 보이스로 받은 피드백은 회원 피드백(memo)·트레이너 메모(trainerNote)에 각각 반영
  const applyFeedbackResult = (feedback: string, notes: string) => {
    if (feedback) setMemo((prev) => replaceSection(prev, MEMO_HEADINGS, [FEEDBACK_HEADING, "💪 운동 피드백", "🍎 영양&생활습관 피드백"], FEEDBACK_HEADING, feedback));
    if (notes) setTrainerNote((prev) => replaceSection(prev, NOTE_HEADINGS, [REMEMBER_HEADING, "수업 메모"], REMEMBER_HEADING, notes));
  };

  // 저장 완료 화면
  if (saved) {
    return (
      <div className="max-w-2xl mx-auto min-h-full flex flex-col px-5">
        <div className="flex-1 flex flex-col items-center justify-center gap-6 py-16 text-center">
          <span className="w-20 h-20 rounded-full bg-indigo-50 flex items-center justify-center">
            <Check size={36} strokeWidth={2.4} className="text-indigo-600" />
          </span>
          <div className="space-y-2">
            <h1 className="text-[28px] leading-snug font-bold text-gray-900">기록을 저장했어요</h1>
            <p className="text-[15px] text-gray-500">
              {clientName ? `${clientName} 님 · ` : ""}운동 {filledExercises.length}개
            </p>
          </div>
          {notionUrl && (
            <div className="self-stretch mt-2 rounded-2xl bg-gray-50 px-5 py-4 flex items-center gap-3 text-left">
              <a href={notionUrl} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-gray-900">노션 일지</p>
                <p className="text-[13px] text-gray-500 truncate">{date.slice(5).replace("-", "월 ")}일 {clientName ?? ""} 수업 일지</p>
              </a>
              <button
                type="button"
                onClick={copyNotion}
                className="press h-9 px-3 rounded-[10px] bg-indigo-50 text-[13px] font-semibold text-indigo-600 shrink-0"
              >
                {copied ? "복사했어요" : "링크 복사"}
              </button>
            </div>
          )}
        </div>
        <div className="pb-[calc(2rem+env(safe-area-inset-bottom))] space-y-1">
          <Link href="/" className="press h-14 rounded-2xl bg-indigo-600 active:bg-indigo-700 text-white text-[17px] font-semibold flex items-center justify-center">
            확인
          </Link>
          {clientId && (
            <Link href={`/clients/${clientId}`} className="h-12 flex items-center justify-center text-[15px] font-medium text-gray-700">
              회원 정보 보기
            </Link>
          )}
        </div>
      </div>
    );
  }

  // AI가 녹음으로 채운 기록: 요약으로 확인하고 바로 저장
  if (aiFilled && !editFull) {
    return (
      <div className="max-w-2xl mx-auto">
        <header className="sticky top-0 z-10 bg-white h-14 px-2 flex items-center justify-between">
          <Link
            href={clientId ? `/sessions/record?clientId=${clientId}` : "/sessions/record"}
            aria-label="녹음으로 돌아가기"
            className="w-11 h-11 flex items-center justify-center text-gray-900"
          >
            <ChevronLeft size={26} strokeWidth={2} />
          </Link>
          <button type="button" onClick={() => setEditFull(true)} className="press h-11 px-3 text-[17px] font-semibold text-gray-700">
            수정
          </button>
        </header>

        <div className="px-5 pt-2 space-y-2">
          <h1 className="text-[28px] leading-snug font-bold text-gray-900">이렇게 기록할게요</h1>
          {filledExercises.some((e) => e.warnings.length > 0) && (
            <p className="text-[15px] font-semibold text-amber-700">
              확인이 필요한 운동이 {filledExercises.filter((e) => e.warnings.length > 0).length}개 있어요
            </p>
          )}
          <div className="flex items-center flex-wrap gap-2 text-[15px] text-gray-500">
            <span>
              {clientName ? `${clientName} 님 · ` : ""}
              {Number(date.slice(5, 7))}월 {Number(date.slice(8, 10))}일
              {duration ? ` · ${duration}분` : ""}
            </span>
            {!clientId && (
              <span className="press relative h-8 px-2.5 rounded-lg bg-indigo-50 text-[13px] font-semibold text-indigo-600 flex items-center">
                회원 선택
                <select
                  aria-label="회원 선택"
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value ? Number(e.target.value) : "")}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                >
                  <option value="">회원 선택</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </span>
            )}
          </div>
        </div>

        <section className="mx-5 mt-6 rounded-[20px] bg-gray-50 px-5 py-2">
          {filledExercises.length === 0 && (
            <p className="py-4 text-[15px] text-gray-500">녹음에서 운동을 찾지 못했어요</p>
          )}
          {filledExercises.map((e, i) => {
            const sub = [
              e.sets && `${e.sets}세트`,
              e.reps && (/^\d+$/.test(e.reps) ? `${e.reps}회` : e.reps),
            ].filter(Boolean).join(" · ");
            const rowIdx = exercises.indexOf(e);
            return (
              <div key={i} className={cn(e.warnings.length > 0 && "pb-3")}>
              <button type="button" onClick={() => setEditFull(true)} className="press w-full flex items-center gap-3 py-3.5 text-left">
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="block text-[17px] font-semibold text-gray-900 truncate">{e.name}</span>
                    {e.fromVideo && (
                      <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded-full font-medium bg-gray-200 text-gray-600">영상 분석</span>
                    )}
                    {planNames && (
                      <span className={cn(
                        "shrink-0 text-[10px] px-1.5 py-0.5 rounded-full font-medium",
                        planNames.has(normName(e.name)) ? "bg-indigo-50 text-indigo-500" : "bg-emerald-50 text-emerald-600"
                      )}>
                        {planNames.has(normName(e.name)) ? "계획대로" : "추가"}
                      </span>
                    )}
                  </span>
                  {sub && <span className="block text-[13px] text-gray-500">{sub}</span>}
                  {/* 세트별 무게·횟수, 자세 교정 메모는 잘리지 않게 줄바꿈해서 보여준다 */}
                  {e.memo.trim() && <span className="block mt-0.5 text-[13px] text-gray-500 break-keep">{e.memo.trim()}</span>}
                </span>
                {e.weight && (
                  <span className="text-xl font-bold text-gray-900 shrink-0">
                    {e.weight}<span className="ml-0.5 text-[13px] font-medium text-gray-700">{e.unit}</span>
                  </span>
                )}
              </button>
              <ExerciseCheck
                row={e}
                onSwap={() => swapWeightReps(rowIdx)}
                onRename={(name) => renameExercise(rowIdx, name)}
                onDismiss={() => dismissCheck(rowIdx)}
              />
              </div>
            );
          })}
          <button
            type="button"
            onClick={() => { setExercises((p) => [...p.filter((x) => x.name.trim()), emptyExercise()]); setEditFull(true); }}
            className="press flex items-center gap-1.5 py-3.5 text-[15px] font-semibold text-indigo-600"
          >
            <Plus size={18} strokeWidth={2} /> 운동 추가
          </button>
        </section>

        {missingFromPlan.length > 0 && (
          <section className="px-5 pt-4">
            <div className="rounded-2xl bg-amber-50 px-4 py-3 space-y-0.5">
              <p className="text-xs font-semibold text-amber-700">계획했지만 안 한 운동</p>
              <p className="text-sm text-amber-700">{missingFromPlan.map((e) => e.name).join(" · ")}</p>
            </div>
          </section>
        )}

        {transcript.trim() && (
          <div className="px-5 pt-4">
            <button
              type="button"
              onClick={runPreciseAnalysis}
              disabled={preciseLoading || preciseDone}
              className="press flex items-center gap-1.5 text-[14px] font-semibold text-gray-500 disabled:text-gray-400"
            >
              {preciseLoading ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} strokeWidth={2} />}
              {preciseLoading ? "정밀 분석 중이에요 (1~2분)" : preciseDone ? "정밀 분석으로 다시 채웠어요" : "기록이 이상하면 정밀 분석하기 · 약 80원"}
            </button>
          </div>
        )}

        <section className="px-5 pt-8 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xl font-bold text-gray-900">피드백</h2>
            <FeedbackRecorderButton hasExisting={!!memo.trim() || !!trainerNote.trim()} onResult={applyFeedbackResult} />
          </div>
          {trainerNote.trim() && (
            <button type="button" onClick={() => setEditFull(true)} className="block w-full text-left space-y-1">
              <span className="flex items-center gap-1 text-[13px] font-semibold text-gray-500">
                <Lock size={13} strokeWidth={2} /> 트레이너 메모 · 나만 보기
              </span>
              <NoteText text={trainerNote} />
            </button>
          )}
          {memo.trim() && (
            <button type="button" onClick={() => setEditFull(true)} className="block w-full text-left space-y-1">
              <span className="text-[13px] font-semibold text-gray-500">회원 피드백 · 노션 일지에 들어가요</span>
              <NoteText text={memo} />
            </button>
          )}
          {!trainerNote.trim() && !memo.trim() && (
            <p className="text-[15px] text-gray-400">녹음에서 피드백을 찾지 못했어요. 보이스로 추가할 수 있어요.</p>
          )}
        </section>

        <div className="h-32" />
        <div className="fixed left-0 right-0 lg:left-60 bottom-0 z-20 bg-white px-5 pt-3 pb-[calc(2rem+env(safe-area-inset-bottom))]">
          <div className="max-w-2xl mx-auto">
            <button
              type="button"
              onClick={(ev) => handleSubmit(ev as unknown as React.FormEvent)}
              disabled={loading || !clientId}
              className="press w-full h-14 rounded-2xl bg-indigo-600 active:bg-indigo-700 text-white text-[17px] font-semibold disabled:bg-gray-200 disabled:text-gray-400 flex items-center justify-center gap-2"
            >
              {loading && <Loader2 size={18} className="animate-spin" />}
              {loading ? "저장하고 있어요" : !clientId ? "회원을 선택해 주세요" : "저장하기"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      onKeyDown={(e) => {
        // 모바일 키보드 "완료/이동"(Enter)으로 인한 의도치 않은 저장 방지
        // textarea와 button은 그대로 동작, 나머지 input에서 Enter 차단
        const tag = (e.target as HTMLElement).tagName;
        if (e.key === "Enter" && tag !== "BUTTON" && tag !== "TEXTAREA") {
          e.preventDefault();
        }
      }}
      className="space-y-4 px-5 pb-36 max-w-2xl mx-auto"
    >
      <header className="sticky top-0 z-10 -mx-5 bg-white h-14 px-2 flex items-center">
        <button
          type="button"
          onClick={() => (aiFilled ? setEditFull(false) : router.back())}
          aria-label="뒤로"
          className="w-11 h-11 flex items-center justify-center text-gray-900"
        >
          <ChevronLeft size={26} strokeWidth={2} />
        </button>
      </header>
      <h1 className="text-[28px] leading-snug font-bold text-gray-900 pt-1 pb-2">
        {aiFilled ? "기록 수정" : "수업 기록"}
      </h1>

      {draftRestored && !aiFilled && (
        <div className="flex items-center justify-between gap-3 bg-gray-50 rounded-2xl px-4 py-3.5 text-[13px] text-gray-700">
          <span>작성하던 기록을 불러왔어요</span>
          <button type="button" onClick={discardDraft} className="font-semibold text-indigo-600 shrink-0">
            새로 쓰기
          </button>
        </div>
      )}

      {/* 기본 정보 */}
      <div className="bg-gray-50 rounded-2xl p-4 space-y-4">
        <h3 className="text-sm font-semibold text-gray-700">기본 정보</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1.5 sm:col-span-1">
            <label className="text-xs font-medium text-gray-500">회원 *</label>
            <select
              required
              value={clientId}
              onChange={(e) => setClientId(e.target.value ? Number(e.target.value) : "")}
              className={inputCls()}
            >
              <option value="">회원 선택</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-gray-500">수업 날짜 *</label>
            <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={inputCls()} />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-gray-500">시간 (분)</label>
            <input type="number" value={duration} onChange={(e) => setDuration(e.target.value)} className={inputCls()} placeholder="60" min={0} />
          </div>
        </div>
      </div>

      {/* 운동 목록 */}
      <div className="bg-gray-50 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-y-2">
          <h3 className="text-sm font-semibold text-gray-700">운동 목록</h3>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setQuickInputOpen((v) => !v)}
              className={cn(
                "flex items-center gap-1.5 text-xs font-medium py-1.5 px-3 rounded-lg transition-colors",
                quickInputOpen ? "text-indigo-600 bg-indigo-50" : "text-gray-500 hover:bg-gray-100 active:bg-gray-200"
              )}
            >
              <ClipboardPaste size={14} /> 빠른 입력
            </button>
            <button
              type="button"
              onClick={() => setExercises((p) => [...p, emptyExercise()])}
              className="flex items-center gap-1.5 text-xs text-indigo-600 font-medium py-1.5 px-3 rounded-lg hover:bg-indigo-50 active:bg-indigo-100 transition-colors"
            >
              <Plus size={14} /> 운동 추가
            </button>
          </div>
        </div>

        {quickInputFeedback && (
          <p className="text-xs text-emerald-600 font-medium flex items-center gap-1">
            <CheckCircle size={12} /> {quickInputFeedback}
          </p>
        )}

        {quickInputOpen && (
          <div className="bg-indigo-50/60 border border-indigo-100 rounded-xl p-3 space-y-2">
            <p className="text-xs text-indigo-600">운동과 피드백까지 전체를 복사해서 붙여넣으면 바로 전부 반영돼요.</p>
            <textarea
              value={quickInputText}
              onChange={(e) => setQuickInputText(e.target.value)}
              onPaste={handleQuickInputPaste}
              className="w-full h-40 px-3 py-2.5 border border-indigo-200 rounded-xl text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition bg-white resize-none"
              placeholder={
                "스쿼트 / 10kg / 10reps\n데드리프트 / 15kg / 10reps\n\n✅운동 피드백\n오늘 컨디션 좋아서 중량 조금 올림\n\n✅영양&생활습관 피드백\n수면 시간 늘리기로 함"
              }
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => { setQuickInputOpen(false); setQuickInputText(""); }}
                className="text-xs text-gray-500 font-medium py-2 px-3 rounded-lg hover:bg-white transition-colors"
              >
                취소
              </button>
              <button
                type="button"
                onClick={applyQuickInput}
                disabled={!quickInputText.trim()}
                className="text-xs text-white font-medium py-2 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 disabled:opacity-40 disabled:pointer-events-none transition-colors"
              >
                운동 목록에 적용
              </button>
            </div>
          </div>
        )}

        <div className="space-y-3">
          {exercises.map((ex, i) => (
            <div key={i} className="bg-white rounded-xl p-3 space-y-3">
              <ExerciseCheck
                row={ex}
                onSwap={() => swapWeightReps(i)}
                onRename={(name) => renameExercise(i, name)}
                onDismiss={() => dismissCheck(i)}
              />
              {/* 운동명 + 삭제 */}
              <div className="flex gap-2">
                <div className="flex-1 relative">
                  <input
                    value={ex.name}
                    onChange={(e) => setEx(i, "name", e.target.value)}
                    onFocus={() => focusNameSuggestions(i, ex.name)}
                    onBlur={() => setTimeout(() => setSuggestion(null), 150)}
                    className={inputCls()}
                    placeholder="운동명 (예: 스쿼트)"
                  />
                  {suggestion?.idx === i && (
                    <div className="absolute top-full left-0 right-0 z-10 bg-white border border-gray-200 rounded-xl shadow-lg mt-1 overflow-hidden max-h-64 overflow-y-auto">
                      {suggestion.results.map((r) => (
                        <button
                          key={`${r.fromHistory ? "h" : "c"}-${r.name}`}
                          type="button"
                          onClick={() => applySuggestion(i, r)}
                          className="w-full flex items-center justify-between gap-2 text-left px-4 py-3 text-sm hover:bg-indigo-50 transition-colors"
                        >
                          <span>{r.name}</span>
                          {r.fromHistory && (
                            <span className="flex flex-col items-end text-xs text-indigo-400 shrink-0 leading-tight">
                              {r.lastDate && <span>{formatShortMD(r.lastDate)} 기록</span>}
                              <span>{r.weight ? `${r.weight}${r.unit}` : ""}{r.reps ? ` · ${r.reps}회` : ""}{r.sets ? ` · ${r.sets}세트` : ""}</span>
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex flex-col shrink-0">
                  <button
                    type="button"
                    onClick={() => moveExercise(i, -1)}
                    disabled={i === 0}
                    className="p-0.5 text-gray-300 hover:text-indigo-500 active:text-indigo-600 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                  >
                    <ChevronUp size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveExercise(i, 1)}
                    disabled={i === exercises.length - 1}
                    className="p-0.5 text-gray-300 hover:text-indigo-500 active:text-indigo-600 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                  >
                    <ChevronDown size={16} />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setExercises((p) => p.filter((_, idx) => idx !== i))}
                  className="p-2.5 text-gray-300 hover:text-red-400 active:text-red-500 transition-colors shrink-0"
                >
                  <Trash2 size={16} />
                </button>
              </div>

              {/* 세트 / 횟수 / 중량 / 단위 — 모바일은 2x2, 넓은 화면은 1줄 */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="space-y-1">
                  <p className="text-[10px] font-medium text-gray-400 text-center">세트</p>
                  <NumberStepper value={ex.sets} onChange={(v) => setEx(i, "sets", v)} step={1} placeholder="3" />
                </div>
                <div className="space-y-1">
                  <p className="text-[10px] font-medium text-gray-400 text-center">횟수</p>
                  <NumberStepper value={ex.reps} onChange={(v) => setEx(i, "reps", v)} step={1} placeholder="12" />
                </div>
                <div className="space-y-1">
                  <p className="text-[10px] font-medium text-gray-400 text-center">중량</p>
                  <NumberStepper value={ex.weight} onChange={(v) => setEx(i, "weight", v)} step={0.5} placeholder="60" />
                </div>
                <div className="space-y-1">
                  <p className="text-[10px] font-medium text-gray-400 text-center">단위</p>
                  <select
                    value={ex.unit}
                    onChange={(e) => setEx(i, "unit", e.target.value)}
                    className={cn(inputCls(), "text-center px-1")}
                  >
                    <option value="kg">kg</option>
                    <option value="lbs">lbs</option>
                  </select>
                </div>
              </div>

              {/* 더보기 토글 */}
              <button
                type="button"
                onClick={() => toggleExpanded(i)}
                className="w-full flex items-center justify-between gap-2 text-xs text-gray-400 hover:text-indigo-600 transition-colors"
              >
                <span className="flex flex-wrap gap-1.5 flex-1 text-left">
                  {!ex.expanded && ex.bodyParts.map((p) => (
                    <span key={p} className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-500">{BODY_PART_LABELS[p as BodyPart] ?? p}</span>
                  ))}
                  {!ex.expanded && ex.memo.trim() && <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">메모 있음</span>}
                  {!ex.expanded && ex.videoUrls.length > 0 && <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-600">영상 {ex.videoUrls.length}개</span>}
                </span>
                <span className="flex items-center gap-1 shrink-0 font-medium">
                  {ex.expanded ? "간략히" : "더보기"}
                  {ex.expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                </span>
              </button>

              {ex.expanded && (
                <>
                  {/* 부위 태그 */}
                  <div className="flex flex-wrap gap-1.5">
                    {BODY_PART_ORDER.map((part) => (
                      <button
                        key={part}
                        type="button"
                        onClick={() => toggleBodyPart(i, part)}
                        className={cn(
                          "px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors",
                          ex.bodyParts.includes(part)
                            ? "bg-indigo-600 text-white border-indigo-600"
                            : "bg-white text-gray-500 border-gray-200 hover:bg-gray-100"
                        )}
                      >
                        {BODY_PART_LABELS[part]}
                      </button>
                    ))}
                  </div>

                  {/* 메인 운동 여부 */}
                  <label className="flex items-center gap-1.5 text-xs text-gray-500 cursor-pointer w-fit">
                    <input
                      type="checkbox"
                      checked={ex.isMain}
                      onChange={() => toggleMain(i)}
                      className="accent-indigo-600"
                    />
                    메인 운동 (월간 리포트에서 중량·세트·반복수 추적)
                  </label>

                  {/* 메모 */}
                  <input
                    value={ex.memo}
                    onChange={(e) => setEx(i, "memo", e.target.value)}
                    className={inputCls()}
                    placeholder="메모 (선택)"
                  />

                  {/* 영상 업로드 */}
                  <div className="space-y-1.5">
                    <input
                      ref={(el) => { videoInputRefs.current[i] = el; }}
                      type="file"
                      accept="video/*"
                      className="hidden"
                      onChange={(e) => { const f = e.target.files?.[0]; if (f) handleVideoSelect(i, f); }}
                    />
                    {ex.videoUrls.map((url, vi) => (
                      <div key={url} className="flex items-center gap-2 py-1">
                    <CheckCircle size={15} className="text-emerald-500 shrink-0" />
                    <span className="text-xs text-emerald-600 font-medium flex-1 truncate">영상 {vi + 1} 등록됨</span>
                    {originalVideosRef.current.has(url) && (
                      <button
                        type="button"
                        onClick={() => analyzeVideoFor(url)}
                        disabled={!!analyzingUrl}
                        className="press flex items-center gap-1 h-7 px-2 rounded-lg bg-indigo-50 text-[12px] font-semibold text-indigo-600 disabled:opacity-50"
                      >
                        {analyzingUrl === url ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                        {analyzingUrl === url ? "분석 중" : "중량·횟수 알아내기"}
                      </button>
                    )}
                    <button type="button" onClick={() => removeVideo(i, vi)} className="p-1 text-gray-300 hover:text-red-400 transition-colors">
                      <X size={14} />
                    </button>
                  </div>
                ))}
                {ex.videoUploading ? (
                  <div className="flex items-center gap-2 py-1">
                    <Loader2 size={15} className="animate-spin text-indigo-500 shrink-0" />
                    <span className="text-xs text-gray-400">
                      {ex.videoStage === "compressing" ? "영상 압축 중..." : `영상 업로드 중... ${ex.videoProgress}%`}
                    </span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => videoInputRefs.current[i]?.click()}
                    className="flex items-center gap-2 py-2 px-3 w-full border border-dashed border-gray-200 rounded-lg text-xs text-gray-400 hover:text-indigo-600 hover:border-indigo-300 active:bg-indigo-50 transition-colors"
                  >
                    <Video size={14} />
                    {ex.videoUrls.length > 0 ? "영상 추가 첨부" : "영상 첨부 (카메라롤 또는 파일, 50MB 이하)"}
                  </button>
                )}
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* 메모: 회원 피드백(노션 일지에 들어감) */}
      <div className="bg-gray-50 rounded-2xl p-4 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <label htmlFor="session-memo" className="text-sm font-semibold text-gray-700">회원 피드백</label>
            <span className="text-xs text-gray-500">노션 일지에 들어가요</span>
          </div>
          <FeedbackRecorderButton hasExisting={!!memo.trim() || !!trainerNote.trim()} onResult={applyFeedbackResult} />
        </div>
        <textarea
          id="session-memo"
          value={memo}
          onChange={(e) => setMemo(e.target.value)}
          className={cn(inputCls(), "h-24 resize-none")}
          placeholder="오늘 수업 피드백, 컨디션 등"
        />
      </div>

      {/* 트레이너 전용 메모: 노션·회원에게 공유되지 않음 */}
      <div className="bg-gray-50 rounded-2xl p-4 space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor="trainer-note" className="text-sm font-semibold text-gray-700">트레이너 메모</label>
          <span className="flex items-center gap-1 text-xs text-gray-500"><Lock size={12} strokeWidth={2} /> 회원에게 공유되지 않아요</span>
        </div>
        <textarea
          id="trainer-note"
          value={trainerNote}
          onChange={(e) => setTrainerNote(e.target.value)}
          className={cn(inputCls(), "h-28 resize-none")}
          placeholder="회원 특이사항, 다음 수업에 챙길 것"
        />
      </div>

      {/* 녹음 내용 (녹음 화면에서 넘어온 경우) */}
      {transcript.trim() && (
        <div className="bg-gray-50 rounded-2xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setTranscriptOpen((v) => !v)}
              className="flex items-center gap-1.5 text-sm font-semibold text-gray-700"
            >
              <Mic size={15} className="text-gray-500" /> 녹음 내용
              {transcriptOpen ? <ChevronUp size={16} className="text-gray-400" /> : <ChevronDown size={16} className="text-gray-400" />}
            </button>
            <Link href={clientId ? `/sessions/record?clientId=${clientId}` : "/sessions/record"} className="text-xs text-indigo-600 font-medium">녹음 화면으로</Link>
          </div>
          {transcriptOpen && (
            <p className="text-sm text-gray-600 leading-relaxed whitespace-pre-wrap break-keep">{transcript}</p>
          )}
        </div>
      )}

      {/* 저장 버튼: 하단 고정 */}
      <div className="fixed left-0 right-0 lg:left-60 bottom-0 z-20 bg-white px-5 pt-3 pb-[calc(2rem+env(safe-area-inset-bottom))]">
        <div className="max-w-2xl mx-auto">
          <button
            type="submit"
            disabled={loading || !clientId}
            className="press w-full h-14 rounded-2xl bg-indigo-600 active:bg-indigo-700 text-white text-[17px] font-semibold disabled:bg-gray-200 disabled:text-gray-400 flex items-center justify-center gap-2"
          >
            {loading && <Loader2 size={18} className="animate-spin" />}
            {loading ? "저장하고 있어요" : !clientId ? "회원을 선택해 주세요" : "저장하기"}
          </button>
        </div>
      </div>
    </form>
  );
}

function inputCls() {
  return "w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition bg-white";
}
