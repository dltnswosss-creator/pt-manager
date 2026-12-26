import { cn } from "@/lib/utils";

// 메모 안의 구분 줄("💪 운동 피드백", "수업 메모", "다음 수업 제안" 등)을 작은 제목으로 보여준다.
// 저장된 텍스트는 그대로 두고 화면에서만 이모지를 떼고 정리한다.
const EMOJI_HEADING = /^\s*(?:💪|🍎|📝|💡|💬)\s*(.+(?:피드백|메모|제안|이야기))\s*$/;
const PLAIN_HEADINGS = new Set(["수업 메모", "다음 수업 제안", "기억해둘 것"]);

export default function NoteText({ text, size = "base" }: { text: string; size?: "base" | "sm" }) {
  const lines = text.trim().split("\n");
  return (
    <>
      {lines.map((line, i) => {
        const emoji = line.match(EMOJI_HEADING);
        const heading = emoji ? emoji[1] : PLAIN_HEADINGS.has(line.trim()) ? line.trim() : null;
        return heading ? (
          <span key={i} className={cn("block text-[13px] font-semibold text-gray-500", i > 0 && "pt-3")}>{heading}</span>
        ) : (
          <span
            key={i}
            className={cn(
              "block leading-relaxed text-gray-800 break-keep min-h-[1em]",
              size === "base" ? "text-[17px]" : "text-[15px]"
            )}
          >
            {line}
          </span>
        );
      })}
    </>
  );
}
