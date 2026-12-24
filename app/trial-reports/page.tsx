export const dynamic = "force-dynamic";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { prisma } from "@/lib/prisma";

export default async function TrialReportsPage() {
  const reports = await prisma.trialReport.findMany({
    orderBy: [{ date: "desc" }, { id: "desc" }],
    select: { id: true, name: true, date: true },
  });

  return (
    <div className="max-w-2xl mx-auto px-5 pt-8 pb-28 lg:pb-10">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-[28px] leading-snug font-bold text-gray-900">체험 리포트</h1>
          <p className="text-sm text-gray-400">회원 등록 없이 이름만으로 작성해요</p>
        </div>
        <Link href="/trial-reports/new" className="press h-11 px-2 -mr-2 flex items-center text-[17px] font-semibold text-indigo-600">
          작성
        </Link>
      </header>

      {reports.length === 0 ? (
        <div className="py-20 text-center space-y-3">
          <p className="text-[17px] text-gray-700">아직 작성한 체험 리포트가 없어요</p>
          <Link href="/trial-reports/new" className="inline-block text-[15px] font-semibold text-indigo-600">첫 리포트 작성하기</Link>
        </div>
      ) : (
        <ul className="mt-6 divide-y divide-gray-100">
          {reports.map((r) => (
            <li key={r.id}>
              <Link href={`/trial-reports/${r.id}/edit`} className="press flex items-center justify-between py-4">
                <div>
                  <p className="text-[17px] font-semibold text-gray-900">{r.name}님</p>
                  <p className="text-sm text-gray-400">{r.date} 체험</p>
                </div>
                <ChevronRight size={20} className="text-gray-300" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
