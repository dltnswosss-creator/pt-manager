import { NextRequest } from "next/server";

// 운동 영상에서 뽑은 소리(16kHz WAV, 최대 2분)를 글자로 바꾼다.
// 트레이너의 카운트("열하나, 열둘")와 중량 안내("20킬로")를 영상 분석의 1차 근거로 쓰기 위함.

export const maxDuration = 60;

const MAX_BYTES = 4 * 1024 * 1024;
// 녹음 없이 올린 영상을 트레이너가 "분석"할 때만 쓰인다. 비용 때문에 mini 모델 우선
const MODELS = [process.env.OPENAI_TRANSCRIBE_MODEL || "gpt-4o-mini-transcribe", "gpt-4o-transcribe", "whisper-1"];

// 전사 결과에 힌트 단어가 5개 이상 들어 있으면 실제 말이 아니라 힌트를 되풀이한 것으로 본다
// (실제 수업 영상 한 세트에서 운동 이름을 다섯 개 넘게 말할 일은 없다)
function isPromptEcho(text: string, terms: string): boolean {
  const list = terms.split(",").map((t) => t.trim()).filter((t) => t.length >= 2);
  return list.filter((t) => text.includes(t)).length >= 5;
}

export async function POST(req: NextRequest) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return Response.json({ error: "OPENAI_API_KEY가 설정되지 않았습니다" }, { status: 500 });

  const form = await req.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!(audio instanceof Blob) || audio.size === 0) {
    return Response.json({ error: "소리가 없습니다" }, { status: 400 });
  }
  if (audio.size > MAX_BYTES) return Response.json({ error: "소리 파일이 너무 큽니다" }, { status: 413 });
  const terms = typeof form?.get("terms") === "string" ? String(form?.get("terms")).slice(0, 800) : "";

  let lastError = "";
  for (const model of MODELS) {
    const body = new FormData();
    body.append("file", audio, "audio.wav");
    body.append("model", model);
    body.append("language", "ko");
    // 운동 이름을 힌트로 주면 비슷한 발음 오인식이 줄어든다
    if (terms) body.append("prompt", terms);
    const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body,
    });
    if (res.ok) {
      const data = await res.json();
      const text = typeof data.text === "string" ? data.text : "";
      // 말소리가 없으면 힌트로 준 운동 이름 목록을 그대로 돌려주는 경우가 있다 → 없는 말로 취급
      return Response.json({ text: isPromptEcho(text, terms) ? "" : text });
    }
    lastError = `${model}: ${res.status} ${(await res.text().catch(() => "")).slice(0, 300)}`;
    console.error("영상 소리 인식 실패, 다음 후보로:", lastError);
    if (res.status === 401 || res.status === 403 || res.status === 429) break;
  }
  return Response.json({ error: "소리 인식에 실패했습니다" }, { status: 502 });
}
