import { NextRequest } from "next/server";
import { cleanReps } from "@/lib/setReps";
import { loadAnalysisContext } from "@/lib/analysisContext";
import { checkExerciseSets, nameKey, resolveExerciseName } from "@/lib/exerciseValidation";
import type { VideoAnalysisResult } from "@/lib/videoAnalysis";

// 운동 영상 한 개(한 세트)를 분석해 운동명·중량·횟수를 제안한다. 세트 수는 트레이너가 직접 기록한다.
// 입력: 브라우저에서 뽑은 장면 사진(연속 저해상도 + 선명한 3장)과 영상 소리 전사본.
// 결과는 바로 저장하지 않고 수업 기록 화면에 "제안"으로 채워 트레이너가 확인한다.

export const maxDuration = 90;

// 비용 때문에 경량 모델(luna). 결과는 항상 "확인해 주세요" 검증을 거치고 트레이너가 확인한다.
const ATTEMPTS: { model: string; price: [number, number] }[] = [
  { model: process.env.OPENAI_VISION_MODEL || "gpt-6-luna", price: [0.1, 0.5] },
  { model: "gpt-4o-mini", price: [0.15, 0.6] },
];
const MAX_FRAMES = 48;
const MAX_KEY_FRAMES = 4;

const SYSTEM_PROMPT = `너는 PT(퍼스널 트레이닝) 수업에서 찍은 운동 영상 한 개(보통 한 세트)를 보고 기록을 남기는 도우미야.
입력: 영상에서 시간 순서대로 뽑은 장면 사진들(각 사진 앞에 촬영 시각 표시), 원판·덤벨 숫자를 읽기 위한 선명한 사진 몇 장, 영상 소리를 글자로 바꾼 전사본.

## exercise — 운동 이름
- "트레이너가 고른 운동명"이 있으면, 영상이 명백히 다른 운동이 아닌 한 그 이름을 그대로 써.
- 없으면 동작과 기구를 보고 판단해서 "알려진 운동 이름" 목록의 표기로. 목록에 없을 때만 가장 흔한 한국어 표기로.

## weight — 중량 (kg 숫자, 확인 안 되면 null)
- 1순위: 전사본에서 "N킬로/키로/kg"처럼 단위가 붙어 말한 숫자.
- 2순위: 선명한 사진에서 원판·덤벨·머신 핀에 적힌 숫자. 바벨이면 원판 합 + 봉 무게(올림픽 바 20kg, 확실하지 않으면 봉 포함 여부를 evidence에 적어). 숫자가 안 읽히면 추측하지 말고 null.
- 맨몸 운동이면 null.

## reps — 횟수 (숫자 문자열, 확인 안 되면 null)
- 1순위: 전사본의 카운트("하나, 둘 … 열둘")에서 마지막 숫자, 또는 "N개" 안내.
- 2순위: 연속 사진에서 같은 자세(예: 가장 낮은 지점)가 반복된 횟수. 사진 간격이 넓어 정확히 셀 수 없으면 null.
- 시간 운동(플랭크 등)이면 "30초"처럼.
- 중량과 횟수를 헷갈리지 마: 단위가 붙은 숫자만 중량, "개/회/번"이나 카운트만 횟수.

## weightSource / repsSource
- 각각 "voice"(전사본), "visual"(사진), "none"(확인 못 함) 중 하나.

## cues — 코칭 포인트
- 전사본에서 트레이너가 준 자세 지시를 짧게("무릎 바깥으로", "갈비뼈 닫기"). 핵심만 최대 2개, 하나당 15자 안팎, 구절 안에 쉼표 없이. 실제로 말한 것만, 없으면 빈 배열.

## evidence — 판단 근거 (트레이너 확인용, 짧게)
- 예: "소리: '이십 킬로 … 열둘'", "사진: 덤벨에 10 표기", "사진: 최저 지점 12번 반복".

## uncertain
- 운동 이름이 확실하지 않으면 true. 이때 exercise에는 가장 가능성 높은 이름을 쓰고, 전혀 모르겠으면 빈 문자열.

## 주의
- 음성 인식은 말소리가 없을 때 없는 말을 지어내기도 해. 전사본의 카운트가 영상 동작(반복 횟수, 영상 길이)과 맞지 않으면 믿지 말고 reps=null.`;

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    exercise: { type: "string" },
    uncertain: { type: "boolean" },
    weight: { type: ["number", "null"] },
    unit: { type: "string", enum: ["kg", "lbs"] },
    weightSource: { type: "string", enum: ["voice", "visual", "none"] },
    reps: { type: ["string", "null"] },
    repsSource: { type: "string", enum: ["voice", "visual", "none"] },
    cues: { type: "array", items: { type: "string" } },
    evidence: { type: "array", items: { type: "string" } },
  },
  required: ["exercise", "uncertain", "weight", "unit", "weightSource", "reps", "repsSource", "cues", "evidence"],
  additionalProperties: false,
} as const;

type Raw = {
  exercise: string;
  uncertain: boolean;
  weight: number | null;
  unit: "kg" | "lbs";
  weightSource: "voice" | "visual" | "none";
  reps: string | null;
  repsSource: "voice" | "visual" | "none";
  cues: string[];
  evidence: string[];
};

type Frame = { t: number; dataUrl: string };

const isFrame = (f: unknown): f is Frame =>
  !!f && typeof (f as Frame).t === "number" && typeof (f as Frame).dataUrl === "string" && (f as Frame).dataUrl.startsWith("data:image/jpeg;base64,");

