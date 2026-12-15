export const dynamic = "force-dynamic";

import { getSettings } from "@/lib/settings";
import SettingsForm from "@/components/settings/SettingsForm";

export default async function SettingsPage() {
  const settings = await getSettings();
  return (
    <div className="max-w-2xl mx-auto px-5 pt-8 pb-28 lg:pb-10">
      <header className="space-y-1 mb-6">
        <h1 className="text-[28px] leading-snug font-bold text-gray-900">설정</h1>
        <p className="text-[13px] text-gray-500">알림 임계값과 혈압 기준값을 바꿀 수 있어요.</p>
      </header>
      <SettingsForm initial={JSON.parse(JSON.stringify(settings))} />
    </div>
  );
}
