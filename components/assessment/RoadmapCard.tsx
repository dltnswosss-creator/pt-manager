import { forwardRef } from "react";
import { ROADMAP_STAGE_META, type RoadmapStage } from "@/lib/types";
import { NavyHeader } from "./NavyHeader";
import { CARD_FONT_FAMILY, DISPLAY_FONT_FAMILY, wordWrap } from "./shared";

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
        background: "#F6F1E9",
        fontFamily: CARD_FONT_FAMILY,
        color: "#3A3F4B",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <NavyHeader clientName={clientName} title="12주 운동 로드맵" />

      <div style={{ padding: "56px 72px 72px", display: "flex", flexDirection: "column", gap: 40, flex: 1 }}>
        <div style={{ background: "#E4D8C5", borderRadius: 12, padding: "30px 36px", display: "flex", flexDirection: "column", gap: 8 }}>
          <p style={{ margin: 0, fontSize: 24, fontWeight: 600, color: "#7A5C40" }}>회원님이 말씀하신 목표</p>
          <p style={{ margin: 0, fontSize: 36, lineHeight: "50px", fontWeight: 700, color: "#2B3650", ...wordWrap }}>{goal}</p>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
          {stages.map((stage, i) => {
            const meta = ROADMAP_STAGE_META[i];
            const isLast = i === stages.length - 1;
            return (
              <div key={i} style={{ display: "flex", gap: 28, paddingTop: i === 0 ? 0 : 36, paddingBottom: isLast ? 0 : 36, borderBottom: isLast ? "none" : "2px solid #D9CDB9" }}>
                <div style={{ flex: "none", width: 96, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 4 }}>
                  <span style={{ fontFamily: DISPLAY_FONT_FAMILY, fontWeight: 400, fontSize: 56, lineHeight: "58px", color: "#B8875A" }}>
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span style={{ fontSize: 17, fontWeight: 600, color: "#7A5C40", whiteSpace: "nowrap" }}>{meta?.weekRange}</span>
                </div>
                <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 10 }}>
                  <p style={{ margin: 0, fontSize: 20, fontWeight: 600, color: "#7A5C40", letterSpacing: 1 }}>{meta?.phase}</p>
                  <p style={{ margin: 0, fontSize: 38, lineHeight: "48px", fontWeight: 700, color: "#2B3650", ...wordWrap }}>{stage.title}</p>
                  <p style={{ margin: 0, fontSize: 27, lineHeight: "42px", color: "#3A3F4B", ...wordWrap }}>{stage.description}</p>
                </div>
              </div>
            );
          })}
        </div>

        <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 20 }}>
          <p style={{ margin: 0, fontFamily: DISPLAY_FONT_FAMILY, fontWeight: 400, fontSize: 36, lineHeight: "48px", color: "#2B3650", ...wordWrap }}>
            앞에서 끌지 않고, 옆에서
            <br />
            같은 속도로 함께 걷겠습니다.
          </p>
          <p style={{ margin: 0, fontSize: 24, color: "#7A5C40", fontWeight: 600 }}>이순재 트레이너 · 이음PT 운동 스튜디오</p>
          <p style={{ margin: "8px 0 0", fontSize: 22, lineHeight: "34px", color: "#626670" }}>※ 진행 속도는 회원님의 몸 상태에 맞춰 조정될 수 있어요.</p>
        </div>
      </div>
    </div>
  );
});

export default RoadmapCard;
