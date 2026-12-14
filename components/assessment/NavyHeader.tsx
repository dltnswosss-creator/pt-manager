import { LogoMark } from "./icons";
import { DISPLAY_FONT_FAMILY } from "./shared";

type Props = {
  clientName: string;
  title: string;
  children?: React.ReactNode;
};

export function NavyHeader({ clientName, title, children }: Props) {
  return (
    <div
      style={{
        background: "#2B3650",
        padding: "72px 72px 56px",
        display: "flex",
        flexDirection: "column",
        gap: 10,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <p style={{ margin: 0, fontSize: 24, fontWeight: 600, color: "#B8875A", letterSpacing: 2 }}>이음PT 운동 스튜디오</p>
        <LogoMark variant="dark" />
      </div>
      <p style={{ margin: "24px 0 0", fontSize: 32, fontWeight: 600, color: "#E4D8C5", overflowWrap: "break-word" }}>{clientName} 회원님</p>
      <h1
        style={{
          margin: 0,
          fontFamily: DISPLAY_FONT_FAMILY,
          fontWeight: 400,
          fontSize: 80,
          lineHeight: "94px",
          color: "#F6F1E9",
          letterSpacing: -1,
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
