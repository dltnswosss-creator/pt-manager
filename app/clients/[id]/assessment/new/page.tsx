import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import AssessmentForm from "@/components/assessment/AssessmentForm";

export default async function NewAssessmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const client = await prisma.client.findUnique({ where: { id: Number(id) } });
  if (!client) notFound();
  return <AssessmentForm clientId={client.id} clientName={client.name} mode="create" />;
}
