import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/clients/[id]/fitness-tests">) {
  const { id } = await ctx.params;
  const tests = await prisma.assessment.findMany({
    where: { clientId: Number(id) },
    orderBy: { date: "desc" },
  });
  return Response.json(tests);
}

export async function POST(req: NextRequest, ctx: RouteContext<"/api/clients/[id]/fitness-tests">) {
  const { id } = await ctx.params;
  const body = await req.json();
  if (typeof body.date !== "string" || !body.date) {
    return Response.json({ error: "날짜가 필요합니다" }, { status: 400 });
  }
  const { date, ...rest } = body;
  const test = await prisma.assessment.upsert({
    where: { clientId_date: { clientId: Number(id), date } },
    create: { clientId: Number(id), date, ...rest },
    update: rest,
  });
  return Response.json(test, { status: 201 });
}
