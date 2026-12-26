// 운동 영상 분석 (브라우저 쪽). 비용 때문에 항상 돌리지 않고 필요할 때만 쓴다:
// - 수업 녹음 중 찍은 영상: 중량·횟수는 이미 녹음 전사본에 들어 있어서 따로 분석하지 않는다(촬영 구간만 표시, 0원).
//   운동명을 안 고르고 찍었을 때만 장면 사진 + 그 구간의 녹음 문장으로 운동명을 알아낸다.
// - 녹음 없이 기록 화면에서 올린 영상: 트레이너가 버튼을 누를 때만 장면 + 영상 소리로 분석한다.
// 업로드용 압축본은 소리가 빠지므로(lib/video.ts는 캔버스만 다시 녹화) 반드시 "원본 파일"에서 뽑는다.
// Vercel 요청 크기 제한(4.5MB) 때문에 소리와 사진을 나눠 보낸다.

export type VideoAnalysisResult = {
  exercise: string;
  weight: number | null;
  unit: "kg" | "lbs";
  reps: string | null;
  cues: string[];
  evidence: string[];
  warnings: string[];
  swapSuggested: boolean;
  nameSuggestion: string | null;
};

const SEQ_FRAMES = 20;       // 반복 횟수를 세기 위한 연속 장면 (저해상도). 비용 때문에 20장
const SEQ_SIZE = 320;
const KEY_FRAMES = [0.3, 0.7]; // 원판·덤벨 숫자를 읽기 위한 선명한 장면
const KEY_SIZE = 768;
const MAX_AUDIO_SECONDS = 120; // 16kHz 16bit 모노 120초 ≈ 3.8MB (요청 크기 제한 안쪽)
const MAX_AUDIO_FILE_BYTES = 150 * 1024 * 1024; // 너무 큰 파일은 휴대폰 메모리 때문에 소리 추출을 건너뜀

type Frame = { t: number; dataUrl: string };

function loadVideo(file: File): Promise<{ video: HTMLVideoElement; cleanup: () => void }> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.style.cssText = "position:fixed;left:-9999px;top:0;width:1px;height:1px;";
    const url = URL.createObjectURL(file);
    const cleanup = () => { URL.revokeObjectURL(url); video.remove(); };
    video.onloadeddata = () => resolve({ video, cleanup });
    video.onerror = () => { cleanup(); reject(new Error("영상을 열 수 없어요")); };
    video.src = url;
    document.body.appendChild(video);
  });
}

function seek(video: HTMLVideoElement, t: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => { clearTimeout(timer); video.removeEventListener("seeked", done); resolve(); };
    const timer = setTimeout(done, 3000); // 일부 기기에서 seeked가 안 오는 경우 대비
    video.addEventListener("seeked", done);
    video.currentTime = t;
  });
}

