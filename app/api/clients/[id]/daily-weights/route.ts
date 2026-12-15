import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/clients/[id]/daily-weights">) {
  const { id } = await ctx.params;
  const records = await prisma.dailyWeight.findMany({
    where: { clientId: Number(id) },
    orderBy: { date: "asc" },
  });
  return Response.json(records);
}

export async function POST(req: NextRequest, ctx: RouteContext<"/api/clients/[id]/daily-weights">) {
  const { id } = await ctx.params;
  const body = await req.json();
  if (typeof body.date !== "string" || typeof body.weightKg !== "number") {
    return Response.json({ error: "date, weightKg가 필요합니다" }, { status: 400 });
  }
  const record = await prisma.dailyWeight.upsert({
    where: { clientId_date: { clientId: Number(id), date: body.date } },
    create: { clientId: Number(id), date: body.date, weightKg: body.weightKg, source: body.source ?? "manual" },
    update: { weightKg: body.weightKg, source: body.source ?? "manual" },
  });
  return Response.json(record, { status: 201 });
}
