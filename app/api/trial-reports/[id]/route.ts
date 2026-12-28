import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { parseClientId, toReportKind } from "@/lib/trialReport";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  const report = await prisma.trialReport.findUnique({ where: { id: Number(id) } });
  if (!report) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(report);
}

export async function PUT(req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  const body = (await req.json()) as { name?: unknown; date?: unknown; kind?: unknown; clientId?: unknown; content?: unknown };

  const data: Record<string, unknown> = {};
  if (typeof body.name === "string" && body.name.trim()) data.name = body.name.trim();
  if (typeof body.date === "string" && body.date) data.date = body.date;
  if (body.content && typeof body.content === "object") data.content = body.content;
  if (body.kind !== undefined) data.kind = toReportKind(body.kind);
  const clientId = parseClientId(body.clientId);
  if (clientId !== undefined) data.clientId = clientId;
  if (data.kind === "member" && clientId === null) return Response.json({ error: "회원을 선택해주세요" }, { status: 400 });

  const report = await prisma.trialReport.update({ where: { id: Number(id) }, data });
  return Response.json(report);
}

export async function DELETE(req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  await prisma.trialReport.delete({ where: { id: Number(id) } }).catch(() => {});
  return Response.json({ ok: true });
}
