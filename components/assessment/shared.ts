// 이음PT 카드 공통 상수. 본문 서체는 앱 전역에서 이미 쓰는 Pretendard를 그대로 쓰고,
// 헤드라인 서체(Black Han Sans)만 카드 전용으로 구글 폰트에서 불러온다 (AssessmentExportModal에서 로드).
export const CARD_FONT_FAMILY = "Pretendard, 'Pretendard Variable', 'Noto Sans KR', system-ui, sans-serif";
export const DISPLAY_FONT_FAMILY = "'Black Han Sans', Pretendard, sans-serif";
export const CARD_FONT_LINK =
  "https://fonts.googleapis.com/css2?family=Black+Han+Sans&display=swap";

export const STATUS_DOT_COLOR: Record<string, string> = {
  good: "#2B3650",
  mid: "#B8875A",
  care: "#FFFFFF",
};

// 텍스트 길이에 상관없이 카드 박스 밖으로 넘치지 않도록 모든 본문 텍스트에 공통 적용
export const wordWrap: React.CSSProperties = {
  overflowWrap: "break-word",
  wordBreak: "keep-all",
  whiteSpace: "pre-wrap",
};
