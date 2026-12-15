import { prisma } from "./prisma";
import { DEFAULT_ALERT_SETTINGS } from "./alertRules";

// 싱글톤 설정 row(id=1). 없으면 기본값으로 생성해서 돌려준다
export async function getSettings() {
  const existing = await prisma.settings.findUnique({ where: { id: 1 } });
  if (existing) return existing;
  return prisma.settings.create({
    data: {
      id: 1,
      restingSbpLimit: 140,
      restingDbpLimit: 90,
      ...DEFAULT_ALERT_SETTINGS,
    },
  });
}

export type UpdateSettingsInput = Partial<{
  restingSbpLimit: number;
  restingDbpLimit: number;
  alertNoShowDays: number;
  alertSilenceDays: number;
  alertAttendanceWindowDays: number;
  alertAttendanceRate: number;
  alertPainNrsThreshold: number;
  alertPainJump: number;
  alertPainWindowDays: number;
  alertPainCount: number;
  alertRemainingSessions: number;
  alertAssessmentDueDays: number;
  alertNoExerciseWeeks: number;
  alertNoWeightDays: number;
  alertExpirySoonDays: number;
}>;

export async function updateSettings(data: UpdateSettingsInput) {
  await getSettings(); // 없으면 먼저 기본값으로 생성
  return prisma.settings.update({ where: { id: 1 }, data });
}
