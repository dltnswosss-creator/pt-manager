// 이음PT 움직임평가/로드맵 카드 전용 아이콘. 원본 캔버스 템플릿의 SVG를 그대로 옮김.

function Svg({ children }: { children: React.ReactNode }) {
  return (
    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#B8875A" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

const ITEM_ICON_PATHS: React.ReactNode[] = [
  <>
    <circle cx={12} cy={4} r={2} />
    <path d="M12 7v8M8 10h8M12 15l-3 6M12 15l3 6" />
  </>,
  <>
    <circle cx={13} cy={4} r={2} />
    <path d="M13 7l-2 6h5l1 7M11 13l-4 2-1 5M9 9h6" />
  </>,
  <>
    <circle cx={5} cy={7} r={2} />
    <path d="M7 8l7 3v9M14 11l2 9M9 10l-1 5" />
  </>,
  <>
    <circle cx={12} cy={4} r={2} />
    <path d="M12 7v8l-1 6M7 10h10M12 15l4 1" />
  </>,
  <>
    <circle cx={12} cy={8} r={2} />
    <path d="M12 11v10M12 11l-5-8M12 11l5-8" />
  </>,
  <>
    <circle cx={4} cy={12} r={2} />
    <path d="M7 13h12M19 13v5M9 13v5M3 18h18" />
  </>,
];

export function AssessmentItemIcon({ index }: { index: number }) {
  return <Svg>{ITEM_ICON_PATHS[index % ITEM_ICON_PATHS.length]}</Svg>;
}

const HOW_ICON_PATHS: React.ReactNode[] = [
  <>
    <rect x={3} y={5} width={18} height={16} rx={2} />
    <path d="M3 10h18M8 3v4M16 3v4" />
  </>,
  <>
    <path d="M3 11l9-7 9 7M5 10v10h14V10" />
  </>,
  <>
    <path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4" />
    <path d="M12 8v4l3 2" />
  </>,
];

export function HowItWorksIcon({ index }: { index: number }) {
  return <Svg>{HOW_ICON_PATHS[index % HOW_ICON_PATHS.length]}</Svg>;
}

export function LogoMark() {
  return (
    <svg width="120" height="32" viewBox="0 0 120 32" aria-hidden="true">
      <rect x={0} y={4} width={44} height={24} rx={12} fill="#2B3650" />
      <line x1={44} y1={16} x2={76} y2={16} stroke="#B8875A" strokeWidth={4} />
      <rect x={76} y={4} width={44} height={24} rx={12} fill="#E4D8C5" />
    </svg>
  );
}
