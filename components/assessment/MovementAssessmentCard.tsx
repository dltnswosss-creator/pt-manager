import { forwardRef } from "react";
import { ASSESSMENT_STATUS_ORDER, type MovementAssessmentItem } from "@/lib/types";
import { CardHeader, Card, NumberBadge, StatusPill } from "./parts";
import { BEIGE, BROWN, CARD_FONT_FAMILY, INK, MUTED, wordWrap } from "./shared";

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
    fontSize: 19,
    fontWeight: 600,
    whiteSpace: "nowrap",
    boxSizing: "border-box",
    background: BEIGE,
    color: BROWN,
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
        background: "#FFFFFF",
        fontFamily: CARD_FONT_FAMILY,
        color: INK,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <CardHeader clientName={clientName} title="움직임 평가 결과">
        <div style={{ display: "flex", gap: 10, marginTop: 20, flexWrap: "wrap" }}>
          <span style={infoPill()}>평가일 {date}</span>
          <span style={infoPill()}>담당 이순재 트레이너</span>
        </div>
      </CardHeader>

      <div style={{ padding: "48px 64px 72px", display: "flex", flexDirection: "column", gap: 36, flex: 1 }}>
        <Card style={{ background: BEIGE, boxShadow: "none" }}>
          <p style={{ margin: 0, fontSize: 29, lineHeight: "44px", color: BROWN, ...wordWrap }}>
            <b>몸은 쓰는 대로 적응해요.</b> 오늘 결과는 지금 몸이 적응해 있는 모습일 뿐이에요. 다시 쓰면 다시 좋아집니다.
          </p>
        </Card>

        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 20 }}>
            <p style={{ margin: 0, fontSize: 32, fontWeight: 800, color: INK }}>항목별 결과</p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              {ASSESSMENT_STATUS_ORDER.map((s) => (
                <StatusPill key={s} status={s} compact />
              ))}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {items.map((item, i) => (
              <Card key={i}>
                <div style={{ display: "flex", alignItems: "center", gap: 18, marginBottom: 12 }}>
                  <NumberBadge n={i + 1} />
                  <p style={{ flex: 1, minWidth: 0, margin: 0, fontSize: 30, fontWeight: 800, color: INK, ...wordWrap }}>{item.name}</p>
                  <StatusPill status={item.status} compact />
                </div>
                <p style={{ margin: 0, fontSize: 25, lineHeight: "36px", color: MUTED, ...wordWrap }}>{item.comment}</p>
              </Card>
            ))}
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 20 }}>
          <Card style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: 23, fontWeight: 800, color: BROWN }}>이미 잘하고 계신 점</p>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {strengths.map((s, i) => (
                <p key={i} style={{ margin: 0, fontSize: 26, lineHeight: "38px", color: INK, ...wordWrap }}>· {s}</p>
              ))}
            </div>
          </Card>
          <Card style={{ background: BEIGE, boxShadow: "none", display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: 23, fontWeight: 800, color: BROWN }}>먼저 함께 할 것</p>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {priorities.map((s, i) => (
                <p key={i} style={{ margin: 0, fontSize: 26, lineHeight: "38px", color: INK, ...wordWrap }}>· {s}</p>
              ))}
            </div>
          </Card>
        </div>

        <p style={{ margin: "auto 0 0", fontSize: 20, lineHeight: "32px", color: MUTED }}>
          ※ 운동 계획을 세우기 위한 움직임 관찰이며, 의학적 진단이 아닙니다. 통증이 계속되면 진료를 먼저 받아보시길 권해드려요.
        </p>
      </div>
    </div>
  );
});

export default MovementAssessmentCard;
