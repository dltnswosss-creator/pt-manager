import { ASSESSMENT_STATUS_LABELS, type AssessmentStatus } from "@/lib/types";
import { STATUS_DOT_COLOR } from "./shared";

export function StatusChip({ status, compact }: { status: AssessmentStatus; compact?: boolean }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: compact ? 8 : 10,
        height: compact ? 40 : 48,
        padding: compact ? "0 16px" : "0 22px",
        borderRadius: 999,
        border: "2px solid #D9CDB9",
        background: "#FFFFFF",
        fontSize: compact ? 19 : 23,
        fontWeight: 600,
        color: "#3A3F4B",
        whiteSpace: "nowrap",
        boxSizing: "border-box",
        flex: "none",
      }}
    >
      <span
        style={{
          width: compact ? 11 : 14,
          height: compact ? 11 : 14,
          borderRadius: 999,
          flex: "none",
          boxSizing: "border-box",
          background: STATUS_DOT_COLOR[status],
          border: status === "care" ? "2px solid #B8875A" : "none",
        }}
      />
      {ASSESSMENT_STATUS_LABELS[status]}
    </span>
  );
}
