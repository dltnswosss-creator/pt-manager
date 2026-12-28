import { redirect } from "next/navigation";

// 2026-12-28: 회원 평가는 체험 리포트와 같은 도구로 통일됐다
export default async function NewAssessmentRedirect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/trial-reports/new?clientId=${id}`);
}
