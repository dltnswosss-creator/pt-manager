import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  const report = await prisma.trialReport.findUnique({ where: { id: Number(id) } });
  if (!report) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(report);
}

export async function PUT(req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  const body = (await req.json()) as { name?: unknown; date?: unknown; content?: unknown };

  const data: Record<string, unknown> = {};
  if (typeof body.name === "string" && body.name.trim()) data.name = body.name.trim();
  if (typeof body.date === "string" && body.date) data.date = body.date;
  if (body.content && typeof body.content === "object") data.content = body.content;

  const report = await prisma.trialReport.update({ where: { id: Number(id) }, data });
  return Response.json(report);
}

export async function DELETE(req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  await prisma.trialReport.delete({ where: { id: Number(id) } }).catch(() => {});
  return Response.json({ ok: true });
}
