import { prisma } from "@/lib/prisma";
import { nameKey } from "@/lib/exerciseValidation";
import type { AggregateContext } from "@/lib/sessionAnalysis";

// 운동 이름 사전(별칭 학습 결과)과 이 회원의 지난 기록을 불러온다. DB가 안 되면 검증만 약해지고 분석은 계속한다.
export async function loadAnalysisContext(clientId: number | null, names: string[]): Promise<AggregateContext> {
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
