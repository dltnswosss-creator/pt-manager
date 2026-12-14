import { ASSESSMENT_STATUS_LABELS, type AssessmentStatus } from "@/lib/types";
import { BEIGE, BROWN, CARD_SHADOW, INK, MUTED } from "./shared";

export function LogoBadge() {
  return (
    <div style={{ width: 44, height: 44, borderRadius: 999, background: BROWN, display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>
      <span style={{ color: "#FFFFFF", fontWeight: 800, fontSize: 15, letterSpacing: -0.5 }}>이음</span>
    </div>
  );
}

export function NumberBadge({ n, size = 48 }: { n: number; size?: number }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: 999,
        background: BROWN,
        color: "#FFFFFF",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontWeight: 800,
        fontSize: Math.round(size * 0.4),
        flex: "none",
      }}
    >
      {String(n).padStart(2, "0")}
    </div>
  );
}

const STATUS_PILL_STYLE: Record<AssessmentStatus, React.CSSProperties> = {
  good: { background: BROWN, color: "#FFFFFF" },
  mid: { background: BEIGE, color: BROWN },
  care: { background: "#FFFFFF", color: BROWN, border: `2px solid ${BROWN}` },
};

export function StatusPill({ status, compact }: { status: AssessmentStatus; compact?: boolean }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        height: compact ? 36 : 46,
        padding: compact ? "0 16px" : "0 20px",
        borderRadius: 999,
        fontWeight: 700,
        fontSize: compact ? 17 : 20,
        whiteSpace: "nowrap",
        boxSizing: "border-box",
        flex: "none",
        ...STATUS_PILL_STYLE[status],
      }}
    >
      {ASSESSMENT_STATUS_LABELS[status]}
    </span>
  );
}

export function Card({ style, children }: { style?: React.CSSProperties; children: React.ReactNode }) {
  return (
    <div
      style={{
        background: "#FFFFFF",
        borderRadius: 24,
        boxShadow: CARD_SHADOW,
        padding: 36,
        boxSizing: "border-box",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

type HeaderProps = { clientName: string; title: string; children?: React.ReactNode };

export function CardHeader({ clientName, title, children }: HeaderProps) {
  return (
    <div style={{ padding: "64px 64px 0", display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <LogoBadge />
        <span style={{ fontSize: 22, fontWeight: 700, color: BROWN, letterSpacing: 0.5 }}>이음PT 운동 스튜디오</span>
      </div>
      <p style={{ margin: "24px 0 0", fontSize: 30, fontWeight: 600, color: MUTED, overflowWrap: "break-word" }}>{clientName} 회원님</p>
      <h1
        style={{
          margin: 0,
          fontWeight: 900,
          fontSize: 72,
          lineHeight: "86px",
          color: INK,
          letterSpacing: -1.5,
          overflowWrap: "break-word",
          wordBreak: "keep-all",
        }}
      >
        {title}
      </h1>
      {children}
    </div>
  );
}
