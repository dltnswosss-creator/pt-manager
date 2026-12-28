"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { SonioxClient, Recording, RealtimeResult } from "@soniox/client";
import { ChevronLeft, ChevronDown, Mic, Loader2, Video, X, CheckCircle } from "lucide-react";
import { cn, todayLocal, uploadWithProgress } from "@/lib/utils";
import { maybeCompressVideo } from "@/lib/video";
import VideoCamera from "@/components/VideoCamera";
import { analyzeExerciseVideo, readVideoTiming } from "@/lib/videoAnalysis";
import { GatedRecording } from "@/lib/speechGate";
import { COMMON_EXERCISES, type SessionAnalysis } from "@/lib/types";
import {
  AI_HANDOFF_KEY, loadRecording, saveRecording, migrateLegacyRecording, formatTranscript, type RecordingEntry,
  loadVideos, saveVideos, transcriptBetween, type PendingVideo,
} from "@/lib/sessionRecording";

// 수업 녹음 화면: 버튼을 한 번 누르면 녹음이 켜지고 다시 누르면 꺼진다. 말한 문장이 목록에 쌓인다.
// 켤 때마다 Soniox 실시간 STT에 새로 연결한다. 마이크가 먼저 켜지고 연결되는 동안의 음성은 SDK가 버퍼링하므로
// 첫마디가 잘리지 않고, 과금은 켜 둔 시간만큼 된다.
// 끝나면 AI가 문장들을 분석해 수업 기록 작성 화면으로 넘긴다.

type Entry = RecordingEntry;
type Client = { id: number; name: string };
type ScheduleLite = { date: string; startTime: string; endTime: string | null; clientId: number; locationName: string | null };

// Soniox 제어 토큰(<end>, <fin>)은 SDK가 걸러 주지만 혹시 남아 있으면 무시한다.
// 문장 구분은 SDK의 "endpoint" 이벤트(말이 끊긴 지점)로 한다.
const SAVER_KEY = "pt-manager:stt-saver";

type RecLike = {
  on(event: "connected", handler: () => void): void;
  on(event: "result", handler: (r: RealtimeResult) => void): void;
  on(event: "endpoint", handler: () => void): void;
  on(event: "error", handler: (err: Error) => void): void;
  stop(): Promise<void>;
  cancel(): void;
};

const CONTROL_TOKEN = /^<\w+>$/;
// 마지막으로 녹음 화면에서 고른 회원 (회원 상세가 아닌 곳에서 들어왔을 때 이어서 보여주기 위함)
const LAST_CLIENT_KEY = "pt-manager:session-recording:last";

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
};

