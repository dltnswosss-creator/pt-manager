import { forwardRef } from "react";
import { ROADMAP_STAGE_META, type RoadmapStage } from "@/lib/types";
import { CardHeader, Card, NumberBadge } from "./parts";
import { BEIGE, BROWN, CARD_FONT_FAMILY, INK, MUTED, wordWrap } from "./shared";

type Props = {
  clientName: string;
  goal: string;
  stages: RoadmapStage[];
};

const RoadmapCard = forwardRef<HTMLDivElement, Props>(function RoadmapCard({ clientName, goal, stages }, ref) {
  return (
    <div
      ref={ref}
      style={{
        width: 1080,
        minHeight: 2340,
        boxSizing: "border-box",
        background: "#FFFFFF",
        fontFamily: CARD_FONT_FAMILY,
        color: INK,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <CardHeader clientName={clientName} title="12주 운동 로드맵" />

      <div style={{ padding: "48px 64px 72px", display: "flex", flexDirection: "column", gap: 36, flex: 1 }}>
        <Card style={{ background: BEIGE, boxShadow: "none", display: "flex", flexDirection: "column", gap: 8 }}>
          <p style={{ margin: 0, fontSize: 23, fontWeight: 700, color: BROWN }}>회원님이 말씀하신 목표</p>
          <p style={{ margin: 0, fontSize: 34, lineHeight: "48px", fontWeight: 800, color: INK, ...wordWrap }}>{goal}</p>
        </Card>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {stages.map((stage, i) => {
            const meta = ROADMAP_STAGE_META[i];
            return (
              <Card key={i}>
                <div style={{ display: "flex", alignItems: "center", gap: 18, marginBottom: 14 }}>
                  <NumberBadge n={i + 1} size={56} />
                  <div style={{ minWidth: 0 }}>
                    <p style={{ margin: 0, fontSize: 19, fontWeight: 700, color: BROWN, letterSpacing: 0.5 }}>{meta?.phase} · {meta?.weekRange}</p>
                    <p style={{ margin: "2px 0 0", fontSize: 34, lineHeight: "44px", fontWeight: 800, color: INK, ...wordWrap }}>{stage.title}</p>
                  </div>
                </div>
                <p style={{ margin: 0, fontSize: 25, lineHeight: "38px", color: MUTED, ...wordWrap }}>{stage.description}</p>
              </Card>
            );
          })}
        </div>

        <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 20 }}>
          <p style={{ margin: 0, fontWeight: 800, fontSize: 32, lineHeight: "44px", color: INK, ...wordWrap }}>
            앞에서 끌지 않고, 옆에서
            <br />
            같은 속도로 함께 걷겠습니다.
          </p>
          <p style={{ margin: 0, fontSize: 22, color: BROWN, fontWeight: 700 }}>이순재 트레이너 · 이음PT 운동 스튜디오</p>
          <p style={{ margin: "8px 0 0", fontSize: 20, lineHeight: "32px", color: MUTED }}>※ 진행 속도는 회원님의 몸 상태에 맞춰 조정될 수 있어요.</p>
        </div>
      </div>
    </div>
  );
});

export default RoadmapCard;
