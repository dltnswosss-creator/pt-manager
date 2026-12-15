import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/clients/[id]/packages">) {
  const { id } = await ctx.params;
  const packages = await prisma.package.findMany({
    where: { clientId: Number(id) },
    orderBy: { startDate: "desc" },
  });
  return Response.json(packages);
}

export async function POST(req: NextRequest, ctx: RouteContext<"/api/clients/[id]/packages">) {
  const { id } = await ctx.params;
  const body = await req.json();
  if (typeof body.totalSessions !== "number" || typeof body.startDate !== "string") {
    return Response.json({ error: "totalSessions, startDate가 필요합니다" }, { status: 400 });
  }
  const pkg = await prisma.package.create({
    data: {
      clientId: Number(id),
      totalSessions: body.totalSessions,
      startDate: body.startDate,
      expiryDate: body.expiryDate ?? null,
      memo: body.memo ?? null,
    },
  });
  return Response.json(pkg, { status: 201 });
}
