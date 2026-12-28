export const dynamic = "force-dynamic";

import { prisma } from "@/lib/prisma";
import TrialReportForm from "@/components/trial-report/TrialReportForm";

// ?clientId=3 → 그 회원의 움직임 평가, 없으면 체험 수업 리포트
export default async function NewTrialReportPage({ searchParams }: { searchParams: Promise<{ clientId?: string }> }) {
  const { clientId } = await searchParams;
  const clients = await prisma.client.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } });
  const client = clientId ? clients.find((c) => c.id === Number(clientId)) ?? null : null;

  return <TrialReportForm mode="create" kind={client ? "member" : "trial"} client={client} clients={clients} />;
}
