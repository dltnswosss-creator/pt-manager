// 이음PT 카드 공통 색상/서체 상수. 폰트는 앱 전역에서 이미 쓰는 Pretendard Variable 그대로 쓰고
// (별도 구글 폰트 로드 없음), 굵기(font-weight)만 올려서 임팩트를 준다.
export const CARD_FONT_FAMILY = "Pretendard, 'Pretendard Variable', 'Noto Sans KR', system-ui, sans-serif";

// 실제 브랜드 컬러 (간판 기준): 브라운 + 화이트 + 베이지
export const BROWN = "#572605";
export const BEIGE = "#F3E9E0";
export const INK = "#2B2420";
export const MUTED = "#8C8279";

export const CARD_SHADOW = "0 4px 20px rgba(87, 38, 5, 0.08)";

// 텍스트 길이에 상관없이 카드 박스 밖으로 넘치지 않도록 모든 본문 텍스트에 공통 적용
export const wordWrap: React.CSSProperties = {
  overflowWrap: "break-word",
  wordBreak: "keep-all",
  whiteSpace: "pre-wrap",
};
