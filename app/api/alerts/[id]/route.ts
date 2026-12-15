import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { addDaysToDateStr, seoulNow } from "@/lib/utils";

// 처리 버튼: [연락 완료]→done, [나중에(1·3·7일)]→snoozed+snoozeDays, [해당 없음]→dismissed. resolutionNote는 선택
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = (await req.json()) as {
    status?: "done" | "dismissed" | "snoozed" | "open";
    snoozeDays?: number;
    resolutionNote?: string;
  };

  const data: Record<string, unknown> = {};
  if (typeof body.resolutionNote === "string") data.resolutionNote = body.resolutionNote;

  if (body.status === "snoozed") {
    data.status = "snoozed";
    data.snoozedUntil = addDaysToDateStr(seoulNow().date, body.snoozeDays ?? 3);
  } else if (body.status === "done" || body.status === "dismissed") {
    data.status = body.status;
    data.resolvedAt = new Date();
  } else if (body.status === "open") {
    data.status = "open";
    data.snoozedUntil = null;
    data.resolvedAt = null;
  }

  const alert = await prisma.alert.update({ where: { id: Number(id) }, data });
  return Response.json(alert);
}
