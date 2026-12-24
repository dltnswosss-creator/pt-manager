import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { normalizeTrialReportContent } from "@/lib/trialReport";
import TrialReportForm from "@/components/trial-report/TrialReportForm";

export default async function EditTrialReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const report = await prisma.trialReport.findUnique({ where: { id: Number(id) } });
  if (!report) notFound();

  return (
    <TrialReportForm
      key={report.updatedAt.toISOString()}
      mode="edit"
      reportId={report.id}
      initial={{ name: report.name, date: report.date, content: normalizeTrialReportContent(report.content) }}
    />
  );
}
