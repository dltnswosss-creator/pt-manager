import { NextRequest } from "next/server";
import { BODY_PART_ORDER, BODY_PART_LABELS, type SessionAnalysis } from "@/lib/types";
import { aggregateExercises, type ExerciseMeta, type SetLogEntry } from "@/lib/sessionAnalysis";

// 수업 녹음 전사본(STT)을 OpenAI로 분석해 수업 기록 양식(운동 목록 + 수업 메모 + 피드백)으로 변환한다.
// 결과는 바로 저장하지 않고 수업 기록 화면에 채워 넣으며, 트레이너가 확인·수정한 뒤 저장한다.

// 60분 수업 전사본 분석은 수십 초 걸릴 수 있어 기본 실행 시간보다 넉넉히 잡는다
export const maxDuration = 120;

const MAX_TRANSCRIPT_CHARS = 60_000;

// 세트 수 세기처럼 여러 줄을 맞춰 보는 일이 많아 경량 모델로는 정확도가 떨어진다.
// 기본은 균형형 모델, 실패하면(모델 이름·파라미터 미지원 등) 다음 후보로 넘어간다.
// gpt-4o-mini는 2027-01-14 종료 예정이라 마지막 대비책으로만 둔다.
const PRIMARY_MODEL = process.env.OPENAI_SESSION_MODEL || "gpt-6.2-sol";
const ATTEMPTS: { model: string; reasoning?: string }[] = [
  { model: PRIMARY_MODEL, reasoning: "medium" },
  { model: PRIMARY_MODEL },
  { model: "gpt-6-luna" },
  { model: "gpt-4o-mini" },
];

const BODY_PART_GUIDE = BODY_PART_ORDER.map((k) => `${k}=${BODY_PART_LABELS[k]}`).join(", ");

const SYSTEM_PROMPT = `너는 PT(퍼스널 트레이닝) 수업을 녹음해 음성 인식(STT)한 전사본을 읽고, 트레이너가 남길 수업 기록을 정확하게 작성하는 도우미야.
이 기록의 목적은 두 가지야: (1) 회원의 특이사항을 놓치지 않고 쌓아 두는 것, (2) 다음 수업에서 회원의 PT 만족도를 높이는 것.

## 전사본 형식
- 각 줄: "시각 [화자 N] 말한 내용". 시간 순서대로야.
- 트레이너가 녹음을 켜고 끄면서 수업 중 대화가 통째로 녹음돼 있어. 트레이너와 회원의 말이 섞여 있어.
- 화자 번호는 자동 구분이라 틀릴 수 있고, 녹음을 다시 켤 때마다 번호가 새로 매겨질 수 있어.
  운동 지시·카운트·중량 안내를 하는 쪽이 트레이너, 힘들다·아프다·어제 뭐 먹었다 같은 말을 하는 쪽이 대개 회원이야.
- 트레이너가 녹음 화면에서 직접 고친 문장도 있어. 그대로 믿어.
- 음성 인식 오류(비슷한 발음의 엉뚱한 단어, 숫자 오인식)가 섞여 있으니 문맥으로 보정해.

## 1. setLog — 세트 기록 (가장 중요, 빠짐없이)
수행한 세트를 시간 순서대로 하나씩 기록해. 합산은 하지 마. 합산은 프로그램이 한다.
- 한 세트를 했다는 근거가 나올 때마다 한 줄. 같은 무게·횟수를 "12개씩 4세트"처럼 한 번에 말했으면 sets=4로 한 줄.
- 같은 세트를 두 번 세지 마. 예: "스쿼트 20킬로 12개 할게요"(지시) → 카운트 "…열하나, 열둘" → "좋아요"는 한 세트.
- 시작 전 안내만 하고 실제로 안 한 운동은 넣지 마.
- 한국어 숫자를 정확히: 열=10, 열둘=12, 스무/이십=20, 서른=30, 마흔=40, 쉰=50, 반=0.5 ("이십오 킬로"=25, "칠십 키로"=70).
- 횟수(reps): 숫자만 문자열로("12"). 카운트를 소리 내어 셌으면 마지막으로 센 숫자. 시간 운동은 "30초", "1분".
- 중량(weight): kg 숫자. "N킬로/키로/kg". 파운드면 unit="lbs". "한 판 더" 같은 원판 표현은 문맥으로 무게를 추정할 수 있을 때만. 맨몸이거나 확인 안 되면 null.
- "무게 올려서", "5킬로 더" → 앞 세트 무게에 더한 값. "같은 무게로" → 앞 세트 무게.
- 횟수나 무게가 전사본에서 확인되지 않으면 null. 지어내지 마.
- exercise 이름은 아래 exercises의 name과 정확히 같은 표기로.

## 2. exercises — 수행한 운동 목록 (수행 순서)
- name: "알려진 운동 이름" 목록에 같은 운동이 있으면 그 표기 그대로.
- bodyParts: 주로 쓰는 부위 키 (${BODY_PART_GUIDE}). 애매하면 빈 배열.
- isMain: 근력 본운동 true / 스트레칭·폼롤러·워밍업·쿨다운·유산소 false.
- memo: 그 운동에서 실제로 나온 자세 교정 포인트, 불편감·통증, 회원 반응. 없으면 null.

## 3. keyPoints — 수업 메모 (회원 특이사항 중심)
트레이너가 나중에 보고 "아 그랬지" 할 만한 구체적인 사실을 빠짐없이 한 줄씩. 회원 특이사항을 가장 먼저.
- 통증·불편 호소(부위·상황), 오늘 컨디션·수면·식사 얘기, 회원이 한 중요한 말, 자세 교정 내용, 목표·일정·다음 수업 계획, 숙제·생활 지시 등.
- 전사본에 실제로 나온 내용만. 일반론·칭찬·형식적인 문장 금지. 누가 말했는지 드러나게 ("회원: 어제 회식으로 잠을 4시간 잠").
- 운동 세트·무게처럼 setLog에 이미 들어간 숫자를 반복하지 마.
- 해당 내용이 없으면 빈 배열.

## 4. suggestions — 다음 수업 제안 (최대 2개)
트레이너가 다음 수업에서 바로 실행할 수 있는 제안을 1~2개.
- 오늘 대화에서 드러난 회원 특이사항(통증, 컨디션, 힘들어한 점, 좋아한 점, 목표, 걱정)을 근거로 해.
- 회원이 "챙김받는다"고 느끼고 수업에 더 만족하도록 하는 방향. 예: "다음 수업 시작할 때 무릎 시큰함이 괜찮은지 먼저 물어보고, 스쿼트는 박스 스쿼트로 대체해 보기", "회원이 힙업 변화를 궁금해했으니 다음 달 인바디·사진 비교를 약속하기".
- 한 문장, 구체적인 행동으로. 일반론("꾸준히 동기부여하기") 금지. 근거가 없으면 빈 배열.

## 5. workoutFeedback — 회원에게 보낼 운동 피드백
- 오늘 실제로 한 운동·변화·교정 내용을 근거로 2~4문장, 트레이너가 회원에게 말하는 말투(~했어요/~해볼게요).
- "열심히 하셨어요" 같은 근거 없는 칭찬만으로 채우지 마. 구체적으로 쓸 내용이 없으면 null.

## 6. lifestyleFeedback — 식단·수면·생활습관
- 대화에 관련 내용이 있었을 때만 그 내용 기반으로 1~3문장. 없으면 null.`;

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    setLog: {
      type: "array",
      items: {
        type: "object",
        properties: {
          exercise: { type: "string" },
          sets: { type: "integer" },
          reps: { type: ["string", "null"] },
          weight: { type: ["number", "null"] },
          unit: { type: "string", enum: ["kg", "lbs"] },
        },
        required: ["exercise", "sets", "reps", "weight", "unit"],
        additionalProperties: false,
      },
    },
    exercises: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          bodyParts: { type: "array", items: { type: "string", enum: BODY_PART_ORDER } },
          isMain: { type: "boolean" },
          memo: { type: ["string", "null"] },
        },
        required: ["name", "bodyParts", "isMain", "memo"],
        additionalProperties: false,
      },
    },
    keyPoints: { type: "array", items: { type: "string" } },
    suggestions: { type: "array", items: { type: "string" } },
    workoutFeedback: { type: ["string", "null"] },
    lifestyleFeedback: { type: ["string", "null"] },
  },
  required: ["setLog", "exercises", "keyPoints", "suggestions", "workoutFeedback", "lifestyleFeedback"],
  additionalProperties: false,
} as const;

