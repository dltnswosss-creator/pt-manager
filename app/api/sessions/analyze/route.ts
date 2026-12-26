import { NextRequest } from "next/server";
import { BODY_PART_ORDER, BODY_PART_LABELS, type SessionAnalysis } from "@/lib/types";
import { aggregateExercises, type AggregateContext, type ExerciseMeta, type SetLogEntry } from "@/lib/sessionAnalysis";
import { nameKey } from "@/lib/exerciseValidation";
import { prisma } from "@/lib/prisma";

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
- evidence: 이 세트의 무게·횟수를 판단한 근거 문장을 전사본에서 그대로 짧게 인용(40자 이내). 트레이너가 이걸 보고 검증해.

### 중량과 횟수를 절대 헷갈리지 마 (가장 흔한 오류)
- weight(중량)는 단위가 붙은 숫자만: "N킬로/키로/kg/파운드", 또는 "N킬로짜리 덤벨", "한쪽에 N씩"(→ 문맥상 총중량이 분명할 때만 계산).
- reps(횟수)는 "N개/N회/N번/N렙"이거나, 소리 내어 센 카운트의 마지막 숫자.
- 단위 없이 숫자만 나오면("20 할게요") 앞뒤 문맥으로 확실할 때만 넣고, 애매하면 null. 추측으로 채우는 것보다 null이 훨씬 낫다.
- 한 문장에 숫자가 두 개면("이십 킬로 열두 개") 각각의 단위를 보고 나눠. 순서로 판단하지 마.
- 횟수가 30을 넘거나 중량과 횟수가 같은 숫자면 다시 확인해.
- "무게 올려서", "5킬로 더" → 앞 세트 무게에 더한 값. "같은 무게로" → 앞 세트 무게. 파운드면 unit="lbs".
- 맨몸 운동이거나 중량이 확인 안 되면 weight=null. 횟수가 확인 안 되면 reps=null. 시간 운동은 reps="30초"/"1분".
- exercise 이름은 아래 exercises의 name과 정확히 같은 표기로.

## 2. exercises — 수행한 운동 목록 (수행 순서)
- name: "알려진 운동 이름" 목록에서 같은 운동을 찾아 그 표기 그대로 써. 음성 인식이 비슷한 발음으로 틀렸어도 목록의 운동이면 목록 표기로.
  "자주 틀리는 이름"에 있는 이름이 들리면 오른쪽 이름으로. 목록에 정말 없는 운동일 때만 가장 흔한 한국어 표기로 새로 써.
- bodyParts: 주로 쓰는 부위 키 (${BODY_PART_GUIDE}). 애매하면 빈 배열.
- isMain: 근력 본운동 true / 스트레칭·폼롤러·워밍업·쿨다운·유산소 false.
- cues: 트레이너가 이 운동을 하면서 준 코칭 큐(자세 지시)를 짧게. 예: "무릎 바깥으로", "갈비뼈 닫기", "발뒤꿈치로 밀기". 실제로 말한 것만, 없으면 빈 배열.
- memo: 그 운동에 대한 회원 반응(쉬웠다/힘들었다/자극 부위 등). 회원에게 보여도 되는 내용만. 없으면 null.

## 3. sessionFeedback — 오늘 수업 종합 피드백 (회원에게 공유)
- 트레이너가 회원에게 보내는 말투(~했어요/~해볼게요)로 3~6문장의 한 문단.
- 오늘 실제로 한 운동, 교정한 자세, 회원이 느낀 점, 좋아진 점, 다음 수업에서 이어갈 것을 자연스럽게 엮어. 식단·수면 얘기가 나왔으면 거기에 녹여 넣어.
- "운동 피드백/영양 피드백"처럼 칸을 나누지 말고, 오늘 수업에서만 쓸 수 있는 구체적인 내용으로. "열심히 하셨어요" 같은 근거 없는 칭찬이나 일반론 금지.
- 통증·부상·질병·체중·컨디션 저조·사생활은 회원이 불편할 수 있으니 직접 언급하지 마(필요하면 "무리 없는 범위로 조절했어요" 정도로).
- 쓸 내용이 없으면 null.

## 4. conversation — 오늘 함께 나눈 이야기 (회원에게 공유)
- 수업 중 회원과 트레이너가 나눈 대화 중 기록해 두면 좋은 것을 한 줄씩. 회원이 다시 읽었을 때 "맞아, 이 얘기 했지" 할 수 있게.
- 예: 회원이 한 질문과 트레이너의 답("단백질은 언제 먹는 게 좋은지 여쭤보셔서 운동 후 2시간 안에 드시라고 했어요"), 함께 정한 숙제·약속, 운동하며 나눈 운동 관련 이야기.
- 회원에게 공유되니 통증·부상·질병·체중·컨디션 저조·가족/직장/연애/돈 같은 사생활·다른 사람 얘기는 넣지 마. 그런 내용은 rememberNotes로.
- 전사본에 실제로 나온 대화만, 해당 내용이 없으면 빈 배열.

