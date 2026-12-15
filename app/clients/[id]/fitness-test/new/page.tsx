import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import { getSettings } from "@/lib/settings";
import FitnessTestForm from "@/components/fitnessTest/FitnessTestForm";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";

export default async function NewFitnessTestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const clientId = Number(id);

  const [client, settings, lastAssessment, lastInBody, sensitiveHealthConsent] = await Promise.all([
    prisma.client.findUnique({ where: { id: clientId } }),
    getSettings(),
    prisma.assessment.findFirst({ where: { clientId }, orderBy: { date: "desc" } }),
    prisma.inBodyRecord.findFirst({ where: { clientId }, orderBy: { date: "desc" } }),
    prisma.consent.findUnique({ where: { clientId_type: { clientId, type: "sensitive_health" } } }),
  ]);
  if (!client) notFound();

  if (!sensitiveHealthConsent?.agreed) {
    return (
      <div className="max-w-2xl mx-auto px-5 pt-4 pb-10">
        <header className="flex items-center gap-2 mb-6">
          <Link href={`/clients/${clientId}`} className="w-11 h-11 -ml-2 flex items-center justify-center text-gray-900">
            <ChevronLeft size={24} strokeWidth={2} />
          </Link>
          <h1 className="text-xl font-bold text-gray-900">{client.name}님 체력측정</h1>
        </header>
        <p className="text-sm text-amber-700 bg-amber-50 rounded-xl px-4 py-3">
          건강정보(민감정보) 수집·이용 동의가 없어 체력측정을 입력할 수 없어요. 회원 상세 &gt; 인적사항에서 동의를 먼저 받아주세요.
        </p>
      </div>
    );
  }

  const previous = lastAssessment
    ? {
        ...lastAssessment,
        waistCm1: lastInBody?.date === lastAssessment.date ? lastInBody?.waistCm1 ?? null : null,
        waistCm2: lastInBody?.date === lastAssessment.date ? lastInBody?.waistCm2 ?? null : null,
      }
    : null;

  return (
    <div className="max-w-2xl mx-auto px-5 pt-4 pb-10">
      <header className="flex items-center gap-2 mb-2">
        <Link href={`/clients/${clientId}`} className="w-11 h-11 -ml-2 flex items-center justify-center text-gray-900">
          <ChevronLeft size={24} strokeWidth={2} />
        </Link>
        <h1 className="text-xl font-bold text-gray-900">{client.name}님 체력측정</h1>
      </header>
      <FitnessTestForm
        clientId={clientId}
        sex={client.gender === "female" ? "female" : "male"}
        birthDate={client.birthDate}
        dominantHand={client.dominantHand === "left" ? "left" : "right"}
        medicationAffectsHR={client.medicationAffectsHR}
        mode="create"
        bpLimits={{ sbp: settings.restingSbpLimit, dbp: settings.restingDbpLimit }}
        previous={previous ? JSON.parse(JSON.stringify(previous)) : null}
      />
    </div>
  );
}
