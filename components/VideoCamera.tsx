"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// 2026-12-28: <input capture>로 여는 아이폰 기본 카메라는 웹 업로드용으로 영상을 심하게 압축한다(WebKit 버그 197216, 웹에서 조절 불가).
// 그래서 앱 안에서 카메라를 직접 열어 1080p·8Mbps로 녹화한다.
// 소리는 넣지 않는다: 수업 녹음이 마이크를 쓰고 있어서, 마이크를 하나 더 열면 아이폰이 녹음을 끊을 수 있다.
// 카메라 화면이 앱 안에 있으니 촬영 중에도 수업 녹음이 계속되고, 세면서 말한 중량·횟수가 녹음에 그대로 남는다.

const MIME_TYPES = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"];
const BITRATE = 8_000_000;
const MAX_SECONDS = 180; // 8Mbps × 180초 ≈ 180MB (업로드 한도 200MB)

function pickMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  return MIME_TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
}

function cameraError(err: unknown): string {
  const name = err instanceof DOMException ? err.name : "";
  if (name === "NotAllowedError") return "카메라 권한이 꺼져 있어요. 설정에서 카메라를 허용해 주세요.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "사용할 수 있는 카메라를 찾지 못했어요.";
  if (name === "NotReadableError") return "다른 앱이 카메라를 쓰고 있어요. 닫고 다시 시도해 주세요.";
  return "카메라를 열지 못했어요.";
}

type Props = {
  title?: string;
  onCapture: (file: File) => void;
  onClose: () => void;
  // 카메라가 안 될 때나 이미 찍은 영상을 고를 때 (휴대폰 기본 파일 선택 열기)
  onPickFile: () => void;
};

export default function VideoCamera({ title, onCapture, onClose, onPickFile }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [resolution, setResolution] = useState<string | null>(null);

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => {
    let cancelled = false;
    setReady(false);
    setError(null);
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("unsupported");
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
            frameRate: { ideal: 30 },
          },
        });
        if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        const s = stream.getVideoTracks()[0]?.getSettings();
        if (s?.width && s?.height) setResolution(`${Math.min(s.width, s.height)}p`);
        const v = videoRef.current;
        if (v) {
          v.srcObject = stream;
          await v.play().catch(() => {});
        }
        setReady(true);
      } catch (err) {
        if (!cancelled) setError(cameraError(err));
      }
    })();
    return () => { cancelled = true; stopStream(); };
  }, [facing, stopStream]);

  // 녹화 중 화면 꺼짐 방지
  useEffect(() => {
    if (!recording) return;
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request("screen").then((l) => { lock = l; }).catch(() => {});
    return () => { lock?.release().catch(() => {}); };
  }, [recording]);

  const stop = useCallback(() => {
    const r = recorderRef.current;
    if (r && r.state !== "inactive") r.stop();
  }, []);

  useEffect(() => {
    if (!recording) return;
    const started = Date.now();
    const id = setInterval(() => {
      const s = Math.floor((Date.now() - started) / 1000);
      setSeconds(s);
      if (s >= MAX_SECONDS) stop();
    }, 250);
    return () => clearInterval(id);
  }, [recording, stop]);

  const start = () => {
    const stream = streamRef.current;
    if (!stream) return;
    const mimeType = pickMime();
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), videoBitsPerSecond: BITRATE });
    } catch {
      setError("이 휴대폰에서는 앱 안 촬영이 안 돼요. 아래 ‘휴대폰 카메라·앨범’을 써 주세요.");
      return;
    }
    chunksRef.current = [];
    recorder.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
    recorder.onstop = () => {
      setRecording(false);
      const type = recorder.mimeType || mimeType || "video/mp4";
      const blob = new Blob(chunksRef.current, { type });
      chunksRef.current = [];
      if (!blob.size) { setError("녹화된 영상이 없어요. 다시 찍어 주세요."); return; }
      const ext = type.includes("webm") ? "webm" : "mp4";
      const file = new File([blob], `camera-${Date.now()}.${ext}`, { type, lastModified: Date.now() });
      stopStream();
      onCapture(file);
    };
    recorder.start(1000);
    recorderRef.current = recorder;
    setSeconds(0);
    setRecording(true);
    navigator.vibrate?.(20);
  };

  const close = () => {
    const r = recorderRef.current;
    if (r && r.state !== "inactive") { r.onstop = null; r.stop(); }
    stopStream();
    onClose();
  };

  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");

  return (
    <div className="fixed inset-0 z-[70] bg-black text-white flex flex-col" role="dialog" aria-modal="true" aria-label="영상 촬영">
      <div className="flex items-center justify-between px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3">
        <button type="button" onClick={close} className="press rounded-full bg-white/15 px-4 py-2 text-[15px] font-semibold">닫기</button>
        <div className="text-center min-w-0 px-2">
          {recording ? (
            <span className="inline-flex items-center gap-2 rounded-full bg-red-600 px-3 py-1 text-[15px] font-bold tabular-nums">
              <span className="w-2 h-2 rounded-full bg-white animate-pulse" />{mm}:{ss}
            </span>
          ) : (
            <span className="block truncate text-[15px] font-semibold">{title || "운동명은 영상으로 알아내요"}</span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setFacing((f) => (f === "environment" ? "user" : "environment"))}
          disabled={recording || !ready}
          className="press rounded-full bg-white/15 px-4 py-2 text-[15px] font-semibold disabled:opacity-40"
        >전환</button>
      </div>

      <div className="relative flex-1 min-h-0">
        <video ref={videoRef} playsInline muted autoPlay className="absolute inset-0 w-full h-full object-contain" />
        {!ready && !error && <p className="absolute inset-0 flex items-center justify-center text-[15px] text-white/70">카메라를 여는 중...</p>}
        {error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-8 text-center">
            <p className="text-[16px] leading-relaxed">{error}</p>
            <button type="button" onClick={onPickFile} className="press rounded-[14px] bg-white px-5 py-3 text-[16px] font-bold text-gray-900">휴대폰 카메라·앨범 열기</button>
          </div>
        )}
        {ready && resolution && !recording && (
          <span className="absolute left-3 top-3 rounded-full bg-black/50 px-2.5 py-1 text-[12px] font-semibold">{resolution}</span>
        )}
      </div>

      <div className="flex items-center justify-between px-6 pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        <button type="button" onClick={onPickFile} disabled={recording} className="press w-20 text-[13px] font-semibold text-white/80 disabled:opacity-30">앨범에서<br />고르기</button>
        <button
          type="button"
          onClick={recording ? stop : start}
          disabled={!ready}
          aria-label={recording ? "촬영 끝내기" : "촬영 시작"}
          className="press w-[76px] h-[76px] rounded-full border-4 border-white flex items-center justify-center disabled:opacity-40"
        >
          <span className={recording ? "w-7 h-7 rounded-md bg-red-600" : "w-[60px] h-[60px] rounded-full bg-red-600"} />
        </button>
        <span className="w-20" aria-hidden="true" />
      </div>
    </div>
  );
}
