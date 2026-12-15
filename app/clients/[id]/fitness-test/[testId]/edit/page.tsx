import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import { getSettings } from "@/lib/settings";
import FitnessTestForm from "@/components/fitnessTest/FitnessTestForm";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";

export default async function EditFitnessTestPage({ params }: { params: Promise<{ id: string; testId: string }> }) {
  const { id, testId } = await params;
  const clientId = Number(id);

  const [client, settings, test] = await Promise.all([
    prisma.client.findUnique({ where: { id: clientId } }),
    getSettings(),
    prisma.assessment.findUnique({ where: { id: Number(testId) } }),
  ]);
  if (!client || !test) notFound();

  const [inBody, lastAssessment, lastInBody] = await Promise.all([
    prisma.inBodyRecord.findUnique({ where: { clientId_date: { clientId, date: test.date } } }),
    prisma.assessment.findFirst({ where: { clientId, date: { lt: test.date } }, orderBy: { date: "desc" } }),
    prisma.inBodyRecord.findFirst({ where: { clientId, date: { lt: test.date } }, orderBy: { date: "desc" } }),
  ]);

  const previous = lastAssessment
    ? {
        ...lastAssessment,
        waistCm1: lastInBody?.date === lastAssessment.date ? lastInBody?.waistCm1 ?? null : null,
        waistCm2: lastInBody?.date === lastAssessment.date ? lastInBody?.waistCm2 ?? null : null,
      }
    : null;

  const initial = { ...test, ...(inBody ?? {}) };

  return (
    <div className="max-w-2xl mx-auto px-5 pt-4 pb-10">
      <header className="flex items-center gap-2 mb-2">
        <Link href={`/clients/${clientId}`} className="w-11 h-11 -ml-2 flex items-center justify-center text-gray-900">
          <ChevronLeft size={24} strokeWidth={2} />
        </Link>
        <h1 className="text-xl font-bold text-gray-900">{client.name}님 체력측정 수정</h1>
      </header>
      <FitnessTestForm
        clientId={clientId}
        sex={client.gender === "female" ? "female" : "male"}
        birthDate={client.birthDate}
        dominantHand={client.dominantHand === "left" ? "left" : "right"}
        medicationAffectsHR={client.medicationAffectsHR}
        mode="edit"
        testId={test.id}
        bpLimits={{ sbp: settings.restingSbpLimit, dbp: settings.restingDbpLimit }}
        initial={JSON.parse(JSON.stringify(initial))}
        previous={previous ? JSON.parse(JSON.stringify(previous)) : null}
      />
    </div>
  );
}
