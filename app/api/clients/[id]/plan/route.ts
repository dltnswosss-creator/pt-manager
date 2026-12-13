import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import type { QuickExerciseInput } from "@/lib/quickInput";

// 수업 전에 미리 적어 두는 그날 운동 계획. 회원+날짜로 하나씩만 존재한다 (다시 저장하면 덮어씀).

export async function GET(req: NextRequest, ctx: RouteContext<"/api/clients/[id]/plan">) {
  const { id } = await ctx.params;
  const date = req.nextUrl.searchParams.get("date");

  if (date) {
    const plan = await prisma.workoutPlan.findUnique({
      where: { clientId_date: { clientId: Number(id), date } },
    });
    return Response.json(plan);
  }

  const plans = await prisma.workoutPlan.findMany({
    where: { clientId: Number(id) },
    orderBy: { date: "desc" },
  });
  return Response.json(plans);
}

export async function PUT(req: NextRequest, ctx: RouteContext<"/api/clients/[id]/plan">) {
  const { id } = await ctx.params;
  const { date, exercises } = (await req.json()) as { date?: unknown; exercises?: unknown };

  if (typeof date !== "string" || !date) {
    return Response.json({ error: "날짜가 필요합니다" }, { status: 400 });
  }
  if (!Array.isArray(exercises)) {
    return Response.json({ error: "운동 목록이 필요합니다" }, { status: 400 });
  }

  const clientId = Number(id);
  const plan = await prisma.workoutPlan.upsert({
    where: { clientId_date: { clientId, date } },
    update: { exercises },
    create: { clientId, date, exercises },
  });
  return Response.json(plan);
}

export async function DELETE(req: NextRequest, ctx: RouteContext<"/api/clients/[id]/plan">) {
  const { id } = await ctx.params;
  const date = req.nextUrl.searchParams.get("date");
  if (!date) return Response.json({ error: "날짜가 필요합니다" }, { status: 400 });

  await prisma.workoutPlan.deleteMany({ where: { clientId: Number(id), date } }).catch(() => {});
  return Response.json({ ok: true });
}

export type WorkoutPlanExercise = QuickExerciseInput;
