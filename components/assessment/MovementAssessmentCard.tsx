import { forwardRef } from "react";
import { ASSESSMENT_STATUS_ORDER, type MovementAssessmentItem } from "@/lib/types";
import { AssessmentItemIcon, LogoMark } from "./icons";
import { StatusChip } from "./StatusChip";
import { CARD_FONT_FAMILY, DISPLAY_FONT_FAMILY, STATUS_DOT_COLOR, STATUS_ICON_BG } from "./shared";

type Props = {
  clientName: string;
  date: string;
  items: MovementAssessmentItem[];
  strengths: string[];
  priorities: string[];
};

const wordWrap: React.CSSProperties = { overflowWrap: "break-word", wordBreak: "keep-all" };

function pill(extra?: React.CSSProperties): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    height: 48,
    padding: "0 22px",
    borderRadius: 999,
    fontSize: 22,
    fontWeight: 500,
    whiteSpace: "nowrap",
    boxSizing: "border-box",
    background: "#E4D8C5",
    color: "#2B3650",
    ...extra,
  };
}

const MovementAssessmentCard = forwardRef<HTMLDivElement, Props>(function MovementAssessmentCard(
  { clientName, date, items, strengths, priorities },
  ref
) {
  return (
    <div
      ref={ref}
      style={{
        width: 1080,
        minHeight: 2160,
        boxSizing: "border-box",
        padding: "80px 72px 72px",
        background: "#F6F1E9",
        fontFamily: CARD_FONT_FAMILY,
        color: "#3A3F4B",
        display: "flex",
        flexDirection: "column",
        gap: 40,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <p style={{ margin: 0, fontSize: 26, fontWeight: 600, color: "#7A5C40", letterSpacing: 1 }}>이음PT 운동 스튜디오</p>
          <LogoMark />
        </div>
        <p style={{ margin: "20px 0 0", fontSize: 36, fontWeight: 600, color: "#3A3F4B", ...wordWrap }}>{clientName} 회원님</p>
        <h1 style={{ margin: 0, fontFamily: DISPLAY_FONT_FAMILY, fontSize: 72, lineHeight: "92px", fontWeight: 400, color: "#2B3650", letterSpacing: -1 }}>
          움직임 평가 결과
        </h1>
        <div style={{ display: "flex", gap: 12, marginTop: 12 }}>
          <span style={pill({ fontWeight: 500 })}>평가일 {date}</span>
          <span style={pill({ fontWeight: 500 })}>담당 이순재 코치</span>
        </div>
      </div>

      <div style={{ background: "#E4D8C5", borderRadius: 12, padding: "30px 36px" }}>
        <p style={{ margin: 0, fontSize: 30, lineHeight: "46px", color: "#2B3650", ...wordWrap }}>
          <b>몸은 쓰는 대로 적응해요.</b> 오늘 결과는 지금 몸이 적응해 있는 모습일 뿐이에요. 다시 쓰면 다시 좋아집니다.
        </p>
      </div>

      <div style={{ background: "#FFFFFF", borderRadius: 12, border: "2px solid #D9CDB9", overflow: "hidden" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "28px 36px", flexWrap: "wrap", gap: 12 }}>
          <p style={{ margin: 0, fontSize: 30, fontWeight: 700, color: "#2B3650" }}>항목별 결과</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {ASSESSMENT_STATUS_ORDER.map((s) => (
              <StatusChip key={s} status={s} compact />
            ))}
          </div>
        </div>

        {items.map((item, i) => (
          <div
            key={i}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 28,
              padding: "24px 36px",
              borderTop: "2px solid #E9E0D2",
              borderLeft: `6px solid ${STATUS_DOT_COLOR[item.status]}`,
            }}
          >
            <div style={{ flex: "none", width: 76, height: 76, borderRadius: 999, background: STATUS_ICON_BG[item.status], display: "flex", alignItems: "center", justifyContent: "center", boxSizing: "border-box", border: item.status === "care" ? "2px solid #B8875A" : "none" }}>
              <AssessmentItemIcon index={i} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ margin: 0, fontSize: 32, lineHeight: "42px", fontWeight: 600, color: "#2B3650", ...wordWrap }}>{item.name}</p>
              <p style={{ margin: "4px 0 0", fontSize: 26, lineHeight: "38px", color: "#3A3F4B", ...wordWrap }}>{item.comment}</p>
            </div>
            <StatusChip status={item.status} />
          </div>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 24 }}>
        <div style={{ background: "#FFFFFF", border: "2px solid #D9CDB9", borderRadius: 12, padding: 32, display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
          <p style={{ margin: 0, fontSize: 24, fontWeight: 600, color: "#7A5C40" }}>이미 잘하고 계신 점</p>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {strengths.map((s, i) => (
              <p key={i} style={{ margin: 0, fontSize: 28, lineHeight: "40px", color: "#3A3F4B", ...wordWrap }}>· {s}</p>
            ))}
          </div>
        </div>
        <div style={{ background: "#FFFFFF", border: "2px solid #D9CDB9", borderRadius: 12, padding: 32, display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
          <p style={{ margin: 0, fontSize: 24, fontWeight: 600, color: "#7A5C40" }}>먼저 함께 할 것</p>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {priorities.map((s, i) => (
              <p key={i} style={{ margin: 0, fontSize: 28, lineHeight: "40px", color: "#3A3F4B", ...wordWrap }}>· {s}</p>
            ))}
          </div>
        </div>
      </div>

      <p style={{ margin: "auto 0 0", fontSize: 22, lineHeight: "34px", color: "#626670" }}>
        ※ 운동 계획을 세우기 위한 움직임 관찰이며, 의학적 진단이 아닙니다. 통증이 계속되면 진료를 먼저 받아보시길 권해드려요.
      </p>
    </div>
  );
});

export default MovementAssessmentCard;
