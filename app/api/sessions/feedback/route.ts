import { NextRequest } from "next/server";

// 수업이 끝난 뒤 트레이너가 자유롭게 구술한 소감(STT 전사본)을 OpenAI로 정리해 피드백으로 변환한다.
// /api/sessions/analyze(수업 중 운동 콜아웃 전사본)와는 입력 성격이 달라 프롬프트를 분리했다:
// 여기는 운동 목록을 뽑지 않고, 두서없이 말한 내용을 피드백 문단으로 자연스럽게 정리하는 데 집중한다.
// 결과는 회원에게 공유되는 memo(workoutFeedback·lifestyleFeedback)와 트레이너만 보는 trainerNote(conditionNotes)로 나뉜다.

export const maxDuration = 60;

// gpt-4o-mini는 2027-01-14 종료 예정이라 마지막 대비책으로만 둔다 (analyze/route.ts와 동일한 방침).
const PRIMARY_MODEL = process.env.OPENAI_SESSION_MODEL || "gpt-6.2-sol";
const ATTEMPTS = [{ model: PRIMARY_MODEL }, { model: "gpt-4o-mini" }];
const MAX_TRANSCRIPT_CHARS = 20_000;

const SYSTEM_PROMPT = `너는 PT(퍼스널 트레이닝) 트레이너가 수업이 끝난 직후 회원에 대한 소감을 자유롭게 말로 구술한 내용(음성 인식 전사본)을 읽고, 피드백 기록으로 정리하는 도우미야.

전사본은 수업 중 운동 콜아웃이 아니라, 수업이 끝난 뒤 트레이너가 떠오르는 대로 편하게 말한 내용이야. 두서없이 말했거나 순서가 뒤섞였을 수 있으니 자연스럽게 정리해. 음성 인식 오류로 보이는 부분은 문맥으로 보정해.

작성 규칙:
1. workoutFeedback: 오늘 운동 수행에 대한 피드백 (자세, 잘한 점, 보완할 점, 다음 수업 계획). 2~5줄, 트레이너가 회원에게 보내는 말투(~했어요/~해볼게요). 회원에게 공유되는 내용이야. 언급이 없으면 null.
2. lifestyleFeedback: 식단·수면·생활습관 관련 얘기가 있었으면 요약. 회원에게 공유되는 내용이야. 없으면 null.
3. conditionNotes: 그날 회원의 컨디션·몸 상태·기분, 수업 중 있었던 일이나 이슈, 통증·불편함 호소, 다음 수업에 챙길 것 등 트레이너만 참고할 내용. 회원에게 공유되지 않아. 언급이 없으면 null.
4. 전사본에 실제로 나온 내용만 반영해. 언급이 없는데 "오늘도 열심히 하셨어요" 같은 뻔한 말로 채우지 말고, 해당 내용이 없으면 null로 둬.`;

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    workoutFeedback: { type: ["string", "null"] },
    lifestyleFeedback: { type: ["string", "null"] },
    conditionNotes: { type: ["string", "null"] },
  },
  required: ["workoutFeedback", "lifestyleFeedback", "conditionNotes"],
  additionalProperties: false,
} as const;

export async function POST(req: NextRequest) {
  const { transcript } = (await req.json()) as { transcript?: unknown };

  if (typeof transcript !== "string" || !transcript.trim()) {
    return Response.json({ error: "정리할 내용이 없습니다" }, { status: 400 });
  }
  if (transcript.length > MAX_TRANSCRIPT_CHARS) {
    return Response.json({ error: "녹음 내용이 너무 깁니다" }, { status: 413 });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return Response.json({ error: "OPENAI_API_KEY가 설정되지 않았습니다" }, { status: 500 });
  }

  const userContent = `아래는 수업 후 트레이너가 말한 소감 전사본이야. 피드백으로 정리해줘.\n<transcript>\n${transcript.trim()}\n</transcript>`;

  let lastError = "";
  for (const attempt of ATTEMPTS) {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: attempt.model,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: userContent },
        ],
        response_format: {
          type: "json_schema",
          json_schema: { name: "session_feedback", strict: true, schema: RESPONSE_SCHEMA },
        },
      }),
    });

    if (res.ok) {
      const data = await res.json();
      const content = data.choices?.[0]?.message?.content;
      if (content) return Response.json(JSON.parse(content));
      lastError = `${attempt.model}: 빈 응답`;
      continue;
    }

    const body = await res.text().catch(() => "");
    lastError = `${attempt.model}: ${res.status} ${body.slice(0, 300)}`;
    console.error("수업 후 피드백 정리 실패, 다음 후보로:", lastError);
    if (res.status === 401 || res.status === 403 || res.status === 429) break;
  }

  console.error("수업 후 피드백 정리 실패:", lastError);
  return Response.json({ error: "피드백 정리에 실패했습니다" }, { status: 502 });
}
