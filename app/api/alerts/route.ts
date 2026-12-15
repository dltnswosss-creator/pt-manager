import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";

const LEVEL_ORDER: Record<string, number> = { warning: 0, caution: 1, info: 2 };

export async function GET(req: NextRequest) {
  const status = req.nextUrl.searchParams.get("status") ?? "open";
  const statuses = status === "all" ? undefined : status.split(",");

  const alerts = await prisma.alert.findMany({
    where: statuses ? { status: { in: statuses } } : undefined,
    include: { client: { select: { id: true, name: true } } },
    orderBy: { createdAt: "desc" },
  });

  alerts.sort((a, b) => (LEVEL_ORDER[a.level] ?? 9) - (LEVEL_ORDER[b.level] ?? 9));
  return Response.json(alerts);
}