function grab(video: HTMLVideoElement, maxSize: number, quality: number): string {
  const scale = Math.min(1, maxSize / Math.max(video.videoWidth, video.videoHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(2, Math.round(video.videoWidth * scale));
  canvas.height = Math.max(2, Math.round(video.videoHeight * scale));
  canvas.getContext("2d")!.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}

// 일부 영상(특히 webm)은 머리 부분에 길이가 없어 duration이 Infinity로 나온다.
// 아주 먼 시각으로 이동시키면 브라우저가 끝까지 훑어 실제 길이를 알아낸다.
async function resolveDuration(video: HTMLVideoElement): Promise<number> {
  if (Number.isFinite(video.duration) && video.duration > 0) return video.duration;
  await new Promise<void>((resolve) => {
    const done = () => { clearTimeout(timer); video.removeEventListener("durationchange", check); resolve(); };
    const check = () => { if (Number.isFinite(video.duration)) done(); };
    const timer = setTimeout(done, 5000);
    video.addEventListener("durationchange", check);
    video.currentTime = 1e101;
  });
  return Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
}

// 영상을 찍은 시간대 (녹음 전사본에서 이 구간을 "영상 촬영"으로 표시하는 데 쓴다).
// 카메라로 막 찍은 파일은 lastModified가 촬영이 끝난 시각이다. 이상한 값이면 지금 시각으로 본다.
export async function readVideoTiming(file: File): Promise<{ startAt: string; endAt: string }> {
  const now = Date.now();
  const end = file.lastModified && Math.abs(now - file.lastModified) < 6 * 3600_000 ? file.lastModified : now;
  let duration = 0;
  try {
    const { video, cleanup } = await loadVideo(file);
    try { duration = await resolveDuration(video); } finally { cleanup(); }
  } catch {}
  return { startAt: new Date(end - duration * 1000).toISOString(), endAt: new Date(end).toISOString() };
}

async function extractFrames(file: File): Promise<{ frames: Frame[]; keyFrames: Frame[]; duration: number }> {
  const { video, cleanup } = await loadVideo(file);
  try {
    const duration = await resolveDuration(video);
    if (!duration) throw new Error("영상 길이를 알 수 없어요");
    const frames: Frame[] = [];
    const n = Math.min(SEQ_FRAMES, Math.max(4, Math.ceil(duration * 2))); // 최대 초당 2장
    for (let i = 0; i < n; i++) {
      const t = (duration * (i + 0.5)) / n;
      await seek(video, t);
      frames.push({ t, dataUrl: grab(video, SEQ_SIZE, 0.6) });
    }
    const keyFrames: Frame[] = [];
    for (const r of KEY_FRAMES) {
      const t = duration * r;
      await seek(video, t);
      keyFrames.push({ t, dataUrl: grab(video, KEY_SIZE, 0.8) });
    }
    return { frames, keyFrames, duration };
  } finally {
    cleanup();
  }
}

// 영상의 소리를 16kHz 모노 WAV로. 소리가 없거나 디코딩이 안 되면 null
async function extractAudio(file: File): Promise<Blob | null> {
  if (file.size > MAX_AUDIO_FILE_BYTES) return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  try {
    const decoded = await ctx.decodeAudioData(await file.arrayBuffer());
    const seconds = Math.min(decoded.duration, MAX_AUDIO_SECONDS);
    const rate = 16000;
    const offline = new OfflineAudioContext(1, Math.ceil(seconds * rate), rate);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start(0, 0, seconds);
    const rendered = await offline.startRendering();
    return encodeWav(rendered.getChannelData(0), rate);
  } catch {
    return null;
  } finally {
    ctx.close().catch(() => {});
  }
}

function encodeWav(samples: Float32Array, rate: number): Blob {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, "RIFF"); v.setUint32(4, 36 + samples.length * 2, true); str(8, "WAVE");
  str(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, "data"); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buf], { type: "audio/wav" });
}

// transcript를 주면(수업 녹음에서 그 구간 문장) 영상 소리를 따로 인식하지 않는다
export async function analyzeExerciseVideo(
  file: File,
  opts: { exerciseHint?: string | null; knownExercises?: string[]; clientId?: number | null; transcript?: string }
): Promise<VideoAnalysisResult> {
  const useRecording = opts.transcript !== undefined;
  const [{ frames, keyFrames, duration }, audio] = await Promise.all([
    extractFrames(file),
    useRecording ? Promise.resolve(null) : extractAudio(file),
  ]);

  let transcript = opts.transcript ?? "";
  if (audio) {
    const form = new FormData();
    form.append("audio", audio, "audio.wav");
    if (opts.knownExercises?.length) form.append("terms", opts.knownExercises.slice(0, 60).join(", "));
    const res = await fetch("/api/videos/transcribe", { method: "POST", body: form });
    // 소리 인식이 실패해도 화면만으로 분석은 계속한다
    if (res.ok) transcript = ((await res.json()).text as string | undefined) ?? "";
  }

  const res = await fetch("/api/videos/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      frames, keyFrames, duration, transcript,
      hasAudio: useRecording ? !!transcript.trim() : !!audio,
      exerciseHint: opts.exerciseHint || null,
      knownExercises: opts.knownExercises ?? [],
      clientId: opts.clientId ?? null,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "영상 분석에 실패했어요");
  return data as VideoAnalysisResult;
}
