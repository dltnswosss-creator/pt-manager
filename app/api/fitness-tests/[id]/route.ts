import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const test = await prisma.assessment.findUnique({ where: { id: Number(id) } });
  if (!test) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(test);
}

export async function PUT(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = await req.json();
  const test = await prisma.assessment.update({ where: { id: Number(id) }, data: body });
  return Response.json(test);
}

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  await prisma.assessment.delete({ where: { id: Number(id) } }).catch(() => {});
  return Response.json({ ok: true });
}
