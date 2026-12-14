import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { emptyMovementAssessmentItems, emptyRoadmapStages } from "@/lib/types";

export async function GET(req: NextRequest, ctx: RouteContext<"/api/clients/[id]/assessments">) {
  const { id } = await ctx.params;
  const assessments = await prisma.movementAssessment.findMany({
    where: { clientId: Number(id) },
    orderBy: { date: "desc" },
  });
  return Response.json(assessments);
}

export async function POST(req: NextRequest, ctx: RouteContext<"/api/clients/[id]/assessments">) {
  const { id } = await ctx.params;
  const body = (await req.json()) as {
    date?: unknown;
    items?: unknown;
    strengths?: unknown;
    priorities?: unknown;
    goal?: unknown;
    stages?: unknown;
  };

  if (typeof body.date !== "string" || !body.date) {
    return Response.json({ error: "날짜가 필요합니다" }, { status: 400 });
  }

  const assessment = await prisma.movementAssessment.create({
    data: {
      clientId: Number(id),
      date: body.date,
      items: Array.isArray(body.items) ? body.items : emptyMovementAssessmentItems(),
      strengths: Array.isArray(body.strengths) ? body.strengths : [],
      priorities: Array.isArray(body.priorities) ? body.priorities : [],
      goal: typeof body.goal === "string" ? body.goal : null,
      stages: Array.isArray(body.stages) ? body.stages : emptyRoadmapStages(),
    },
  });
  return Response.json(assessment);
}
