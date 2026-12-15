import { getSettings } from "@/lib/settings";
import { recomputeAlerts } from "@/lib/alertSync";
import { seoulNow } from "@/lib/utils";

// 대시보드의 "다시 계산" 버튼(POST)과 Vercel Cron(매일 07:00 Asia/Seoul, GET)이 공유하는 엔드포인트
async function run() {
  const settings = await getSettings();
  const today = seoulNow().date;
  const result = await recomputeAlerts(today, settings);
  return Response.json({ today, ...result });
}

export async function POST() {
  return run();
}

export async function GET() {
  return run();
}
