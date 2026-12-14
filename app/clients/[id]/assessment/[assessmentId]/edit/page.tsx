import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import AssessmentForm from "@/components/assessment/AssessmentForm";
import type { MovementAssessmentItem, RoadmapStage } from "@/lib/types";

export default async function EditAssessmentPage({ params }: { params: Promise<{ id: string; assessmentId: string }> }) {
  const { id, assessmentId } = await params;
  const [client, assessment] = await Promise.all([
    prisma.client.findUnique({ where: { id: Number(id) } }),
    prisma.movementAssessment.findUnique({ where: { id: Number(assessmentId) } }),
  ]);
  if (!client || !assessment || assessment.clientId !== client.id) notFound();

  return (
    <AssessmentForm
      clientId={client.id}
      clientName={client.name}
      mode="edit"
      assessmentId={assessment.id}
      initial={{
        date: assessment.date,
        items: assessment.items as unknown as MovementAssessmentItem[],
        strengths: assessment.strengths as unknown as string[],
        priorities: assessment.priorities as unknown as string[],
        goal: assessment.goal,
        stages: assessment.stages as unknown as RoadmapStage[],
      }}
    />
  );
}
