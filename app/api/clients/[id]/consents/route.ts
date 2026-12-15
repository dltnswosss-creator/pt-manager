import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import type { ConsentType } from "@/lib/types";

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/clients/[id]/consents">) {
  const { id } = await ctx.params;
  const consents = await prisma.consent.findMany({ where: { clientId: Number(id) } });
  return Response.json(consents);
}

// type별로 동의 상태를 기록/갱신 (동의 철회도 agreed:false로 같은 엔드포인트 사용)
export async function POST(req: NextRequest, ctx: RouteContext<"/api/clients/[id]/consents">) {
  const { id } = await ctx.params;
  const body = (await req.json()) as {
    type?: ConsentType;
    agreed?: boolean;
    retentionUntil?: string | null;
    documentVersion?: string | null;
  };
  if (!body.type) return Response.json({ error: "type이 필요합니다" }, { status: 400 });

  const consent = await prisma.consent.upsert({
    where: { clientId_type: { clientId: Number(id), type: body.type } },
    create: {
      clientId: Number(id),
      type: body.type,
      agreed: body.agreed ?? true,
      retentionUntil: body.retentionUntil ?? null,
      documentVersion: body.documentVersion ?? null,
    },
    update: {
      agreed: body.agreed ?? true,
      agreedAt: new Date(),
      retentionUntil: body.retentionUntil ?? null,
      documentVersion: body.documentVersion ?? null,
    },
  });
  return Response.json(consent, { status: 201 });
}
