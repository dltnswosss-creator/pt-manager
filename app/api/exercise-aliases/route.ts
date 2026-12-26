import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { nameKey } from "@/lib/exerciseValidation";

// 녹음 AI가 쓴 운동 이름(from)을 트레이너가 다른 이름(to)으로 고쳐 저장하면 별칭으로 학습한다.
// 다음 녹음 분석부터 같은 이름이 나오면 /api/sessions/analyze가 자동으로 고친 이름으로 바꾼다.
export async function POST(req: NextRequest) {
  const { pairs } = (await req.json().catch(() => ({}))) as { pairs?: unknown };
  if (!Array.isArray(pairs)) return Response.json({ error: "잘못된 요청" }, { status: 400 });

  const valid = pairs
    .filter((p): p is { from: string; to: string } =>
      !!p && typeof p.from === "string" && typeof p.to === "string")
    .map((p) => ({ alias: nameKey(p.from), name: p.to.trim() }))
    // 표기만 같은 경우(공백 차이)는 이미 자동으로 맞춰지니 학습할 필요 없음
    .filter((p) => p.alias && p.name && p.alias !== nameKey(p.name))
    .slice(0, 50);

  for (const p of valid) {
    await prisma.exerciseAlias.upsert({
      where: { alias: p.alias },
      create: p,
      update: { name: p.name },
    });
  }
  // 고친 이름 자체가 예전에 다른 이름의 별칭이었다면(예: A→B로 학습 후 B→A로 되돌림) 순환을 끊는다
  if (valid.length) {
    await prisma.exerciseAlias.deleteMany({ where: { alias: { in: valid.map((p) => nameKey(p.name)) } } });
  }
  return Response.json({ learned: valid.length });
}