## 5. rememberNotes — 트레이너가 기억해둘 대화 (트레이너만 봄)
트레이너가 다음 수업 전에 읽고 "아 그랬지" 할 만한 구체적인 사실을 한 줄씩. 회원에게 공유되지 않으니 솔직하게.
- 오늘 컨디션·수면·식사("어제 회식으로 4시간밖에 못 주무셔서 컨디션 저조"), 통증·불편 호소(부위·상황), 운동하며 느낀 점("힙 쓰러스트 때 엉덩이가 시원하다고 하심", "런지는 싫어하심"), 회원이 한 중요한 말, 사생활 얘기(다음 대화 소재), 목표·일정.
- 누가 말했는지 드러나게. 전사본에 실제로 나온 내용만. setLog에 이미 들어간 숫자를 반복하지 마. 없으면 빈 배열.

## 6. suggestions — 다음 수업 제안 (최대 2개, 트레이너만 봄)
- 오늘 대화에서 드러난 회원 특이사항(통증, 컨디션, 힘들어한 점, 좋아한 점, 목표, 걱정)을 근거로, 다음 수업에서 바로 실행할 구체적인 행동 한 문장.
- 회원이 "챙김받는다"고 느끼도록. 예: "다음 수업 시작할 때 무릎 시큰함이 괜찮은지 먼저 물어보고, 스쿼트는 박스 스쿼트로 대체해 보기".
- 일반론("꾸준히 동기부여하기") 금지. 근거가 없으면 빈 배열.`;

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
          evidence: { type: "string" },
        },
        required: ["exercise", "sets", "reps", "weight", "unit", "evidence"],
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
          cues: { type: "array", items: { type: "string" } },
          memo: { type: ["string", "null"] },
        },
        required: ["name", "bodyParts", "isMain", "cues", "memo"],
        additionalProperties: false,
      },
    },
    sessionFeedback: { type: ["string", "null"] },
    conversation: { type: "array", items: { type: "string" } },
    rememberNotes: { type: "array", items: { type: "string" } },
    suggestions: { type: "array", items: { type: "string" } },
  },
  required: ["setLog", "exercises", "sessionFeedback", "conversation", "rememberNotes", "suggestions"],
  additionalProperties: false,
} as const;

type RawAnalysis = {
  setLog: SetLogEntry[];
  exercises: ExerciseMeta[];
  sessionFeedback: string | null;
  conversation: string[];
  rememberNotes: string[];
  suggestions: string[];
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

const cleanList = (list: string[]) => list.map((k) => k.trim()).filter(Boolean);

// 운동 이름 사전(별칭 학습 결과)과 이 회원의 지난 기록을 불러온다. DB가 안 되면 검증만 약해지고 분석은 계속한다.
async function loadContext(clientId: number | null, names: string[]): Promise<AggregateContext> {
  const ctx: AggregateContext = { knownNames: names, aliases: new Map(), lastRecords: new Map() };
  try {
    const aliases = await prisma.exerciseAlias.findMany({ orderBy: { updatedAt: "desc" }, take: 500 });
    for (const a of aliases) ctx.aliases.set(a.alias, a.name);
    ctx.knownNames = [...new Set([...names, ...aliases.map((a) => a.name)])];
    if (clientId) {
      const rows = await prisma.exercise.findMany({
        where: { session: { clientId }, weight: { not: null } },
        select: { name: true, weight: true, unit: true, session: { select: { date: true } } },
        orderBy: [{ session: { date: "desc" } }],
        take: 500,
      });
      for (const r of rows) {
        const key = nameKey(r.name);
        if (!ctx.lastRecords.has(key)) ctx.lastRecords.set(key, { weight: r.weight, unit: r.unit, date: r.session.date });
      }
    }
  } catch (e) {
    console.error("운동 이름 사전/지난 기록 불러오기 실패 (검증 없이 진행):", e);
  }
  return ctx;
}

export async function POST(req: NextRequest) {
  const { transcript, knownExercises, clientId } = (await req.json()) as {
    transcript?: unknown;
    knownExercises?: unknown;
    clientId?: unknown;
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
  const ctx = await loadContext(typeof clientId === "number" ? clientId : null, names);
  const aliasHints = [...ctx.aliases.entries()].slice(0, 100).map(([from, to]) => `${from}→${to}`);

  const userContent = [
    ctx.knownNames.length ? `알려진 운동 이름: ${ctx.knownNames.slice(0, 250).join(", ")}` : "",
    aliasHints.length ? `자주 틀리는 이름(들린 이름→실제 운동): ${aliasHints.join(", ")}` : "",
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
    exercises: aggregateExercises(raw.exercises, raw.setLog, ctx),
    sessionFeedback: raw.sessionFeedback?.trim() || null,
    conversation: cleanList(raw.conversation),
    rememberNotes: cleanList(raw.rememberNotes),
    suggestions: cleanList(raw.suggestions).slice(0, 2),
  };
  return Response.json(result);
}
