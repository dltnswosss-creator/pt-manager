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
  "스트레칭", "폼롤러", "워밍업", "쿨다운",
];

// 이 키워드를 포함하면 '본운동'이 아닌 보조 활동(스트레칭·마사지·웜업 등)으로 보고
// isMain을 자동으로 false 처리한다 — /api/sessions/analyze의 AI 분류 기준과 동일한 경계를 수동 입력에도 적용
const NON_MAIN_EXERCISE_KEYWORDS = [
  "스트레칭", "폼롤러", "폼롤링", "워밍업", "웜업", "쿨다운", "마사지건", "모빌리티",
];

export function isLikelyNonMainExercise(name: string): boolean {
  const n = name.trim();
  if (!n) return false;
  return NON_MAIN_EXERCISE_KEYWORDS.some((k) => n.includes(k));
}

// 수업 녹음 전사본을 AI(/api/sessions/analyze)가 분석한 결과
export type SessionAnalysis = {
  exercises: {
    name: string;
    sets: number | null;
    reps: string | null;
    weight: number | null;
    setWeights?: string | null; // 세트마다 중량이 다를 때만 "20/25/25"
    unit: "kg" | "lbs";
    bodyParts: string[];
    isMain: boolean;
    memo: string | null;
    // 코드 검증에서 걸린 확인 필요 사항 (중량·횟수 뒤바뀜 의심, 지난 기록과 큰 차이 등). 저장되지 않고 화면에서만 쓴다
    warnings?: string[];
    // 이 운동 기록의 근거가 된 전사본 문장 (확인용)
    evidence?: string[];
    // 중량↔횟수를 바꾸면 맞을 것 같을 때 true (한 번에 바꾸기 버튼)
    swapSuggested?: boolean;
    // 알려진 운동 이름과 다를 때 가장 비슷한 이름 (한 번에 바꾸기 버튼)
    nameSuggestion?: string | null;
  }[];
  // 오늘 수업 종합 피드백 (회원에게 공유)
  sessionFeedback: string | null;
  // 회원과 함께 나눈 대화 중 회원에게 공유돼도 괜찮은 내용 (회원에게 공유)
  conversation: string[];
  // 트레이너가 기억해두면 좋을 대화 내용: 컨디션, 운동하며 느낀 점, 통증, 사생활 얘기 등 (트레이너 전용)
  rememberNotes: string[];
  // 회원 특이사항을 챙기고 PT 만족도를 높이기 위한 트레이너용 제안 (최대 2개)
  suggestions: string[];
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
  return ROADMAP_STAGE_META.map(() => ({ title: "", description: "" }));
}

// ===== 측정·알림 기능 =====

export type ClientStatus = "active" | "on_hold" | "ended";
export const CLIENT_STATUS_LABELS: Record<ClientStatus, string> = {
  active: "활동 중",
  on_hold: "홀딩",
  ended: "종료",
};

export const DOMINANT_HAND_LABELS: Record<string, string> = { left: "왼손", right: "오른손" };

export type PushupVariant = "standard" | "knee" | "box" | "wall";
export const PUSHUP_VARIANT_LABELS: Record<PushupVariant, string> = {
  standard: "정자세",
  knee: "무릎",
  box: "박스(손 받침)",
  wall: "벽 푸쉬업",
};

export type WallSitLevel = "1_shallow" | "2_mid" | "3_90deg";
export const WALL_SIT_LEVEL_LABELS: Record<WallSitLevel, string> = {
  "1_shallow": "1단계 (얕은 각도)",
  "2_mid": "2단계 (중간 각도)",
  "3_90deg": "3단계 (90도)",
};

export type CardioMode = "treadmill" | "stepbox";
export const CARDIO_MODE_LABELS: Record<CardioMode, string> = {
  treadmill: "트레드밀 (Ebbeling)",
  stepbox: "스텝박스",
};

export type ConsentType = "personal_info" | "sensitive_health" | "marketing_photo" | "anonymous_stats";
export const CONSENT_TYPE_LABELS: Record<ConsentType, string> = {
  personal_info: "개인정보 수집·이용",
  sensitive_health: "건강정보(민감정보) 수집·이용",
  marketing_photo: "홍보용 사진·영상 활용",
  anonymous_stats: "익명 통계 활용",
};

export type CancelReason = "work" | "pain" | "condition" | "other";
export const CANCEL_REASON_LABELS: Record<CancelReason, string> = {
  work: "업무/일정",
  pain: "통증",
  condition: "컨디션 난조",
  other: "기타",
};

export type AlertCode = "A01" | "A02" | "A03" | "A04" | "A05" | "A06" | "A07" | "A08" | "A09" | "A10";
export type AlertLevel = "info" | "caution" | "warning";
export type AlertStatus = "open" | "done" | "snoozed" | "dismissed";

export const ALERT_LEVEL_LABELS: Record<AlertLevel, string> = { info: "안내", caution: "주의", warning: "경고" };
export const ALERT_LEVEL_COLORS: Record<AlertLevel, string> = {
  info: "bg-sky-50 text-sky-700 border-sky-200",
  caution: "bg-amber-50 text-amber-700 border-amber-200",
  warning: "bg-rose-50 text-rose-700 border-rose-200",
};
export const ALERT_STATUS_LABELS: Record<AlertStatus, string> = {
  open: "처리 전",
  done: "연락 완료",
  snoozed: "나중에",
  dismissed: "해당 없음",
};

export const DAILY_WEIGHT_SOURCE_LABELS: Record<string, string> = { manual: "직접 입력", kakao: "카카오" };

export const BP_UNSAFE_MESSAGE = "안정 시 혈압이 기준값보다 높아요. 쉬었다가 다시 측정해 주세요.";
export const BP_UNSAFE_RETEST_MESSAGE = "재측정에서도 높게 나왔어요. 오늘은 심폐 검사를 진행하지 마세요.";

// 악력 z-점수·등급(Grade) 표시 라벨 — FitnessTestForm, FitnessTrendSection 공용
export const GRIP_Z_LABEL_KO: Record<string, string> = {
  above_peer_avg: "또래 평균 이상",
  near_avg: "평균 근처",
  needs_improvement: "키워야 할 근력",
  no_reference: "참고 기준 없음",
};

export const GRADE_LABEL_KO: Record<string, string> = {
  g1: "1등급 (또래 상위 30%)",
  g2: "2등급 (또래 중간 이상)",
  g3: "3등급 (또래 하위 30%는 벗어남)",
  below_grade3: "키워야 할 체력",
};