// 오늘 일정 중 지금 진행 중이거나 30분 안에 시작/종료되는 수업의 회원
function pickCurrentClient(schedules: ScheduleLite[]): number | null {
  const now = new Date();
  const today = todayLocal(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  let best: { clientId: number; dist: number } | null = null;
  for (const s of schedules) {
    if (s.date !== today) continue;
    const start = toMin(s.startTime);
    const end = s.endTime ? toMin(s.endTime) : start + 60;
    if (nowMin < start - 30 || nowMin > end + 30) continue;
    const dist = Math.abs(nowMin - start);
    if (!best || dist < best.dist) best = { clientId: s.clientId, dist };
  }
  return best?.clientId ?? null;
}

export default function SessionRecorder({
  clients,
  schedules,
  defaultClientId,
}: {
  clients: Client[];
  schedules: ScheduleLite[];
  defaultClientId?: number;
}) {
  const router = useRouter();
  const [clientId, setClientId] = useState<number | "">(defaultClientId ?? "");
  const [clientAuto, setClientAuto] = useState(false);
  const [entries, setEntries] = useState<Entry[]>([]);
  // 영상 분석처럼 나중에 실행되는 작업이 최신 문장 목록을 읽을 수 있게
  const entriesRef = useRef<Entry[]>([]);
  useEffect(() => { entriesRef.current = entries; }, [entries]);
  const [partials, setPartials] = useState<Record<string, string>>({});
  const [recording, setRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [connecting, setConnecting] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [deleted, setDeleted] = useState<{ entry: Entry; index: number } | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  // 버튼을 뗀 뒤 마지막 인식 결과를 기다리는 녹음 수 (그동안 회원을 바꾸면 결과가 다른 회원 쪽에 들어가므로 막는다)
  const [finishing, setFinishing] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  // 녹음 중 그 자리에서 찍는 영상 (찍기 전에 운동명을 직접 고름)
  const [videos, setVideos] = useState<PendingVideo[]>([]);
  const [videoPickerOpen, setVideoPickerOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [videoQuery, setVideoQuery] = useState("");
  const [pendingVideoName, setPendingVideoName] = useState<string | null>(null);
  const [videoUploading, setVideoUploading] = useState(false);
  const [videoStage, setVideoStage] = useState<"compressing" | "uploading">("uploading");
  const [videoProgress, setVideoProgress] = useState(0);
  const [videoError, setVideoError] = useState<string | null>(null);

  const clientRef = useRef<SonioxClient | null>(null);
  const activeRef = useRef<{ rec: RecLike; startedAt: number } | null>(null);
  // 절약 모드: 말소리가 있을 때만 음성 인식에 연결 (연결된 시간만큼 요금이 나가서). 기본 켜짐, 기기별로 기억
  const [saver, setSaver] = useState(true);
  const [saverRatio, setSaverRatio] = useState<number | null>(null);
  useEffect(() => {
    try { if (localStorage.getItem(SAVER_KEY) === "off") setSaver(false); } catch {}
  }, []);
  const toggleSaver = () => {
    setSaver((v) => {
      try { localStorage.setItem(SAVER_KEY, v ? "off" : "on"); } catch {}
      return !v;
    });
  };
  const loadedRef = useRef(false);
  const listEndRef = useRef<HTMLDivElement>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  // 진행 중인 영상 분석 (AI 기록 작성 전에 끝날 때까지 기다린다)
  const videoAnalysesRef = useRef<Map<string, Promise<void>>>(new Map());
  const [waitingVideos, setWaitingVideos] = useState(false);

  // 해당 회원의 녹음 문장. 회원 없이 녹음해 둔 문장이 있으면 그 회원 쪽으로 옮겨 이어붙인다.
  const entriesFor = (id: number | ""): Entry[] => {
    const own = loadRecording(id);
    if (!id) return own;
    const unassigned = loadRecording("");
    if (unassigned.length === 0) return own;
    saveRecording("", []);
    return [...own, ...unassigned];
  };

  // 해당 회원의 녹음 중 찍은 영상. 문장과 같은 방식으로 회원 없는 상태의 영상을 옮겨 이어붙인다.
  const videosFor = (id: number | ""): PendingVideo[] => {
    const own = loadVideos(id);
    if (!id) return own;
    const unassigned = loadVideos("");
    if (unassigned.length === 0) return own;
    saveVideos("", []);
    return [...own, ...unassigned];
  };

  const changeClient = (next: number | "") => {
    if (next === clientId) return;
    // 회원 없이 녹음 중이던 문장/영상은 새로 고른 회원 쪽으로 옮긴다 (현재 화면 상태 기준)
    const carry = !clientId && next ? entries : [];
    if (carry.length) saveRecording("", []);
    const nextEntries = [...loadRecording(next), ...carry];
    const videoCarry = !clientId && next ? videos : [];
    if (videoCarry.length) saveVideos("", []);
    const nextVideos = [...loadVideos(next), ...videoCarry];
    setClientId(next);
    setClientAuto(false);
    setEntries(nextEntries);
    setVideos(nextVideos);
    setEditingId(null);
    setDeleted(null);
  };

  // 녹음 내용 복원 + 회원 자동 선택.
  // localStorage와 현재 시각은 서버 렌더링 때 알 수 없어 마운트 후에 반영한다 (렌더 중에 읽으면 hydration 불일치)
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    // 개발 모드(StrictMode)에서 effect가 두 번 실행돼도 복원은 한 번만
    // (두 번째 실행 때는 자동 저장이 초기값으로 덮어쓴 뒤라 빈 내용을 다시 읽게 됨)
    if (loadedRef.current) return;
    migrateLegacyRecording();

    // 회원 결정: 회원 상세에서 들어옴 > (회원 없이 녹음해 둔 문장이 있으면 그걸 그대로 보여줌)
    //            > 지금 진행 중인 일정 > 마지막으로 녹음하던 회원(남은 문장이 있을 때)
    let initial: number | "" = "";
    if (defaultClientId) {
      initial = defaultClientId;
    } else if (loadRecording("").length > 0) {
      initial = "";
    } else {
      const auto = pickCurrentClient(schedules);
      if (auto) {
        initial = auto;
        setClientAuto(true);
      } else {
        try {
          const last = Number(localStorage.getItem(LAST_CLIENT_KEY));
          if (last && clients.some((c) => c.id === last) && loadRecording(last).length > 0) initial = last;
        } catch {}
      }
    }
    setClientId(initial);
    setEntries(entriesFor(initial));
    // 새로 열었을 때 "분석 중"으로 남은 영상은 이전 화면에서 분석이 끊긴 것이라 실패로 표시한다
    setVideos(videosFor(initial).map((v) => v.analysisStatus === "pending" ? { ...v, analysisStatus: "failed" as const } : v));
    loadedRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  // 녹음 내용은 회원별로 기기에 계속 임시 저장 (새로고침·화면 이동에도 유지)
  useEffect(() => {
    if (!loadedRef.current) return;
    try {
      saveRecording(clientId, entries);
      if (clientId) localStorage.setItem(LAST_CLIENT_KEY, String(clientId));
    } catch {}
  }, [entries, clientId]);

  // 찍은 영상 목록도 회원별로 기기에 계속 임시 저장
  useEffect(() => {
    if (!loadedRef.current) return;
    saveVideos(clientId, videos);
  }, [videos, clientId]);

  // 선택한 회원이 예전에 한 운동 이름 → 음성 인식 힌트와 AI 분석에 사용
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!clientId) { setHistory([]); return; }
      try {
        const res = await fetch(`/api/clients/${clientId}`);
        const data = await res.json();
        if (cancelled) return;
        const names = new Set<string>();
        for (const s of data.sessions ?? []) for (const e of s.exercises ?? []) names.add(e.name);
        setHistory([...names]);
      } catch {
        if (!cancelled) setHistory([]);
      }
    })();
    return () => { cancelled = true; };
  }, [clientId]);

  // 녹음 경과 시간
  useEffect(() => {
    if (!recording) return;
    const t0 = Date.now();
    const id = setInterval(() => {
      setElapsedMs(Date.now() - t0);
      const rec = activeRef.current?.rec;
      setSaverRatio(rec instanceof GatedRecording ? rec.openRatio : null);
    }, 200);
    return () => clearInterval(id);
  }, [recording]);

  // 녹음 중에는 화면이 꺼지면 모바일 브라우저가 마이크를 끊으므로 화면 꺼짐을 막고,
  // 실수로 페이지를 떠나지 않도록 경고한다
  useEffect(() => {
    if (!recording) return;
    let lock: WakeLockSentinel | null = null;
    const requestLock = async () => {
      try {
        if ("wakeLock" in navigator && document.visibilityState === "visible") {
          lock = await navigator.wakeLock.request("screen");
        }
      } catch {}
    };
    const onVisible = () => { if (document.visibilityState === "visible") requestLock(); };
    const onBeforeUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    requestLock();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("beforeunload", onBeforeUnload);
      lock?.release().catch(() => {});
    };
  }, [recording]);

  // 새 문장이 생기면 맨 아래로
  useEffect(() => {
    listEndRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [entries.length, partials]);

  // 페이지를 떠나면 진행 중인 녹음 연결을 닫는다
  useEffect(() => () => activeRef.current?.rec.cancel(), []);

  const knownExercises = [...new Set([...history, ...COMMON_EXERCISES])];
  const videoSuggestions = (videoQuery.trim()
    ? knownExercises.filter((n) => n.toLowerCase().includes(videoQuery.trim().toLowerCase()))
    : knownExercises
  ).slice(0, 8);

  const getClient = async () => {
    if (clientRef.current) return clientRef.current;
    const { SonioxClient } = await import("@soniox/client");
    clientRef.current = new SonioxClient({
      config: async () => {
        const res = await fetch("/api/stt/token", { method: "POST" });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.api_key) throw new Error(data.error ?? "음성 인식 연결 키를 받지 못했습니다");
        return { api_key: data.api_key as string };
      },
    });
    return clientRef.current;
  };

  // 한 번 누르는 동안의 인식 결과를 문장 단위로 목록에 반영
  const handleResult = (ctx: { entryId: string | null; speaker: string | null }, result: RealtimeResult) => {
    let partial = "";
    for (const t of result.tokens) {
      const text = t.text;
      if (CONTROL_TOKEN.test(text.trim())) continue;
      if (!t.is_final) { partial += text; continue; }
      // 말하는 사람이 바뀌면 새 문장으로 나눈다 (트레이너/회원 말이 한 문장에 섞이지 않게)
      if (t.speaker && ctx.speaker && t.speaker !== ctx.speaker) ctx.entryId = null;
      if (t.speaker) ctx.speaker = t.speaker;
      if (!ctx.entryId) {
        const entry: Entry = { id: newId(), text: text.trimStart(), at: new Date().toISOString(), speaker: t.speaker ?? undefined };
        ctx.entryId = entry.id;
        setEntries((prev) => [...prev, entry]);
      } else {
        const id = ctx.entryId;
        setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, text: e.text + text } : e)));
      }
    }
    // 아직 확정 전인 말은 현재 문장 뒤에 흐리게 보여준다 (문장이 아직 없으면 임시 자리)
    const key = ctx.entryId ?? "__pending__";
    setPartials((p) => {
      const n = { ...p };
      if (partial.trim()) n[key] = partial; else delete n[key];
      if (ctx.entryId) delete n.__pending__;
      return n;
    });
  };

  const startRecording = async () => {
    if (activeRef.current || analyzing) return;
    setError(null);
    setHint(null);
    setElapsedMs(0);
    setRecording(true);
    setConnecting(true);
    navigator.vibrate?.(20);

    try {
      const client = await getClient();
      const { AudioPermissionError, AudioDeviceError } = await import("@soniox/client");
      const ctx = { entryId: null as string | null, speaker: null as string | null };
      const options = {
        model: "stt-rt-v6",
        language_hints: ["ko"],
        enable_endpoint_detection: true,
        // 수업 대화가 통째로 녹음되므로 트레이너/회원 말을 구분해 AI가 누가 한 말인지 알 수 있게 한다
        enable_speaker_diarization: true,
        context: {
          general: [
            { key: "domain", value: "퍼스널 트레이닝(PT) 헬스 수업" },
            { key: "participants", value: "트레이너와 회원의 1:1 수업 대화" },
          ],
          terms: knownExercises.slice(0, 100),
        },
        // 켜 둔 채로 오래 녹음할 수 있으니 연결이 끊기면 자동으로 다시 붙는다 (끊긴 동안의 음성은 SDK가 버퍼링)
        auto_reconnect: true,
        max_reconnect_attempts: 5,
      };
      const rec: RecLike = saver
        ? new GatedRecording(client, options)
        : (client.realtime.record(options) as unknown as RecLike);
      activeRef.current = { rec, startedAt: Date.now() };
      rec.on("connected", () => setConnecting(false));
      rec.on("result", (r) => handleResult(ctx, r));
      // 말이 끊긴 지점 → 다음 말은 새 문장으로
      rec.on("endpoint", () => { ctx.entryId = null; });
      rec.on("error", (err) => {
        console.error("녹음 오류:", err);
        if (err instanceof AudioPermissionError) setError("마이크 권한이 필요해요. 브라우저 설정에서 마이크를 허용해 주세요.");
        else if (err instanceof AudioDeviceError) setError("마이크를 찾을 수 없어요.");
        else setError(err.message || "녹음 중 문제가 생겼어요");
        if (activeRef.current?.rec === rec) activeRef.current = null;
        setRecording(false);
        setConnecting(false);
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "녹음을 시작하지 못했어요");
      activeRef.current = null;
      setRecording(false);
      setConnecting(false);
    }
  };

  const toggleRecording = () => {
    if (activeRef.current) stopRecording();
    else startRecording();
  };

  const stopRecording = async () => {
    const active = activeRef.current;
    setRecording(false);
    setConnecting(false);
    if (!active) return;
    activeRef.current = null;

    setFinishing((n) => n + 1);
    try {
      await active.rec.stop(); // 남은 음성까지 확정된 결과를 받은 뒤 종료
    } catch (err) {
      console.error("녹음 종료 오류:", err);
    } finally {
      setFinishing((n) => n - 1);
    }
    setPartials({});
    setEntries((prev) => prev.filter((e) => e.text.trim()));
  };

  // 데스크톱: 스페이스바로 녹음 켜기/끄기
  useEffect(() => {
    const isTyping = (el: EventTarget | null) =>
      el instanceof HTMLElement && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.tagName === "BUTTON");
    const down = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat || isTyping(e.target) || editingId || analyzing) return;
      e.preventDefault();
      toggleRecording();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  });

  const startEdit = (e: Entry) => {
    setEditingId(e.id);
    setEditText(e.text);
  };
  const saveEdit = () => {
    if (!editingId) return;
    const text = editText.trim();
    if (!text) {
      removeEntry(editingId);
    } else {
      setEntries((prev) => prev.map((e) => (e.id === editingId ? { ...e, text } : e)));
    }
    setEditingId(null);
  };
  const removeEntry = (id: string) => {
    const index = entries.findIndex((e) => e.id === id);
    if (index === -1) return;
    setDeleted({ entry: entries[index], index });
    setEntries((prev) => prev.filter((e) => e.id !== id));
  };
  const undoDelete = () => {
    if (!deleted) return;
    setEntries((prev) => {
      const copy = [...prev];
      copy.splice(Math.min(deleted.index, copy.length), 0, deleted.entry);
      return copy;
    });
    setDeleted(null);
  };

  // 삭제 실행 취소 안내는 잠시 후 사라짐
  useEffect(() => {
    if (!deleted) return;
    const t = setTimeout(() => setDeleted(null), 5000);
    return () => clearTimeout(t);
  }, [deleted]);

  const clearAll = () => {
    if (!confirm("녹음한 문장을 모두 지울까요?")) return;
    setEntries([]);
    setDeleted(null);
  };

  // 영상 촬영: 찍기 전에 운동명을 고르거나, "영상으로 알아내기"를 고른다.
  // 중량·횟수는 녹음 전사본에 촬영 구간을 표시해 AI 기록 작성 때 함께 뽑는다(추가 비용 없음).
  // 운동명을 안 골랐을 때만 영상 장면으로 운동명을 알아낸다(경량 모델, 영상 소리 대신 그 구간 녹음 문장 사용).
  const openVideoPicker = () => {
    setVideoQuery("");
    setVideoError(null);
    setVideoPickerOpen(true);
  };

  // name이 빈 문자열이면 운동명을 영상으로 알아낸다
  const pickExerciseForVideo = (name: string, auto = false) => {
    const trimmed = name.trim();
    if (!trimmed && !auto) return;
    setPendingVideoName(trimmed);
    setVideoPickerOpen(false);
    // 앱 안 카메라로 찍는다 (기본 카메라 연동은 iOS가 영상을 심하게 압축함)
    setCameraOpen(true);
  };

  const handleVideoFile = async (file: File) => {
    const exerciseName = pendingVideoName;
    setPendingVideoName(null);
    if (exerciseName === null) return;
    if (file.size > 200 * 1024 * 1024) {
      setVideoError("영상은 200MB 이하만 업로드 가능합니다.");
      return;
    }
    setVideoError(null);
    setVideoUploading(true);
    setVideoStage("compressing");
    setVideoProgress(0);
    const id = newId();
    const timing = await readVideoTiming(file);
    // 운동명을 안 골랐을 때만 분석한다. 압축본에는 소리가 없어서 원본 파일로, 업로드와 동시에 시작
    // 업로드가 끝난 뒤(그 사이 세트 마지막 문장까지 받아 적힌 뒤) 시작한다
    const startAnalysis = () => exerciseName
      ? null
      : analyzeExerciseVideo(file, {
        knownExercises,
        clientId: clientId || null,
        transcript: transcriptBetween(entriesRef.current, timing.startAt, timing.endAt),
      })
        .then((result) => ({ ok: true as const, result }))
        .catch((err) => { console.error("영상 분석 실패:", err); return { ok: false as const }; });
    let uploaded = false;
    try {
      const { blob, fileName } = await maybeCompressVideo(file);
      setVideoStage("uploading");
      const res = await fetch("/api/upload/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileName, fileSize: blob.size }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "영상 업로드에 실패했습니다.");
      await uploadWithProgress(data.signedUrl, blob, (pct) => setVideoProgress(pct));
      setVideos((prev) => [...prev, {
        id, exerciseName, url: data.publicUrl, at: new Date().toISOString(), ...timing,
        analysis: null, ...(exerciseName ? {} : { analysisStatus: "pending" as const }),
      }]);
      uploaded = true;
      navigator.vibrate?.(20);
    } catch (err) {
      const timedOut = err instanceof Error && err.message === "upload timed out";
      setVideoError(timedOut ? "업로드가 너무 오래 걸려 취소했습니다. 다시 시도해주세요." : "영상 업로드에 실패했습니다. 네트워크 상태를 확인해주세요.");
    }
    setVideoUploading(false);
    if (videoInputRef.current) videoInputRef.current.value = "";
    const analysis = uploaded ? startAnalysis() : null;
    if (!analysis) return;
    const done = analysis.then((r) => {
      setVideos((prev) => prev.map((v) => v.id !== id ? v : r.ok
        ? { ...v, exerciseName: v.exerciseName || r.result.exercise, analysis: r.result, analysisStatus: "done" }
        : { ...v, analysisStatus: "failed" }));
    }).finally(() => videoAnalysesRef.current.delete(id));
    videoAnalysesRef.current.set(id, done);
  };

  const removeVideo = (id: string) => {
    setVideos((prev) => prev.filter((v) => v.id !== id));
  };

  const analyze = async () => {
    let latest = entries;
    if (activeRef.current) {
      // 녹음 중이면 멈추고, 마지막 음성까지 확정된 문장 목록을 받아서 분석한다
      await stopRecording();
      latest = await new Promise<Entry[]>((resolve) => setEntries((prev) => { resolve(prev); return prev; }));
    }
    if (!formatTranscript(latest)) return;
    setAnalyzing(true);
    setError(null);
    let latestVideos = videos;
    if (videoAnalysesRef.current.size > 0) {
      setWaitingVideos(true);
      // 너무 오래 걸리면(네트워크 등) 기다리지 않고 진행한다: 분석이 안 된 영상은 영상만 붙는다
      await Promise.race([
        Promise.all(videoAnalysesRef.current.values()),
        new Promise((r) => setTimeout(r, 90_000)),
      ]);
      setWaitingVideos(false);
      latestVideos = await new Promise<PendingVideo[]>((resolve) => setVideos((prev) => { resolve(prev); return prev; }));
    }
    // 영상 촬영 구간을 전사본에 표시해서 넘긴다 (그 사이의 카운트·중량 = 그 운동의 세트)
    const transcript = formatTranscript(latest, latestVideos);
    try {
      const res = await fetch("/api/sessions/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript, knownExercises, clientId: clientId || null }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "녹음 분석에 실패했어요");
      localStorage.setItem(AI_HANDOFF_KEY, JSON.stringify({
        clientId: clientId || null,
        recordingClientId: clientId || null, // 수업 기록을 저장하면 이 회원의 녹음 문장/영상을 지운다
        transcript,
        analysis: data as SessionAnalysis,
        videos: latestVideos,
      }));
      router.push(clientId ? `/sessions/new?clientId=${clientId}` : "/sessions/new");
    } catch (err) {
      setError(err instanceof Error ? err.message : "녹음 분석에 실패했어요");
      setAnalyzing(false);
    }
  };

  const busy = recording || analyzing || finishing > 0;
  const pendingPartial = partials.__pending__;
  const client = clients.find((c) => c.id === clientId);
  const today = todayLocal();
  const todaySchedule = clientId ? schedules.find((s) => s.clientId === clientId && s.date === today) : undefined;
  const started = entries.length > 0 || !!pendingPartial || recording;
  const editing = editingId ? entries.find((e) => e.id === editingId) ?? null : null;
  const elapsedSec = Math.floor(elapsedMs / 1000);

  // 회원 고르기: 칩/제목 위에 투명한 select를 덮어 기본 선택창을 띄운다
  const clientSelect = (
    <select
      aria-label="회원 선택"
      value={clientId}
      onChange={(e) => changeClient(e.target.value ? Number(e.target.value) : "")}
      disabled={busy}
      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-default"
    >
      <option value="">회원 선택 안 함</option>
      {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </select>
  );

  return (
    <div className="max-w-2xl mx-auto bg-white">
      {/* 상단 바 */}
      <header className="sticky top-0 z-10 bg-white h-14 px-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))}
          className="w-11 h-11 flex items-center justify-center text-gray-900 shrink-0"
          aria-label="뒤로"
        >
          <ChevronLeft size={26} strokeWidth={2} />
        </button>
        {started && (
          <span className="relative min-w-0 flex items-center gap-1 text-[17px] font-semibold text-gray-900">
            <span className="truncate">{client ? `${client.name} 님` : "회원 미지정"}</span>
            <ChevronDown size={18} className="text-gray-400 shrink-0" />
            {clientSelect}
          </span>
        )}
        <button
          type="button"
          onClick={analyze}
          disabled={analyzing || finishing > 0 || (entries.length === 0 && !recording)}
          className="press h-11 px-3 text-[17px] font-semibold text-indigo-600 disabled:text-gray-300 shrink-0"
        >
          정리
        </button>
      </header>

      {/* 시작 전: 누구의 수업인지 크게 */}
      {!started && (
        <div className="px-5 pt-2 space-y-3">
          <h1 className="text-[28px] leading-snug font-bold text-gray-900 break-keep">
            {client ? <>{client.name} 님 수업을<br />기록할게요</> : <>누구의 수업을<br />기록할까요?</>}
          </h1>
          <div className="flex items-center flex-wrap gap-2">
            {todaySchedule && (
              <span className="text-[15px] text-gray-500">
                {todaySchedule.startTime}{todaySchedule.endTime ? ` – ${todaySchedule.endTime}` : ""}
                {todaySchedule.locationName ? ` · ${todaySchedule.locationName}` : ""}
              </span>
            )}
            <span className="press relative h-8 px-2.5 rounded-lg bg-gray-100 text-[13px] font-medium text-gray-700 flex items-center">
              {client ? "회원 변경" : "회원 선택"}
              {clientSelect}
            </span>
          </div>
          {clientAuto && client && (
            <p className="text-[13px] text-indigo-600">지금 진행 중인 일정의 회원이에요</p>
          )}
        </div>
      )}

      {/* 말한 문장: 한 문단 안에서 이어지고, 탭하면 수정 시트가 열린다 */}
      <div className="px-5 pt-5 pb-[300px]">
        {started && (
          <p className="text-[17px] leading-[2.4] text-gray-900 break-keep">
            {entries.map((e) => (
              <span key={e.id}>
                <span
                  role="button"
                  tabIndex={0}
                  onClick={() => { if (!busy) startEdit(e); }}
                  onKeyDown={(ev) => { if (!busy && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); startEdit(e); } }}
                  className={cn(
                    // 줄이 넘어가면 잘린 쪽은 모서리 없이 이어져 한 문장이 계속된다는 게 보이게 한다
                    "rounded-[10px] px-2.5 py-1 box-decoration-slice transition-colors cursor-pointer",
                    editingId === e.id ? "bg-indigo-50 text-indigo-600 font-semibold" : "bg-gray-100 hover:bg-gray-200 active:bg-gray-200"
                  )}
                >
                  {e.text}
                  {partials[e.id] && <span className="text-gray-400">{partials[e.id]}</span>}
                </span>{" "}
              </span>
            ))}
            {pendingPartial && (
              <span className="rounded-[10px] px-2.5 py-1 box-decoration-slice bg-indigo-50 text-indigo-600">{pendingPartial}</span>
            )}
          </p>
        )}
        {entries.length > 0 && !busy && (
          <button type="button" onClick={clearAll} className="mt-6 text-[13px] font-medium text-gray-500 py-2">
            모두 지우기
          </button>
        )}
        <div ref={listEndRef} />
      </div>

      {/* 하단: 누르면 녹음 시작, 다시 누르면 멈춤 */}
      <div className="fixed left-0 right-0 lg:left-60 bottom-0 z-20 bg-white pt-3 pb-[calc(2rem+env(safe-area-inset-bottom))] flex flex-col items-center gap-3">
        {error && (
          <p className="px-5 text-center text-[13px] text-red-500 break-keep">{error}</p>
        )}
        {deleted && (
          <div className="mx-5 self-stretch max-w-md sm:self-center sm:w-full flex items-center justify-between gap-3 rounded-2xl bg-gray-800 px-4 py-3.5 text-[15px] text-white">
            <span>문장을 지웠어요</span>
            <button type="button" onClick={undoDelete} className="font-semibold text-indigo-300">되돌리기</button>
          </div>
        )}
        {videoError && (
          <p className="px-5 text-center text-[13px] text-red-500 break-keep">{videoError}</p>
        )}
        {videos.length > 0 && (
          <div className="w-full max-w-md px-5 flex flex-wrap justify-center gap-1.5">
            {videos.map((v) => (
              <span key={v.id} className="flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-medium">
                {v.analysisStatus === "pending" ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle size={12} />}
                {v.exerciseName || (v.analysisStatus === "pending" ? "운동 알아내는 중" : "이름 미확인")}
                {v.analysisStatus === "pending" && v.exerciseName && <span className="text-emerald-500">· 분석 중</span>}
                {v.analysisStatus === "done" && v.analysis && (v.analysis.weight != null || v.analysis.reps) && (
                  <span className="text-emerald-600/80">
                    · {[v.analysis.weight != null ? `${v.analysis.weight}${v.analysis.unit}` : null, v.analysis.reps ? (/^\d+$/.test(v.analysis.reps) ? `${v.analysis.reps}회` : v.analysis.reps) : null].filter(Boolean).join(" ")}
                  </span>
                )}
                {v.analysisStatus === "failed" && <span className="text-amber-600">· 분석 실패</span>}
                <button type="button" onClick={() => removeVideo(v.id)} aria-label={`${v.exerciseName || "운동"} 영상 삭제`} className="p-0.5 text-emerald-400 hover:text-red-500">
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
        )}
        {videoUploading && (
          <p className="flex items-center gap-1.5 text-xs text-gray-400">
            <Loader2 size={12} className="animate-spin" />
            {videoStage === "compressing" ? "영상 압축 중..." : `영상 업로드 중... ${videoProgress}%`}
          </p>
        )}
        <span className={cn("h-7 text-xl font-bold tabular-nums", recording ? "text-indigo-600" : "text-transparent")} aria-live="polite">
          {recording ? `${Math.floor(elapsedSec / 60)}:${String(elapsedSec % 60).padStart(2, "0")}` : "0:00"}
        </span>
        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={openVideoPicker}
            disabled={analyzing || videoUploading}
            aria-label="운동 영상 촬영"
            title="운동 영상 촬영"
            className="press w-12 h-12 rounded-full bg-gray-100 text-gray-600 flex items-center justify-center disabled:opacity-40 shrink-0"
          >
            <Video size={20} strokeWidth={2} />
          </button>
          <div className="relative w-[136px] h-[136px] flex items-center justify-center">
            {/* 녹음 중: 버튼 둘레가 천천히 숨쉬듯 커졌다 작아진다 */}
            <span
              aria-hidden="true"
              className={cn(
                "absolute inset-0 rounded-full bg-indigo-50 transition-opacity duration-200",
                recording ? "opacity-100 animate-[breathe_2s_ease-in-out_infinite]" : "opacity-0"
              )}
            />
            <button
              type="button"
              onClick={toggleRecording}
              disabled={analyzing || (!recording && finishing > 0)}
              aria-pressed={recording}
              aria-label={recording ? "녹음 멈추기" : "녹음 시작"}
              className={cn(
                "press relative w-[88px] h-[88px] rounded-full flex items-center justify-center text-white shadow-[0_4px_12px_rgba(49,130,246,0.24)] disabled:opacity-40",
                recording ? "bg-indigo-700" : "bg-indigo-600 active:bg-indigo-700"
              )}
            >
              {recording ? (
                <span className="w-7 h-7 rounded-md bg-white" />
              ) : finishing > 0 ? (
                <Loader2 size={30} className="animate-spin" />
              ) : (
                <Mic size={32} strokeWidth={2} />
              )}
            </button>
          </div>
          <span className="w-12 shrink-0" aria-hidden="true" />
        </div>
        <p className="text-[15px] text-gray-700">
          {recording
            ? (connecting ? "연결 중이에요, 말씀하셔도 돼요" : "녹음 중이에요 · 누르면 멈춰요")
            : finishing > 0
              ? "마지막 말까지 받아 적고 있어요"
              : (hint ?? "누르면 녹음을 시작해요")}
        </p>
        {recording && saverRatio != null ? (
          <p className="-mt-2 text-[13px] text-gray-500">절약 모드 · 말할 때만 연결해요 (지금까지 {Math.round(saverRatio * 100)}%)</p>
        ) : !recording && (
          <button type="button" onClick={toggleSaver} disabled={finishing > 0} className="press -mt-2 text-[13px] font-semibold text-gray-500">
            절약 모드 {saver ? "켜짐" : "꺼짐"} · {saver ? "말할 때만 연결해 비용을 줄여요" : "계속 연결해요"}
          </button>
        )}
        <p className="hidden lg:block -mt-2 text-[13px] text-gray-500">스페이스바로 켜고 끌 수 있어요</p>
      </div>

      {cameraOpen && pendingVideoName !== null && (
        <VideoCamera
          title={pendingVideoName || undefined}
          onCapture={(file) => { setCameraOpen(false); handleVideoFile(file); }}
          onClose={() => { setCameraOpen(false); setPendingVideoName(null); }}
          onPickFile={() => { setCameraOpen(false); videoInputRef.current?.click(); }}
        />
      )}

      {/* 앱 안 카메라가 안 될 때·앨범에서 고를 때 쓰는 숨은 파일 입력 (휴대폰이 촬영/앨범 메뉴를 띄움) */}
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) handleVideoFile(f); }}
      />

      {/* 영상 찍기 전 운동명 선택 바텀시트 */}
      {videoPickerOpen && (
        <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-labelledby="video-picker-title">
          <button type="button" aria-label="닫기" onClick={() => setVideoPickerOpen(false)} className="absolute inset-0 bg-[rgba(25,31,40,0.48)]" />
          <div className="absolute left-0 right-0 bottom-0 mx-auto max-w-2xl bg-white rounded-t-[20px] px-5 pt-3 pb-[calc(2rem+env(safe-area-inset-bottom))] space-y-4">
            <span className="block mx-auto w-9 h-1 rounded-full bg-gray-200" />
            <h2 id="video-picker-title" className="text-xl font-bold text-gray-900">어떤 운동 영상이에요?</h2>
            <input
              autoFocus
              value={videoQuery}
              onChange={(e) => setVideoQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); pickExerciseForVideo(videoQuery); } }}
              placeholder="운동명 입력 또는 아래에서 선택"
              className="w-full rounded-[14px] bg-gray-50 px-4 py-3 text-[17px] text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {videoSuggestions.length > 0 && (
              <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto">
                {videoSuggestions.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => pickExerciseForVideo(n)}
                    className="px-3 py-2 rounded-xl bg-gray-100 text-sm font-medium text-gray-700 hover:bg-indigo-50 hover:text-indigo-600 active:bg-indigo-100 transition-colors"
                  >
                    {n}
                  </button>
                ))}
              </div>
            )}
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => pickExerciseForVideo(videoQuery)}
                disabled={!videoQuery.trim()}
                className="press w-full h-14 rounded-2xl bg-indigo-600 active:bg-indigo-700 text-white text-[17px] font-semibold disabled:bg-gray-200 disabled:text-gray-400"
              >
                이 이름으로 촬영하기
              </button>
              <button
                type="button"
                onClick={() => pickExerciseForVideo("", true)}
                className="press w-full h-12 rounded-2xl text-[15px] font-semibold text-indigo-600"
              >
                운동명은 영상으로 알아내기
              </button>
              <p className="text-center text-[13px] text-gray-500 break-keep">중량·횟수는 녹음에서 알아내요. 촬영할 때 &ldquo;20킬로 12개&rdquo;처럼 말하거나 소리 내어 세면 정확해요.</p>
            </div>
          </div>
        </div>
      )}

      {/* 문장 수정 바텀시트 */}
      {editing && (
        <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-labelledby="sentence-sheet-title">
          <button type="button" aria-label="닫기" onClick={() => setEditingId(null)} className="absolute inset-0 bg-[rgba(25,31,40,0.48)]" />
          <div className="absolute left-0 right-0 bottom-0 mx-auto max-w-2xl bg-white rounded-t-[20px] px-5 pt-3 pb-[calc(2rem+env(safe-area-inset-bottom))] space-y-5">
            <span className="block mx-auto w-9 h-1 rounded-full bg-gray-200" />
            <h2 id="sentence-sheet-title" className="text-xl font-bold text-gray-900">문장 수정</h2>
            <label htmlFor="sentence-edit" className="sr-only">문장</label>
            <textarea
              id="sentence-edit"
              autoFocus
              value={editText}
              onChange={(ev) => setEditText(ev.target.value)}
              rows={3}
              className="w-full rounded-[14px] bg-gray-50 p-4 text-[17px] leading-relaxed text-gray-900 resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => { removeEntry(editing.id); setEditingId(null); }} className="press h-14 rounded-2xl bg-red-50 text-[17px] font-semibold text-red-500">
                삭제
              </button>
              <button type="button" onClick={saveEdit} className="press h-14 rounded-2xl bg-indigo-600 active:bg-indigo-700 text-[17px] font-semibold text-white">
                저장
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AI 정리 중 */}
      {analyzing && (
        <div className="fixed inset-0 z-[60] bg-white flex flex-col items-center justify-center gap-4 px-5 text-center">
          <Loader2 size={36} className="animate-spin text-indigo-600" />
          <p className="text-xl font-bold text-gray-900">{waitingVideos ? "운동 영상을 분석하고 있어요" : "수업 기록을 정리하고 있어요"}</p>
          <p className="text-[15px] text-gray-500">말씀하신 내용으로 운동과 피드백을 채워요</p>
        </div>
      )}
    </div>
  );
}
