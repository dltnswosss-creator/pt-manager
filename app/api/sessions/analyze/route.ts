import { NextRequest } from "next/server";
import type { SessionAnalysis } from "@/lib/types";
import { aggregateExercises } from "@/lib/sessionAnalysis";
import { SESSION_SYSTEM_PROMPT, SESSION_RESPONSE_SCHEMA, type RawSessionAnalysis } from "@/lib/sessionAnalysisPrompt";
import { loadAnalysisContext } from "@/lib/analysisContext";

// 수업 녹음 전사본(STT)을 OpenAI로 분석해 수업 기록 양식(운동 목록 + 수업 메모 + 피드백)으로 변환한다.
// 결과는 바로 저장하지 않고 수업 기록 화면에 채워 넣으며, 트레이너가 확인·수정한 뒤 저장한다.

// 60분 수업 전사본 분석은 수십 초 걸릴 수 있어 기본 실행 시간보다 넉넉히 잡는다
export const maxDuration = 120;

const MAX_TRANSCRIPT_CHARS = 60_000;

// 비용 때문에 기본은 경량 모델(luna, 수업당 약 6원). 2026-12-26 지난 수업 5개로 비교했을 때 균형형(sol, 약 77원)과
// 정확도 차이가 크지 않았다. 결과가 이상하면 트레이너가 "정밀 분석"을 눌러 sol로 다시 돌린다(precise=true).
// 실패하면(모델 이름·파라미터 미지원 등) 다음 후보로 넘어간다. gpt-4o-mini는 2027-01-14 종료 예정이라 마지막 대비책.
type Attempt = { model: string; reasoning?: string; price: [number, number] }; // price: 100만 토큰당 달러 (입력, 출력) — 로그용
const FAST_MODEL = process.env.OPENAI_SESSION_FAST_MODEL || "gpt-6-luna";
const PRECISE_MODEL = process.env.OPENAI_SESSION_MODEL || "gpt-6.2-sol";
const FAST_ATTEMPTS: Attempt[] = [
  { model: FAST_MODEL, price: [0.1, 0.5] },
  { model: PRECISE_MODEL, reasoning: "low", price: [2, 10] },
  { model: "gpt-4o-mini", price: [0.15, 0.6] },
];
const PRECISE_ATTEMPTS: Attempt[] = [
  { model: PRECISE_MODEL, reasoning: "medium", price: [2, 10] },
  { model: PRECISE_MODEL, price: [2, 10] },
  { model: FAST_MODEL, price: [0.1, 0.5] },
];

async function callOpenAI(apiKey: string, userContent: string, attempts: Attempt[]): Promise<RawSessionAnalysis> {
  let lastError = "";
  for (const attempt of attempts) {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: attempt.model,
        ...(attempt.reasoning ? { reasoning_effort: attempt.reasoning } : {}),
        messages: [
          { role: "system", content: SESSION_SYSTEM_PROMPT },
          { role: "user", content: userContent },
        ],
        response_format: {
          type: "json_schema",
          json_schema: { name: "session_record", strict: true, schema: SESSION_RESPONSE_SCHEMA },
        },
      }),
    });

    if (res.ok) {
      const data = await res.json();
      const content = data.choices?.[0]?.message?.content;
      const u = data.usage ?? {};
      const cost = ((u.prompt_tokens ?? 0) * attempt.price[0] + (u.completion_tokens ?? 0) * attempt.price[1]) / 1e6;
      console.info(`수업 녹음 분석 ${attempt.model}: 입력 ${u.prompt_tokens}/출력 ${u.completion_tokens} 토큰, 약 ${cost.toFixed(4)}`);
      if (content) return JSON.parse(content) as RawSessionAnalysis;
      lastError = `${attempt.model}: 빈 응답`;
      continue;
    }

    const body = await res.text().catch(() => "");
    lastError = `${attempt.model}${attempt.reasoning ? ` (reasoning ${attempt.reasoning})` : ""}: ${res.status} ${body.slice(0, 300)}`;
    console.error("수업 녹음 분석 실패, 다음 후보로:", lastError);
    // 인증·요금 문제는 모델을 바꿔도 같으니 바로 중단
    if (res.status === 401 || res.status === 403 || res.status === 429) break;
  }
  throw new Error(lastError);
}

const cleanList = (list: string[]) => list.map((k) => k.trim()).filter(Boolean);

export async function POST(req: NextRequest) {
  const { transcript, knownExercises, clientId, precise } = (await req.json()) as {
    transcript?: unknown;
    knownExercises?: unknown;
    clientId?: unknown;
    precise?: unknown;
  };

  if (typeof transcript !== "string" || !transcript.trim()) {
    return Response.json({ error: "분석할 녹음 내용이 없습니다" }, { status: 400 });
  }
  if (transcript.length > MAX_TRANSCRIPT_CHARS) {
    return Response.json({ error: "녹음 내용이 너무 깁니다" }, { status: 413 });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return Response.json({ error: "OPENAI_API_KEY가 설정되지 않았습니다" }, { status: 500 });
  }

  const names = Array.isArray(knownExercises)
    ? knownExercises.filter((n): n is string => typeof n === "string").slice(0, 200)
    : [];
  const ctx = await loadAnalysisContext(typeof clientId === "number" ? clientId : null, names);
  const aliasHints = [...ctx.aliases.entries()].slice(0, 100).map(([from, to]) => `${from}→${to}`);

  const userContent = [
    ctx.knownNames.length ? `알려진 운동 이름: ${ctx.knownNames.slice(0, 250).join(", ")}` : "",
    aliasHints.length ? `자주 틀리는 이름(들린 이름→실제 운동): ${aliasHints.join(", ")}` : "",
    "아래는 수업 녹음 전사본이야. 규칙대로 수업 기록을 작성해줘.",
    "<transcript>",
    transcript.trim(),
    "</transcript>",
  ].filter(Boolean).join("\n");

  let raw: RawSessionAnalysis;
  try {
    raw = await callOpenAI(apiKey, userContent, precise === true ? PRECISE_ATTEMPTS : FAST_ATTEMPTS);
  } catch (e) {
    console.error("수업 녹음 분석 실패:", e);
    return Response.json({ error: "녹음 분석에 실패했습니다" }, { status: 502 });
  }

  const result: SessionAnalysis = {
    exercises: aggregateExercises(raw.exercises, raw.setLog, ctx),
    sessionFeedback: raw.sessionFeedback?.trim() || null,
    conversation: cleanList(raw.conversation),
    rememberNotes: cleanList(raw.rememberNotes),
    suggestions: cleanList(raw.suggestions).slice(0, 2),
  };
  return Response.json(result);
}
