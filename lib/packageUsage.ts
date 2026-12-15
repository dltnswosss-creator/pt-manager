import { prisma } from "./prisma";

// 이용권 잔여 회차 = 총 회차 - (시작일 이후 completed 수업 수). SessionLog를 따로 두지 않고 Schedule을 그대로 쓴다.
export async function usedSessionsOf(clientId: number, startDate: string, asOfDate: string): Promise<number> {
  return prisma.schedule.count({
    where: { clientId, status: "completed", date: { gte: startDate, lte: asOfDate } },
  });
}

export async function remainingSessionsOf(
  clientId: number,
  pkg: { totalSessions: number; startDate: string },
  asOfDate: string
): Promise<number> {
  const used = await usedSessionsOf(clientId, pkg.startDate, asOfDate);
  return pkg.totalSessions - used;
}
