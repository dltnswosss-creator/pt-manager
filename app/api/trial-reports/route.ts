import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { emptyTrialReportContent, parseClientId, toReportKind } from "@/lib/trialReport";

export async function GET() {
  const reports = await prisma.trialReport.findMany({
    orderBy: [{ date: "desc" }, { id: "desc" }],
    select: { id: true, name: true, date: true, kind: true, clientId: true, updatedAt: true },
  });
  return Response.json(reports);
}

export async function POST(req: NextRequest) {
  const body = (await req.json()) as { name?: unknown; date?: unknown; kind?: unknown; clientId?: unknown; content?: unknown };
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) return Response.json({ error: "이름이 필요합니다" }, { status: 400 });
  if (typeof body.date !== "string" || !body.date) {
    return Response.json({ error: "날짜가 필요합니다" }, { status: 400 });
  }
  const kind = toReportKind(body.kind);
  const clientId = parseClientId(body.clientId) ?? null;
  if (kind === "member" && !clientId) return Response.json({ error: "회원을 선택해주세요" }, { status: 400 });

  const report = await prisma.trialReport.create({
    data: {
      name,
      date: body.date,
      kind,
      clientId,
      content: body.content && typeof body.content === "object" ? body.content : emptyTrialReportContent(),
    },
  });
  return Response.json(report);
}
