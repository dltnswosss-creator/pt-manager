import { forwardRef } from "react";
import { ROADMAP_STAGE_META, type RoadmapStage } from "@/lib/types";
import { HowItWorksIcon, LogoMark } from "./icons";
import { CARD_FONT_FAMILY, DISPLAY_FONT_FAMILY } from "./shared";

type Props = {
  clientName: string;
  goal: string;
  stages: RoadmapStage[];
};

const wordWrap: React.CSSProperties = { overflowWrap: "break-word", wordBreak: "keep-all" };

const pillStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  height: 48,
  padding: "0 22px",
  borderRadius: 999,
  fontSize: 23,
  fontWeight: 500,
  whiteSpace: "nowrap",
  boxSizing: "border-box",
  background: "#E4D8C5",
  color: "#2B3650",
};

const HOW_IT_WORKS = [
  { title: "주 2회", desc: "PT 수업" },
  { title: "하루 10분", desc: "집에서 숙제" },
  { title: "4·8·12주", desc: "다시 평가" },
];

const RoadmapCard = forwardRef<HTMLDivElement, Props>(function RoadmapCard({ clientName, goal, stages }, ref) {
  return (
    <div
      ref={ref}
      style={{
        width: 1080,
        minHeight: 2340,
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
        <h1 style={{ margin: 0, fontFamily: DISPLAY_FONT_FAMILY, fontSize: 68, lineHeight: "88px", fontWeight: 400, color: "#2B3650", letterSpacing: -1 }}>
          12주 운동 로드맵
        </h1>
      </div>

      <div style={{ background: "#E4D8C5", borderRadius: 12, padding: "30px 36px", display: "flex", flexDirection: "column", gap: 8 }}>
        <p style={{ margin: 0, fontSize: 24, fontWeight: 600, color: "#7A5C40" }}>회원님이 말씀하신 목표</p>
        <p style={{ margin: 0, fontSize: 36, lineHeight: "50px", fontWeight: 700, color: "#2B3650", ...wordWrap }}>{goal}</p>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
        {stages.map((stage, i) => {
          const meta = ROADMAP_STAGE_META[i];
          const isLast = i === stages.length - 1;
          return (
            <div key={i} style={{ display: "flex", gap: 28, paddingTop: i === 0 ? 0 : 24 }}>
              <div style={{ flex: "none", width: 100, display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0 }}>
                  <span style={{ fontFamily: DISPLAY_FONT_FAMILY, fontWeight: 400, fontSize: 48, lineHeight: "52px", color: "#B8875A" }}>
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span style={{ fontSize: 18, fontWeight: 600, color: "#7A5C40", whiteSpace: "nowrap" }}>{meta?.weekRange}</span>
                </div>
                {!isLast && <div style={{ flex: 1, width: 4, background: "#B8875A", minHeight: 24 }} />}
              </div>
              <div style={{ flex: 1, minWidth: 0, background: "#FFFFFF", border: "2px solid #D9CDB9", borderRadius: 12, padding: "30px 34px", display: "flex", flexDirection: "column", gap: 12 }}>
                <p style={{ margin: 0, fontSize: 22, fontWeight: 600, color: "#7A5C40", letterSpacing: 1 }}>{meta?.phase}</p>
                <p style={{ margin: 0, fontSize: 36, lineHeight: "46px", fontWeight: 700, color: "#2B3650", ...wordWrap }}>{stage.title}</p>
                <p style={{ margin: 0, fontSize: 27, lineHeight: "40px", color: "#3A3F4B", ...wordWrap }}>{stage.description}</p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 4 }}>
                  {stage.tags.map((tag, j) => (
                    <span key={j} style={pillStyle}>{tag}</span>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ background: "#FFFFFF", border: "2px solid #D9CDB9", borderRadius: 12, padding: "32px 34px", display: "flex", flexDirection: "column", gap: 22 }}>
        <p style={{ margin: 0, fontSize: 30, fontWeight: 700, color: "#2B3650" }}>이렇게 진행해요</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 20 }}>
          {HOW_IT_WORKS.map((h, i) => (
            <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, textAlign: "center" }}>
              <div style={{ width: 76, height: 76, borderRadius: 999, background: "#F6F1E9", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <HowItWorksIcon index={i} />
              </div>
              <p style={{ margin: 0, fontSize: 26, lineHeight: "36px", color: "#3A3F4B" }}>
                <b style={{ color: "#2B3650" }}>{h.title}</b>
                <br />
                {h.desc}
              </p>
            </div>
          ))}
        </div>
        <p style={{ margin: 0, fontSize: 24, lineHeight: "36px", color: "#626670", textAlign: "center" }}>
          다시 평가할 때는 오늘과 같은 항목으로 변화를 함께 확인해요.
        </p>
      </div>

      <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 20 }}>
        <p style={{ margin: 0, fontFamily: DISPLAY_FONT_FAMILY, fontWeight: 400, fontSize: 36, lineHeight: "48px", color: "#2B3650", ...wordWrap }}>
          앞에서 끌지 않고, 옆에서
          <br />
          같은 속도로 함께 걷겠습니다.
        </p>
        <p style={{ margin: 0, fontSize: 24, color: "#7A5C40", fontWeight: 600 }}>이순재 코치 · 운동순생님 이순재의 스튜디오</p>
        <p style={{ margin: "8px 0 0", fontSize: 22, lineHeight: "34px", color: "#626670" }}>※ 진행 속도는 회원님의 몸 상태에 맞춰 조정될 수 있어요.</p>
      </div>
    </div>
  );
});

export default RoadmapCard;
