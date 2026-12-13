"use client";

import { useEffect, useRef, useState } from "react";
import type { SonioxClient, Recording, RealtimeResult } from "@soniox/client";
import { Mic, Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";

// 수업이 끝난 뒤 트레이너가 자유롭게 소감을 말하면 그 내용을 정리해주는 버튼.
// SessionRecorder(수업 중 운동 콜아웃 녹음)와는 별개의 가벼운 녹음 — 문장 목록 없이 통째로 녹음해서 한 번에 분석한다.
// 결과는 회원에게 공유되는 피드백(memo)과 트레이너만 보는 메모(trainerNote)로 나뉘어 돌아온다.

const CONTROL_TOKEN = /^<\w+>$/;

export default function FeedbackRecorderButton({
  onResult,
  hasExisting,
}: {
  onResult: (memoText: string, trainerNoteText: string) => void;
  hasExisting: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);

  const clientRef = useRef<SonioxClient | null>(null);
  const activeRef = useRef<Recording | null>(null);
  const textRef = useRef("");

  useEffect(() => {
    if (!recording) return;
    const t0 = Date.now();
    const id = setInterval(() => setElapsedMs(Date.now() - t0), 200);
    return () => clearInterval(id);
  }, [recording]);

  useEffect(() => () => activeRef.current?.cancel(), []);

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

  const start = async () => {
    setError(null);
    textRef.current = "";
    setElapsedMs(0);
    setRecording(true);
    setConnecting(true);
    navigator.vibrate?.(20);
    try {
      const client = await getClient();
      const { AudioPermissionError, AudioDeviceError } = await import("@soniox/client");
      const rec = client.realtime.record({
        model: "stt-rt-v6",
        language_hints: ["ko"],
        enable_endpoint_detection: true,
        context: {
          general: [
            { key: "domain", value: "퍼스널 트레이닝(PT) 수업 후 트레이너의 소감/피드백 구술" },
            { key: "speaker", value: "트레이너가 수업이 끝난 뒤 회원에 대한 피드백을 자유롭게 말하는 중" },
          ],
        },
        auto_reconnect: true,
        max_reconnect_attempts: 5,
      });
      activeRef.current = rec;
      rec.on("connected", () => setConnecting(false));
      rec.on("result", (r: RealtimeResult) => {
        for (const t of r.tokens) {
          if (!t.is_final || CONTROL_TOKEN.test(t.text.trim())) continue;
          textRef.current += t.text;
        }
      });
      rec.on("error", (err) => {
        console.error("피드백 녹음 오류:", err);
        if (err instanceof AudioPermissionError) setError("마이크 권한이 필요해요. 브라우저 설정에서 마이크를 허용해 주세요.");
        else if (err instanceof AudioDeviceError) setError("마이크를 찾을 수 없어요.");
        else setError(err.message || "녹음 중 문제가 생겼어요");
        activeRef.current = null;
        setRecording(false);
        setConnecting(false);
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "녹음을 시작하지 못했어요");
      setRecording(false);
      setConnecting(false);
    }
  };

  const handleOpen = () => {
    if (hasExisting && !confirm("기존 피드백 내용을 새 녹음으로 바꿀까요?")) return;
    setOpen(true);
    start();
  };

  const stop = async () => {
    const rec = activeRef.current;
    setRecording(false);
    setConnecting(false);
    if (!rec) return;
    activeRef.current = null;
    try {
      await rec.stop();
    } catch (err) {
      console.error("피드백 녹음 종료 오류:", err);
    }

    const transcript = textRef.current.trim();
    if (!transcript) {
      setOpen(false);
      return;
    }

    setAnalyzing(true);
    try {
      const res = await fetch("/api/sessions/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "피드백 정리에 실패했어요");

      const memoSections: string[] = [];
      if (data.workoutFeedback?.trim()) memoSections.push(`💪 운동 피드백\n${data.workoutFeedback.trim()}`);
      if (data.lifestyleFeedback?.trim()) memoSections.push(`🍎 영양&생활습관 피드백\n${data.lifestyleFeedback.trim()}`);

      const trainerNoteSections: string[] = [];
      if (data.conditionNotes?.trim()) trainerNoteSections.push(`수업 메모\n${data.conditionNotes.trim()}`);

      if (memoSections.length === 0 && trainerNoteSections.length === 0) {
        setError("말씀하신 내용에서 피드백을 찾지 못했어요");
        return;
      }
      onResult(memoSections.join("\n\n"), trainerNoteSections.join("\n\n"));
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "피드백 정리에 실패했어요");
    } finally {
      setAnalyzing(false);
    }
  };

  const cancel = () => {
    activeRef.current?.cancel();
    activeRef.current = null;
    setRecording(false);
    setConnecting(false);
    setOpen(false);
  };

  const elapsedSec = Math.floor(elapsedMs / 1000);

  return (
    <>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); handleOpen(); }}
        className="flex items-center gap-1.5 text-xs text-indigo-600 font-medium py-1.5 px-3 rounded-lg hover:bg-indigo-50 active:bg-indigo-100 transition-colors shrink-0"
      >
        <Mic size={14} /> 보이스로 피드백
      </button>

      {open && (
        <div className="fixed inset-0 z-[70] bg-white flex flex-col items-center justify-center gap-5 px-6 text-center" role="dialog" aria-modal="true">
          <button type="button" onClick={cancel} aria-label="닫기" className="absolute top-4 right-4 w-10 h-10 flex items-center justify-center text-gray-400">
            <X size={22} />
          </button>

          {analyzing ? (
            <>
              <Loader2 size={36} className="animate-spin text-indigo-600" />
              <p className="text-xl font-bold text-gray-900">피드백을 정리하고 있어요</p>
            </>
          ) : (
            <>
              <p className="text-xl font-bold text-gray-900 break-keep">수업 소감을<br />자유롭게 말해주세요</p>
              <p className="text-[15px] text-gray-500 break-keep">운동 피드백, 컨디션, 식단·생활습관 얘기를<br />편하게 말씀하시면 정리해드려요</p>
              {error && <p className="text-[13px] text-red-500 break-keep">{error}</p>}
              <span className={cn("text-xl font-bold tabular-nums", recording ? "text-indigo-600" : "text-transparent")}>
                {Math.floor(elapsedSec / 60)}:{String(elapsedSec % 60).padStart(2, "0")}
              </span>
              <button
                type="button"
                onClick={recording ? stop : start}
                disabled={connecting}
                className={cn(
                  "w-20 h-20 rounded-full flex items-center justify-center text-white shadow-[0_4px_12px_rgba(49,130,246,0.24)] disabled:opacity-60",
                  recording ? "bg-indigo-700" : "bg-indigo-600"
                )}
              >
                {connecting ? <Loader2 size={26} className="animate-spin" /> : recording ? <span className="w-6 h-6 rounded-md bg-white" /> : <Mic size={28} />}
              </button>
              <p className="text-[15px] text-gray-700">
                {recording ? (connecting ? "연결 중이에요" : "말씀이 끝나면 눌러서 정리해요") : "버튼을 누르면 다시 녹음해요"}
              </p>
            </>
          )}
        </div>
      )}
    </>
  );
}
