import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  await prisma.dailyWeight.delete({ where: { id: Number(id) } }).catch(() => {});
  return Response.json({ ok: true });
}
