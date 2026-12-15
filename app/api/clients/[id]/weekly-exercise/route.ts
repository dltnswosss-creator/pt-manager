import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/clients/[id]/weekly-exercise">) {
  const { id } = await ctx.params;
  const records = await prisma.weeklySelfExercise.findMany({
    where: { clientId: Number(id) },
    orderBy: { weekStart: "asc" },
  });
  return Response.json(records);
}

export async function POST(req: NextRequest, ctx: RouteContext<"/api/clients/[id]/weekly-exercise">) {
  const { id } = await ctx.params;
  const body = await req.json();
  if (typeof body.weekStart !== "string" || typeof body.count !== "number") {
    return Response.json({ error: "weekStart, count가 필요합니다" }, { status: 400 });
  }
  const record = await prisma.weeklySelfExercise.upsert({
    where: { clientId_weekStart: { clientId: Number(id), weekStart: body.weekStart } },
    create: { clientId: Number(id), weekStart: body.weekStart, count: body.count },
    update: { count: body.count },
  });
  return Response.json(record, { status: 201 });
}
