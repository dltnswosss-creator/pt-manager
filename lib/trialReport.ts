// 리포트 도구: 체험 수업 리포트(이름만으로 작성)와 회원 움직임 평가를 같은 양식으로 만든다 → A4 리포트 이미지로 공유
import type { FigureParams } from "@/components/trial-report/figures";
import { MOVEMENT_ASSESSMENT_ITEM_NAMES, type RoadmapStage } from "@/lib/types";

export type ReportKind = "trial" | "member";

export const REPORT_KIND_META: Record<ReportKind, { title: string; short: string; dateLabel: string; intro: string }> = {
  trial: {
    title: "체험 수업 리포트",
    short: "체험",
    dateLabel: "체험일",
    intro: "체험 수업에서 확인한 몸의 상태와 원인, 앞으로의 운동 방향을 정리했습니다.",
  },
  member: {
    title: "움직임 평가 리포트",
    short: "평가",
    dateLabel: "평가일",
    intro: "움직임 평가에서 확인한 몸의 상태와 원인, 앞으로의 운동 방향을 정리했습니다.",
  },
};

export function toReportKind(v: unknown): ReportKind {
  return v === "member" ? "member" : "trial";
}

// 회원 이름에 "님"이 이미 붙어 저장된 경우가 있어서 표시할 때 한 번만 붙인다
export function displayName(name: string): string {
  return name.trim().replace(/\s*님$/, "");
}

// clientId: 숫자면 그 회원에 연결, null이면 연결 해제, 그 외(없음)는 그대로
export function parseClientId(v: unknown): number | null | undefined {
  if (v === null) return null;
  if (typeof v === "number" && Number.isInteger(v) && v > 0) return v;
  return undefined;
}

export const BASIC_MOVEMENT_GROUP = "기본 움직임";

// 그림 + 설명 한 덩어리. "지금 몸의 상태"와 "예상되는 원인"에 같이 쓴다.
// auto=true 인 동안은 그림 값이 바뀔 때 제목/설명이 자동 문구로 갱신되고, 직접 고치면 false가 된다.
export type TrialFinding = {
  figure: string | null;
  params: FigureParams;
  title: string;
  description: string;
  auto: boolean;
};

// 부위별 소견 카드 (예: 왼쪽 고관절 / 굴곡 시 찝힘…) — body는 한 줄에 하나씩
export type TrialNote = { title: string; body: string };

// 평가지(이음PT 평가지 양식) 항목 — 회원마다 골라서 진행하고, 진행한 항목만 리포트에 나간다
export type TrialTestResult = "good" | "mid" | "bad" | "";
export type TrialTest = { group: string; name: string; result: TrialTestResult; note: string };

export const TEST_RESULT_LABELS: Record<Exclude<TrialTestResult, "">, { mark: string; label: string }> = {
  good: { mark: "○", label: "잘 돼요" },
  mid: { mark: "△", label: "다듬어요" },
  bad: { mark: "×", label: "불편해요" },
};
export const TEST_RESULT_ORDER = ["good", "mid", "bad"] as const;

export const CUSTOM_TEST_GROUP = "추가 평가";

export const TEST_CATALOG: { group: string; items: string[] }[] = [
  // 예전 회원 평가의 고정 6항목
  { group: BASIC_MOVEMENT_GROUP, items: [...MOVEMENT_ASSESSMENT_ITEM_NAMES] },
  { group: "움직임", items: ["오버헤드 스쿼트", "허리 굽히기", "허리 신전", "한 발 서기", "어깨 가동범위"] },
  { group: "허리", items: ["앞으로 숙이기", "뒤로 젖히기", "옆으로·돌리기 (좌·우)", "숨쉬기·배로 밀기", "백워드 락킹", "스쿼트"] },
  { group: "어깨", items: ["어깨 가동범위", "앞으로 들기", "옆으로 들기", "어깨 회전 (내·외회전)", "베어 자세 버티기"] },
  { group: "무릎", items: ["스쿼트", "월스쿼트", "한 발 스쿼트 (무릎 방향)", "한 발 서기 (초)", "SLR 테스트", "고관절 회전"] },
];

// 평가지 순서대로 정렬 (추가 평가는 맨 뒤, 추가한 순서 유지)
export function sortTests(tests: TrialTest[]): TrialTest[] {
  const rank = (t: TrialTest) => {
    const g = TEST_CATALOG.findIndex((c) => c.group === t.group);
    if (g < 0) return [TEST_CATALOG.length, 0];
    return [g, TEST_CATALOG[g].items.indexOf(t.name)];
  };
  return tests
    .map((t, i) => ({ t, i, r: rank(t) }))
    .sort((a, b) => a.r[0] - b.r[0] || a.r[1] - b.r[1] || a.i - b.i)
    .map((x) => x.t);
}

export type TrialReportContent = {
  tests: TrialTest[];
  strengths: string[]; // 이미 잘하고 계신 점 (비우면 리포트에 안 나옴)
  states: TrialFinding[];
  notes: TrialNote[];
  causes: TrialFinding[];
  priorities: string[];
  goal: string;
  stages: RoadmapStage[];
};

export function emptyTrialReportContent(): TrialReportContent {
  return {
    tests: [],
    strengths: [],
    states: [],
    notes: [
      { title: "", body: "" },
      { title: "", body: "" },
    ],
    causes: [],
    priorities: [],
    goal: "",
    stages: [
      { title: "", description: "" },
      { title: "", description: "" },
      { title: "", description: "" },
    ],
  };
}

// DB의 JSON을 안전하게 읽기 (필드가 빠져 있어도 기본값으로 채움)
export function normalizeTrialReportContent(raw: unknown): TrialReportContent {
  const base = emptyTrialReportContent();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Partial<TrialReportContent>;
  return {
    tests: Array.isArray(r.tests) ? r.tests : base.tests,
    strengths: Array.isArray(r.strengths) ? r.strengths.filter((x): x is string => typeof x === "string") : base.strengths,
    states: Array.isArray(r.states) ? r.states : base.states,
    notes: Array.isArray(r.notes) ? r.notes : base.notes,
    causes: Array.isArray(r.causes) ? r.causes : base.causes,
    priorities: Array.isArray(r.priorities) ? r.priorities : base.priorities,
    goal: typeof r.goal === "string" ? r.goal : "",
    stages: Array.isArray(r.stages) && r.stages.length === 3 ? r.stages : base.stages,
  };
}
