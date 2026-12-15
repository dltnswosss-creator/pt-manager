import { forwardRef } from "react";
import type { FitnessReportItem } from "@/lib/fitnessReport";
import { CardHeader, Card } from "./parts";
import { BEIGE, BROWN, CARD_FONT_FAMILY, INK, MUTED, wordWrap } from "./shared";

type Props = {
  clientName: string;
  date: string;
  items: FitnessReportItem[];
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

const FitnessTestResultCard = forwardRef<HTMLDivElement, Props>(function FitnessTestResultCard(
  { clientName, date, items },
  ref
) {
  const flagged = items.filter((i) => i.flagged);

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
      <CardHeader clientName={clientName} title="체력측정 결과">
        <div style={{ display: "flex", gap: 10, marginTop: 20, flexWrap: "wrap" }}>
          <span style={infoPill()}>측정일 {date}</span>
          <span style={infoPill()}>담당 이순재 트레이너</span>
        </div>
      </CardHeader>

      <div style={{ padding: "48px 64px 72px", display: "flex", flexDirection: "column", gap: 36, flex: 1 }}>
        <Card style={{ background: BEIGE, boxShadow: "none" }}>
          <p style={{ margin: 0, fontSize: 29, lineHeight: "44px", color: BROWN, ...wordWrap }}>
            <b>오늘 수치는 지금 몸 상태를 보여주는 참고 자료예요.</b> 꾸준히 측정하면서 변화를 함께 지켜봐요.
          </p>
        </Card>

        <div>
          <p style={{ margin: "0 0 20px", fontSize: 32, fontWeight: 800, color: INK }}>측정 결과 요약</p>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {items.map((item) => (
              <Card key={item.key} style={{ display: "flex", alignItems: "center", gap: 18 }}>
                <div
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 999,
                    background: item.flagged ? BROWN : BEIGE,
                    flex: "none",
                  }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ margin: 0, fontSize: 24, fontWeight: 700, color: MUTED, ...wordWrap }}>{item.label}</p>
                  <p style={{ margin: "4px 0 0", fontSize: 32, fontWeight: 800, color: INK, ...wordWrap }}>{item.value}</p>
                  {item.note && <p style={{ margin: "6px 0 0", fontSize: 22, color: MUTED, ...wordWrap }}>{item.note}</p>}
                </div>
              </Card>
            ))}
          </div>
        </div>

        <div>
          <p style={{ margin: "0 0 20px", fontSize: 32, fontWeight: 800, color: INK }}>보완하면 좋을 부분</p>
          {flagged.length > 0 ? (
            <Card style={{ background: BEIGE, boxShadow: "none", display: "flex", flexDirection: "column", gap: 14 }}>
              {flagged.map((item) => (
                <p key={item.key} style={{ margin: 0, fontSize: 26, lineHeight: "38px", color: BROWN, ...wordWrap }}>
                  · {item.tip}
                </p>
              ))}
            </Card>
          ) : (
            <Card style={{ background: BEIGE, boxShadow: "none" }}>
              <p style={{ margin: 0, fontSize: 26, lineHeight: "38px", color: BROWN, ...wordWrap }}>
                이번 측정 항목들은 모두 기준 범위 안에 있어요. 지금처럼 꾸준히 이어가요!
              </p>
            </Card>
          )}
        </div>

        <p style={{ margin: "auto 0 0", fontSize: 20, lineHeight: "32px", color: MUTED }}>
          ※ 체력 수준을 참고하기 위한 측정이며, 질병의 진단이 아닙니다. 평소와 다르게 몸이 불편하면 운동 전에 먼저 말씀해주세요.
        </p>
      </div>
    </div>
  );
});

export default FitnessTestResultCard;
