// 이음PT 움직임평가/로드맵 카드 전용 로고 마크.

export function LogoMark({ variant = "light" }: { variant?: "light" | "dark" }) {
  const a = variant === "dark" ? "#F6F1E9" : "#2B3650";
  const b = "#B8875A";
  const c = variant === "dark" ? "#7A5C40" : "#E4D8C5";
  return (
    <svg width="120" height="32" viewBox="0 0 120 32" aria-hidden="true">
      <rect x={0} y={4} width={44} height={24} rx={12} fill={a} />
      <line x1={44} y1={16} x2={76} y2={16} stroke={b} strokeWidth={4} />
      <rect x={76} y={4} width={44} height={24} rx={12} fill={c} />
    </svg>
  );
}
