import { redirect } from "next/navigation";

// 2026-12-28: 예전 회원 평가는 리포트로 옮겨졌다 → 회원의 평가 탭에서 연다
export default async function EditAssessmentRedirect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/clients/${id}?tab=평가`);
}
