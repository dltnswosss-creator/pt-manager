import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import ClientDetail from "@/components/ClientDetail";
import { usedSessionsOf } from "@/lib/packageUsage";
import { getSettings } from "@/lib/settings";
import { seoulNow } from "@/lib/utils";

export default async function ClientDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const { tab } = await searchParams;
  const today = seoulNow().date;
  const settings = await getSettings();
  const client = await prisma.client.findUnique({
    where: { id: Number(id) },
    include: {
      menstrualCycle: true,
      sessions: {
        orderBy: { date: "desc" },
        include: { exercises: { orderBy: { order: "asc" } } },
      },
      inBodyRecords: {
        orderBy: { date: "asc" },
      },
      workoutPlans: {
        orderBy: { date: "desc" },
      },
      trialReports: {
        orderBy: [{ date: "desc" }, { id: "desc" }],
      },
      assessments: {
        orderBy: { date: "desc" },
      },
      packages: {
        orderBy: { startDate: "desc" },
      },
      consents: true,
      weeklySelfExercises: true,
      dailyWeights: true,
    },
  });
  if (!client) notFound();

  const packagesWithUsage = await Promise.all(
    client.packages.map(async (pkg) => ({
      ...pkg,
      usedSessions: await usedSessionsOf(client.id, pkg.startDate, today),
    }))
  );

  return (
    <ClientDetail
      client={JSON.parse(JSON.stringify({ ...client, packages: packagesWithUsage }))}
      bpLimits={{ sbp: settings.restingSbpLimit, dbp: settings.restingDbpLimit }}
      initialTab={tab}
    />
  );
}
