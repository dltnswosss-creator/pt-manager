export const dynamic = "force-dynamic";

import { prisma } from "@/lib/prisma";
import Link from "next/link";
import { cn } from "@/lib/utils";
import AlertList from "@/components/alerts/AlertList";

const LEVEL_ORDER: Record<string, number> = { warning: 0, caution: 1, info: 2 };

const TABS = [
  { key: "open", label: "처리 전" },
  { key: "snoozed", label: "보류" },
  { key: "done,dismissed", label: "처리됨" },
];

export default async function AlertsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const activeStatus = status ?? "open";
  const statuses = activeStatus.split(",");

  const alerts = await prisma.alert.findMany({
    where: { status: { in: statuses } },
    include: { client: { select: { id: true, name: true } } },
    orderBy: { createdAt: "desc" },
  });
  alerts.sort((a, b) => (LEVEL_ORDER[a.level] ?? 9) - (LEVEL_ORDER[b.level] ?? 9));

  return (
    <div className="max-w-2xl mx-auto px-5 pt-8 pb-28 lg:pb-10">
      <header className="space-y-1">
        <h1 className="text-[28px] leading-snug font-bold text-gray-900">알림</h1>
        <p className="text-[13px] text-gray-500">매일 오전 자동으로 다시 계산돼요.</p>
      </header>

      <div className="flex gap-2 mt-5 mb-4">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/alerts?status=${t.key}`}
            className={cn(
              "px-3 py-1.5 rounded-full text-xs font-semibold transition-colors",
              activeStatus === t.key ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-500"
            )}
          >
            {t.label}
          </Link>
        ))}
      </div>

      <AlertList alerts={JSON.parse(JSON.stringify(alerts))} />
    </div>
  );
}
