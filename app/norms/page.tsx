import NormsTables from "@/components/norms/NormsTables";

export default function NormsPage() {
  return (
    <div className="max-w-2xl mx-auto px-5 pt-8 pb-28 lg:pb-10">
      <header className="space-y-1">
        <h1 className="text-[28px] leading-snug font-bold text-gray-900">측정 기준표</h1>
        <p className="text-[13px] text-gray-500">
          회원 측정·알림 기능에 쓰는 또래 평균·등급 기준치입니다. 출처는 각 표 아래에 표기되어 있습니다.
        </p>
      </header>
      <div className="mt-6">
        <NormsTables />
      </div>
    </div>
  );
}
