import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";

export async function PUT(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = await req.json();
  const pkg = await prisma.package.update({ where: { id: Number(id) }, data: body });
  return Response.json(pkg);
}

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  await prisma.package.delete({ where: { id: Number(id) } }).catch(() => {});
  return Response.json({ ok: true });
}
