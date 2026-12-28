export const dynamic = "force-dynamic";

import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { normalizeTrialReportContent, toReportKind } from "@/lib/trialReport";
import TrialReportForm from "@/components/trial-report/TrialReportForm";

export default async function EditTrialReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [report, clients] = await Promise.all([
    prisma.trialReport.findUnique({ where: { id: Number(id) } }),
    prisma.client.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  if (!report) notFound();

  return (
    <TrialReportForm
      key={report.updatedAt.toISOString()}
      mode="edit"
      reportId={report.id}
      clients={clients}
      initial={{
        name: report.name,
        date: report.date,
        kind: toReportKind(report.kind),
        clientId: report.clientId,
        content: normalizeTrialReportContent(report.content),
      }}
    />
  );
}