type RawAnalysis = {
  setLog: SetLogEntry[];
  exercises: ExerciseMeta[];
  keyPoints: string[];
  suggestions: string[];
  workoutFeedback: string | null;
  lifestyleFeedback: string | null;
};

async function callOpenAI(apiKey: string, userContent: string): Promise<RawAnalysis> {
  let lastError = "";
  for (const attempt of ATTEMPTS) {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: attempt.model,
        ...(attempt.reasoning ? { reasoning_effort: attempt.reasoning } : {}),
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: userContent },
        ],
        response_format: {
          type: "json_schema",
          json_schema: { name: "session_record", strict: true, schema: RESPONSE_SCHEMA },
        },
      }),
    });

    if (res.ok) {
      const data = await res.json();
      const content = data.choices?.[0]?.message?.content;
      if (content) return JSON.parse(content) as RawAnalysis;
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

export async function POST(req: NextRequest) {
  const { transcript, knownExercises } = (await req.json()) as {
    transcript?: unknown;
    knownExercises?: unknown;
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

  const userContent = [
    names.length ? `알려진 운동 이름: ${names.join(", ")}` : "",
    "아래는 수업 녹음 전사본이야. 규칙대로 수업 기록을 작성해줘.",
    "<transcript>",
    transcript.trim(),
    "</transcript>",
  ].filter(Boolean).join("\n");

  let raw: RawAnalysis;
  try {
    raw = await callOpenAI(apiKey, userContent);
  } catch (e) {
    console.error("수업 녹음 분석 실패:", e);
    return Response.json({ error: "녹음 분석에 실패했습니다" }, { status: 502 });
  }

  const result: SessionAnalysis = {
    exercises: aggregateExercises(raw.exercises, raw.setLog),
    keyPoints: raw.keyPoints.map((k) => k.trim()).filter(Boolean),
    suggestions: raw.suggestions.map((k) => k.trim()).filter(Boolean).slice(0, 2),
    workoutFeedback: raw.workoutFeedback,
    lifestyleFeedback: raw.lifestyleFeedback,
  };
  return Response.json(result);
}
