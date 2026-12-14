export type PainArea = {
  area: string;
  side?: "left" | "right" | "both";
  intensity: "caution" | "watch" | "avoid";
};

export type MenstrualPhase = "menstrual" | "follicular" | "ovulation" | "luteal";

export function getMenstrualPhase(lastStartDate: string, cycleLength: number, periodLength: number): MenstrualPhase {
  const start = new Date(lastStartDate);
  const today = new Date();
  const daysSinceStart = Math.floor((today.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  const dayInCycle = ((daysSinceStart % cycleLength) + cycleLength) % cycleLength;

  if (dayInCycle < periodLength) return "menstrual";
  if (dayInCycle < 13) return "follicular";
  if (dayInCycle < 16) return "ovulation";
  return "luteal";
}

export const PHASE_LABELS: Record<MenstrualPhase, string> = {
  menstrual: "생리기",
  follicular: "여포기",
  ovulation: "배란기",
  luteal: "황체기",
};

export const PHASE_COLORS: Record<MenstrualPhase, string> = {
  menstrual: "bg-rose-100 text-rose-700",
  follicular: "bg-emerald-100 text-emerald-700",
  ovulation: "bg-violet-100 text-violet-700",
  luteal: "bg-amber-100 text-amber-700",
};

export const PHASE_GUIDE: Record<MenstrualPhase, { title: string; tips: string[] }> = {
  menstrual: {
    title: "생리기 (1~5일)",
    tips: ["저강도 운동 권장", "스트레칭·요가 중심", "무거운 중량 피하기", "충분한 수분 섭취"],
  },
  follicular: {
    title: "여포기 (6~13일)",
    tips: ["근력 운동 강도 높이기 가능", "새로운 운동 도전에 적합", "지구력 향상 훈련", "에너지 레벨 상승"],
  },
  ovulation: {
    title: "배란기 (14~16일)",
    tips: ["최고 컨디션 시기", "최대 중량 도전 적합", "고강도 인터벌 훈련", "PR 도전 최적 시기"],
  },
  luteal: {
    title: "황체기 (17~28일)",
    tips: ["중강도 유지", "무거운 중량 주의", "체온 상승으로 수분 보충", "회복·유지 위주 트레이닝"],
  },
};

export const EXERCISE_LEVEL_LABELS: Record<string, string> = {
  none: "운동 경험 없음",
  beginner: "초보 (1년 미만)",
  intermediate: "중급 (1~3년)",
  advanced: "상급 (3년 이상)",
};

export const PAIN_INTENSITY_LABELS: Record<string, string> = {
  caution: "주의",
  watch: "관찰",
  avoid: "금지",
};

export const PAIN_INTENSITY_COLORS: Record<string, string> = {
  caution: "bg-yellow-100 text-yellow-700 border-yellow-300",
  watch: "bg-orange-100 text-orange-700 border-orange-300",
  avoid: "bg-red-100 text-red-700 border-red-300",
};

export const BODY_AREAS = [
  "목", "어깨(좌)", "어깨(우)", "팔꿈치(좌)", "팔꿈치(우)",
  "손목(좌)", "손목(우)", "흉추", "요추", "고관절(좌)", "고관절(우)",
  "무릎(좌)", "무릎(우)", "발목(좌)", "발목(우)", "기타",
];

export type BodyPart = "lower" | "back" | "chest" | "shoulder" | "arm" | "core" | "full" | "functional";

export const BODY_PART_ORDER: BodyPart[] = ["lower", "back", "chest", "shoulder", "arm", "core", "full", "functional"];

export const BODY_PART_LABELS: Record<BodyPart, string> = {
  lower: "하체",
  back: "등",
  chest: "가슴",
  shoulder: "어깨",
  arm: "팔",
  core: "코어",
  full: "전신",
  functional: "기능적",
};

export const COMMON_EXERCISES = [
  "스쿼트", "데드리프트", "벤치프레스", "오버헤드프레스", "바벨로우",
  "풀업", "친업", "딥스", "런지", "레그프레스", "레그컬", "레그익스텐션",
  "케이블로우", "랫풀다운", "페이스풀", "사이드레터럴레이즈", "버드독",
  "플랭크", "힙쓰러스트", "글루트브릿지", "케틀벨스윙", "트레드밀", "사이클",
];

// 수업 녹음 전사본을 AI(/api/sessions/analyze)가 분석한 결과
export type SessionAnalysis = {
  exercises: {
    name: string;
    sets: number | null;
    reps: string | null;
    weight: number | null;
    unit: "kg" | "lbs";
    bodyParts: string[];
    isMain: boolean;
    memo: string | null;
  }[];
  // 대화에서 나온 구체적인 내용 (통증 호소, 컨디션, 회원이 한 말, 자세 교정, 다음 계획 등)
  keyPoints: string[];
  // 회원 특이사항을 챙기고 PT 만족도를 높이기 위한 트레이너용 제안 (최대 2개)
  suggestions: string[];
  workoutFeedback: string | null;
  lifestyleFeedback: string | null;
};

// 이음PT 움직임평가 & 12주 운동 로드맵 (신규 회원 등록 시 작성 후 이미지로 추출)
export type AssessmentStatus = "good" | "mid" | "care";

export const ASSESSMENT_STATUS_LABELS: Record<AssessmentStatus, string> = {
  good: "잘 되고 있어요",
  mid: "조금 더 연습",
  care: "함께 관리",
};

export const ASSESSMENT_STATUS_ORDER: AssessmentStatus[] = ["good", "mid", "care"];

// 이음PT 템플릿 고정 6항목 (이름은 고정, 코멘트/상태만 회원별로 작성)
export const MOVEMENT_ASSESSMENT_ITEM_NAMES = [
  "서 있는 자세",
  "스쿼트 (앉았다 일어나기)",
  "엉덩이 접기 (힙힌지)",
  "한 발 서기 (균형)",
  "팔 들어 올리기 (어깨)",
  "몸통 버티기 (코어)",
] as const;

export type MovementAssessmentItem = {
  name: string;
  comment: string;
  status: AssessmentStatus;
};

export type RoadmapStage = {
  title: string;
  description: string;
  tags: string[];
};

// 로드맵 3단계의 주차/단계명은 템플릿 고정값
export const ROADMAP_STAGE_META = [
  { phase: "1단계", weekRange: "1~4주" },
  { phase: "2단계", weekRange: "5~8주" },
  { phase: "3단계", weekRange: "9~12주" },
] as const;

export function emptyMovementAssessmentItems(): MovementAssessmentItem[] {
  return MOVEMENT_ASSESSMENT_ITEM_NAMES.map((name) => ({ name, comment: "", status: "mid" as AssessmentStatus }));
}

export function emptyRoadmapStages(): RoadmapStage[] {
  return ROADMAP_STAGE_META.map(() => ({ title: "", description: "", tags: [] }));
}
