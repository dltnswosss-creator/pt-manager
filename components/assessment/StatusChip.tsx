import { ASSESSMENT_STATUS_LABELS, type AssessmentStatus } from "@/lib/types";
import { STATUS_DOT_COLOR } from "./shared";

export function StatusChip({ status, compact }: { status: AssessmentStatus; compact?: boolean }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 10,
        fontSize: compact ? 20 : 24,
        fontWeight: 600,
        color: "#2B3650",
        whiteSpace: "nowrap",
        flex: "none",
      }}
    >
      <span
        style={{
          width: compact ? 14 : 16,
          height: compact ? 14 : 16,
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