export async function POST(req: NextRequest) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return Response.json({ error: "OPENAI_API_KEY가 설정되지 않았습니다" }, { status: 500 });

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const frames = Array.isArray(body.frames) ? body.frames.filter(isFrame).slice(0, MAX_FRAMES) : [];
  const keyFrames = Array.isArray(body.keyFrames) ? body.keyFrames.filter(isFrame).slice(0, MAX_KEY_FRAMES) : [];
  if (frames.length === 0) return Response.json({ error: "영상 장면이 없습니다" }, { status: 400 });

  const transcript = typeof body.transcript === "string" ? body.transcript.slice(0, 4000) : "";
  const hint = typeof body.exerciseHint === "string" && body.exerciseHint.trim() ? body.exerciseHint.trim() : null;
  const names = Array.isArray(body.knownExercises)
    ? body.knownExercises.filter((n): n is string => typeof n === "string").slice(0, 200)
    : [];
  const clientId = typeof body.clientId === "number" ? body.clientId : null;
  const duration = typeof body.duration === "number" ? body.duration : null;
  const ctx = await loadAnalysisContext(clientId, names);

  const intro = [
    hint ? `트레이너가 고른 운동명: ${hint}` : "트레이너가 고른 운동명: 없음 (영상으로 판단)",
    ctx.knownNames.length ? `알려진 운동 이름: ${ctx.knownNames.slice(0, 250).join(", ")}` : "",
    duration ? `영상 길이: ${duration.toFixed(1)}초` : "",
    body.hasAudio
      ? `영상 소리 전사본:\n<transcript>\n${transcript.trim() || "(말소리 없음)"}\n</transcript>`
      : "영상 소리: 추출 실패 또는 소리 없음 (사진만으로 판단)",
    "연속 장면:",
  ].filter(Boolean).join("\n");

  type Part = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string; detail: "low" | "high" } };
  const content: Part[] = [{ type: "text", text: intro }];
  for (const f of frames) {
    content.push({ type: "text", text: `${f.t.toFixed(1)}초` });
    content.push({ type: "image_url", image_url: { url: f.dataUrl, detail: "low" } });
  }
  if (keyFrames.length) {
    content.push({ type: "text", text: "원판·덤벨 숫자 확인용 선명한 장면:" });
    for (const f of keyFrames) content.push({ type: "image_url", image_url: { url: f.dataUrl, detail: "high" } });
  }

  let raw: Raw | null = null;
  let lastError = "";
  for (const attempt of ATTEMPTS) {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: attempt.model,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content },
        ],
        response_format: { type: "json_schema", json_schema: { name: "video_record", strict: true, schema: RESPONSE_SCHEMA } },
      }),
    });
    if (res.ok) {
      const data = await res.json();
      const text = data.choices?.[0]?.message?.content;
      const u = data.usage ?? {};
      console.info(`영상 분석 ${attempt.model}: 입력 ${u.prompt_tokens}/출력 ${u.completion_tokens} 토큰, 약 ${(((u.prompt_tokens ?? 0) * attempt.price[0] + (u.completion_tokens ?? 0) * attempt.price[1]) / 1e6).toFixed(4)}`);
      if (text) { raw = JSON.parse(text) as Raw; break; }
      lastError = `${attempt.model}: 빈 응답`;
      continue;
    }
    lastError = `${attempt.model}: ${res.status} ${(await res.text().catch(() => "")).slice(0, 300)}`;
    console.error("영상 분석 실패, 다음 후보로:", lastError);
    if (res.status === 401 || res.status === 403 || res.status === 429) break;
  }
  if (!raw) {
    console.error("영상 분석 실패:", lastError);
    return Response.json({ error: "영상 분석에 실패했습니다" }, { status: 502 });
  }

  // 녹음 분석과 같은 검증을 거친다 (이름 사전, 숫자 뒤바뀜, 지난 기록 비교)
  const resolved = hint ? { name: hint, known: true, suggestion: null } : resolveExerciseName(raw.exercise, ctx.knownNames, ctx.aliases);
  const reps = cleanReps(raw.reps) || null; // "10회" → "10"
  const evidenceText = raw.evidence.join(" ");
  const check = checkExerciseSets(
    [{ exercise: resolved.name, sets: 1, reps, weight: raw.weight, unit: raw.unit, evidence: evidenceText }],
    ctx.lastRecords.get(nameKey(resolved.name)) ?? null,
    false // 맨몸·시간 운동도 있어 "횟수 없음" 경고는 아래에서 따로
  );
  const warnings = [...check.warnings];
  if (!hint && (raw.uncertain || !resolved.known)) {
    warnings.unshift(resolved.suggestion
      ? `운동 이름이 확실하지 않아요. 혹시 "${resolved.suggestion}"인가요?`
      : "영상으로 운동 이름을 확실히 알 수 없었어요. 이름을 확인해 주세요");
  }
  if (raw.weight != null && raw.weightSource === "visual") warnings.push("중량은 화면에서 읽은 값이에요. 맞는지 확인해 주세요");
  if (raw.reps && raw.repsSource === "visual") warnings.push("횟수는 영상 동작으로 센 값이에요. 맞는지 확인해 주세요");

  // 이름을 알 수 없으면 "확인 불가" 같은 말이 이름 칸에 들어가지 않게 비워 둔다 (화면에서 이름을 입력하게 함)
  const unknownName = !hint && raw.uncertain && !resolved.known;
  const result: VideoAnalysisResult = {
    exercise: unknownName ? "" : resolved.name,
    weight: raw.weight,
    unit: raw.unit,
    reps,
    cues: [...new Set(raw.cues.map((c) => c.trim()).filter(Boolean))],
    evidence: raw.evidence.map((e) => e.trim()).filter(Boolean).slice(0, 4),
    warnings,
    swapSuggested: check.swapSuggested,
    nameSuggestion: hint || resolved.known ? null : resolved.suggestion,
  };
  return Response.json(result);
}
