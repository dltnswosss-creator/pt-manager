import { forwardRef } from "react";
import { ASSESSMENT_STATUS_ORDER, type MovementAssessmentItem } from "@/lib/types";
import { NavyHeader } from "./NavyHeader";
import { StatusChip } from "./StatusChip";
import { CARD_FONT_FAMILY, DISPLAY_FONT_FAMILY, STATUS_DOT_COLOR, wordWrap } from "./shared";

type Props = {
  clientName: string;
  date: string;
  items: MovementAssessmentItem[];
  strengths: string[];
  priorities: string[];
};

function infoPill(): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    height: 44,
    padding: "0 20px",
    borderRadius: 999,
    fontSize: 20,
    fontWeight: 500,
    whiteSpace: "nowrap",
    boxSizing: "border-box",
    border: "1px solid #4A5578",
    color: "#E4D8C5",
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
        background: "#F6F1E9",
        fontFamily: CARD_FONT_FAMILY,
        color: "#3A3F4B",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <NavyHeader clientName={clientName} title="움직임 평가 결과">
        <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
          <span style={infoPill()}>평가일 {date}</span>
          <span style={infoPill()}>담당 이순재 트레이너</span>
        </div>
      </NavyHeader>

      <div style={{ padding: "56px 72px 72px", display: "flex", flexDirection: "column", gap: 40, flex: 1 }}>
        <div style={{ background: "#E4D8C5", borderRadius: 12, padding: "30px 36px" }}>
          <p style={{ margin: 0, fontSize: 30, lineHeight: "46px", color: "#2B3650", ...wordWrap }}>
            <b>몸은 쓰는 대로 적응해요.</b> 오늘 결과는 지금 몸이 적응해 있는 모습일 뿐이에요. 다시 쓰면 다시 좋아집니다.
          </p>
        </div>

        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 20 }}>
            <p style={{ margin: 0, fontSize: 34, fontWeight: 700, color: "#2B3650" }}>항목별 결과</p>
            <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
              {ASSESSMENT_STATUS_ORDER.map((s) => (
                <StatusChip key={s} status={s} compact />
              ))}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column" }}>
            {items.map((item, i) => (
              <div
                key={i}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 28,
                  padding: "28px 8px",
                  borderTop: i === 0 ? "none" : "2px solid #D9CDB9",
                  borderLeft: `6px solid ${STATUS_DOT_COLOR[item.status]}`,
                  paddingLeft: 28,
                }}
              >
                <span style={{ flex: "none", fontFamily: DISPLAY_FONT_FAMILY, fontWeight: 400, fontSize: 40, lineHeight: "42px", color: "#B8875A", width: 72 }}>
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ margin: 0, fontSize: 32, lineHeight: "42px", fontWeight: 700, color: "#2B3650", ...wordWrap }}>{item.name}</p>
                  <p style={{ margin: "6px 0 0", fontSize: 26, lineHeight: "38px", color: "#3A3F4B", ...wordWrap }}>{item.comment}</p>
                  <div style={{ marginTop: 12 }}>
                    <StatusChip status={item.status} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 24 }}>
          <div style={{ background: "#FFFFFF", borderRadius: 12, padding: 32, display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: 24, fontWeight: 700, color: "#2B3650" }}>이미 잘하고 계신 점</p>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {strengths.map((s, i) => (
                <p key={i} style={{ margin: 0, fontSize: 28, lineHeight: "40px", color: "#3A3F4B", ...wordWrap }}>· {s}</p>
              ))}
            </div>
          </div>
          <div style={{ background: "#2B3650", borderRadius: 12, padding: 32, display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: 24, fontWeight: 700, color: "#E4D8C5" }}>먼저 함께 할 것</p>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {priorities.map((s, i) => (
                <p key={i} style={{ margin: 0, fontSize: 28, lineHeight: "40px", color: "#F6F1E9", ...wordWrap }}>· {s}</p>
              ))}
            </div>
          </div>
        </div>

        <p style={{ margin: "auto 0 0", fontSize: 22, lineHeight: "34px", color: "#626670" }}>
          ※ 운동 계획을 세우기 위한 움직임 관찰이며, 의학적 진단이 아닙니다. 통증이 계속되면 진료를 먼저 받아보시길 권해드려요.
        </p>
      </div>
    </div>
  );
});

export default MovementAssessmentCard;
