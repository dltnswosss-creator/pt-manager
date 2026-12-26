import type { VideoAnalysisResult } from "@/lib/videoAnalysis";

// 수업 녹음 화면(/sessions/record) ↔ 수업 기록 작성 화면(/sessions/new) 사이에서 쓰는 localStorage 키와 도우미.
// 녹음한 문장은 서버에 보내지 않고 이 기기 브라우저에만 회원별로 보관한다.

export type RecordingEntry = {
  id: string;
  text: string;
  at: string;       // 문장이 시작된 시각 (ISO)
  speaker?: string; // 화자 번호 (Soniox 자동 구분, 녹음을 켤 때마다 새로 매겨짐)
};

// AI 분석·저장용 전사본: "10:23 [화자 1] 스쿼트 20킬로 12개" 형식으로 시각과 화자를 함께 남긴다
export function formatTranscript(entries: RecordingEntry[]): string {
  return entries
    .filter((e) => e.text.trim())
    .map((e) => {
      const d = new Date(e.at);
      const time = Number.isNaN(d.getTime())
        ? ""
        : `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")} `;
      const speaker = e.speaker ? `[화자 ${e.speaker}] ` : "";
      return `${time}${speaker}${e.text.trim()}`;
    })
    .join("\n");
}

// 회원별 녹음 문장. 회원을 고르지 않고 녹음한 문장은 "none"에 두었다가 회원을 고르면 그 회원 쪽으로 옮긴다.
// 해당 회원의 수업 기록을 저장하면 지운다.
export const recordingKey = (clientId: number | "" | null | undefined) =>
  `pt-manager:session-recording:${clientId ? clientId : "none"}`;

// 회원별로 나누기 전(한 개 키)에 쓰던 저장 위치. 처음 열 때 회원별 키로 옮긴다.
export const LEGACY_RECORDING_KEY = "pt-manager:session-recording";

// "AI 기록 작성" 결과를 수업 기록 작성 화면으로 넘기는 1회용 값. 작성 화면이 읽은 뒤 바로 지운다.
export const AI_HANDOFF_KEY = "pt-manager:session-ai-handoff";

// 녹음 중 그 자리에서 찍은 영상. 찍기 전에 트레이너가 운동명을 직접 고르고, 그 이름으로 저장해 둔다.
// 수업 기록 작성 화면으로 넘어갈 때 같은 이름의 운동 카드에 자동으로 붙는다.
// exerciseName이 빈 문자열이면 "영상으로 알아내기"로 찍은 것: 영상 분석이 끝나면 분석 결과의 이름이 들어간다.
// analysisStatus: 영상 분석(운동명·중량·횟수 제안) 진행 상태. 예전에 저장된 영상에는 없을 수 있다.
export type PendingVideo = {
  id: string;
  exerciseName: string;
  url: string;
  at: string;
  analysis?: VideoAnalysisResult | null;
  analysisStatus?: "pending" | "done" | "failed";
};

export const videoKey = (clientId: number | "" | null | undefined) =>
  `pt-manager:session-videos:${clientId ? clientId : "none"}`;

export function loadVideos(clientId: number | "" | null | undefined): PendingVideo[] {
  try {
    const raw = localStorage.getItem(videoKey(clientId));
    const parsed = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveVideos(clientId: number | "" | null | undefined, videos: PendingVideo[]) {
  try {
    if (videos.length === 0) localStorage.removeItem(videoKey(clientId));
    else localStorage.setItem(videoKey(clientId), JSON.stringify(videos));
  } catch {}
}

export function loadRecording(clientId: number | "" | null | undefined): RecordingEntry[] {
  try {
    const raw = localStorage.getItem(recordingKey(clientId));
    const parsed = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRecording(clientId: number | "" | null | undefined, entries: RecordingEntry[]) {
  try {
    if (entries.length === 0) localStorage.removeItem(recordingKey(clientId));
    else localStorage.setItem(recordingKey(clientId), JSON.stringify(entries));
  } catch {}
}

// 예전 단일 키에 남아 있던 녹음을 회원별 키로 옮긴다 (그 회원 쪽에 이미 있으면 뒤에 이어붙임)
export function migrateLegacyRecording() {
  try {
    const raw = localStorage.getItem(LEGACY_RECORDING_KEY);
    if (!raw) return;
    localStorage.removeItem(LEGACY_RECORDING_KEY);
    const legacy = JSON.parse(raw);
    if (!Array.isArray(legacy?.entries) || legacy.entries.length === 0) return;
    const clientId = typeof legacy.clientId === "number" ? legacy.clientId : "";
    saveRecording(clientId, [...loadRecording(clientId), ...legacy.entries]);
  } catch {}
}
