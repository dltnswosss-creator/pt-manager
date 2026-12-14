import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest, ctx: RouteContext<"/api/clients/[id]/assessments/[assessmentId]">) {
  const { assessmentId } = await ctx.params;
  const assessment = await prisma.movementAssessment.findUnique({ where: { id: Number(assessmentId) } });
  if (!assessment) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(assessment);
}

export async function PUT(req: NextRequest, ctx: RouteContext<"/api/clients/[id]/assessments/[assessmentId]">) {
  const { assessmentId } = await ctx.params;
  const body = (await req.json()) as {
    date?: unknown;
    items?: unknown;
    strengths?: unknown;
    priorities?: unknown;
    goal?: unknown;
    stages?: unknown;
  };

  const data: Record<string, unknown> = {};
  if (typeof body.date === "string" && body.date) data.date = body.date;
  if (Array.isArray(body.items)) data.items = body.items;
  if (Array.isArray(body.strengths)) data.strengths = body.strengths;
  if (Array.isArray(body.priorities)) data.priorities = body.priorities;
  if (typeof body.goal === "string") data.goal = body.goal;
  if (Array.isArray(body.stages)) data.stages = body.stages;

  const assessment = await prisma.movementAssessment.update({
    where: { id: Number(assessmentId) },
    data,
  });
  return Response.json(assessment);
}

export async function DELETE(req: NextRequest, ctx: RouteContext<"/api/clients/[id]/assessments/[assessmentId]">) {
  const { assessmentId } = await ctx.params;
  await prisma.movementAssessment.delete({ where: { id: Number(assessmentId) } }).catch(() => {});
  return Response.json({ ok: true });
}
