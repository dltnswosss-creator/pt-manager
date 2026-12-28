"use client";

// 리포트(체험 수업 / 회원 움직임 평가): A4 한 장(1080×1527)에 모두 담는다.
// 촘촘한 레이아웃으로 그리고, 그래도 넘치면 본문 전체를 비율대로 줄여 A4 높이에 맞춘다(최소 MIN_SCALE).
import { forwardRef, useLayoutEffect, useRef, useState } from "react";
import { ROADMAP_STAGE_META } from "@/lib/types";
import {
  REPORT_KIND_META, TEST_RESULT_LABELS, TEST_RESULT_ORDER, displayName, sortTests,
  type ReportKind, type TrialFinding, type TrialReportContent, type TrialTest, type TrialTestResult,
} from "@/lib/trialReport";
import { LogoBadge } from "@/components/assessment/parts";
import { BEIGE, BROWN, CARD_FONT_FAMILY, CARD_SHADOW, INK, MUTED, wordWrap } from "@/components/assessment/shared";
import { FigureView, OAK, getFigure } from "./figures";

export const PAGE_W = 1080;
export const PAGE_H = 1527; // A4 비율
const PAD_X = 64;
const PAD_TOP = 56;
const PAD_BOTTOM = 44;
const HEADER_H = 44 + 28; // 로고 줄 + 아래 여백
const FOOTER_H = 22 + 24; // 안내 문구 + 위 여백
const CONTENT_W = PAGE_W - PAD_X * 2;
const CONTENT_H = PAGE_H - PAD_TOP - PAD_BOTTOM - HEADER_H - FOOTER_H;
const MIN_SCALE = 0.6;
const PAGE_BG = "#FAF6F1";
const BODY = "#4A4038";
const GAP = 26;

export type TrialReportData = { name: string; date: string; kind: ReportKind; content: TrialReportContent };

export function formatDotDate(iso: string) {
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${y}. ${Number(m)}. ${Number(d)}`;
}

// **굵게** 표시
function Rich({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith("**") && p.endsWith("**") && p.length > 4 ? (
          <strong key={i} style={{ color: INK, fontWeight: 800 }}>{p.slice(2, -2)}</strong>
        ) : (
          <span key={i}>{p}</span>
        )
      )}
    </>
  );
}

function Paragraphs({ text, size = 17 }: { text: string; size?: number }) {
  const paras = text.split("\n").map((s) => s.trim()).filter(Boolean);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {paras.map((p, i) => (
        <p key={i} style={{ margin: 0, fontSize: size, lineHeight: 1.6, color: BODY, ...wordWrap }}>
          <Rich text={p} />
        </p>
      ))}
    </div>
  );
}

function SectionTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 12 }}>
      <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: INK, letterSpacing: -0.4, display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ width: 6, height: 22, borderRadius: 3, background: BROWN, display: "inline-block" }} />
        {children}
      </h2>
      {right}
    </div>
  );
}

const cardStyle: React.CSSProperties = {
  background: "#FFFFFF",
  borderRadius: 20,
  boxShadow: CARD_SHADOW,
  padding: "22px 28px",
  boxSizing: "border-box",
};

// 평가 결과 배지: ○ 진한 브라운 / △ 베이지 / × 테두리 (움직임평가 카드의 StatusPill과 같은 규칙)
function ResultPill({ r, children }: { r: Exclude<TrialTestResult, "">; children: React.ReactNode }) {
  const look: React.CSSProperties =
    r === "good"
      ? { background: BROWN, color: "#FFFFFF" }
      : r === "mid"
        ? { background: BEIGE, color: BROWN }
        : { background: "#FFFFFF", color: BROWN, border: `2px solid ${BROWN}` };
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        height: 32,
        padding: "0 13px",
        borderRadius: 999,
        fontSize: 15,
        fontWeight: 700,
        whiteSpace: "nowrap",
        boxSizing: "border-box",
        ...look,
      }}
    >
      {children}
    </span>
  );
}

/* ───────── 섹션들 ───────── */

function TestsSection({ tests }: { tests: TrialTest[] }) {
  const sorted = sortTests(tests);
  const counts = TEST_RESULT_ORDER.map((r) => ({ r, n: sorted.filter((t) => t.result === r).length })).filter((c) => c.n);
  return (
    <div>
      <SectionTitle
        right={
          <div style={{ display: "flex", gap: 8 }}>
            {counts.map(({ r, n }) => (
              <ResultPill key={r} r={r}>
                {TEST_RESULT_LABELS[r].mark} {TEST_RESULT_LABELS[r].label} {n}
              </ResultPill>
            ))}
          </div>
        }
      >
        평가 결과
      </SectionTitle>
      <div style={{ ...cardStyle, padding: "8px 28px" }}>
        {sorted.map((t, i) => {
          const firstOfGroup = i === 0 || sorted[i - 1].group !== t.group;
          return (
            <div
              key={`${t.group}-${t.name}`}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 18,
                padding: "10px 0",
                borderTop: i === 0 ? "none" : `1.5px solid ${firstOfGroup ? BEIGE : "#F6F0EA"}`,
              }}
            >
              <span style={{ width: 84, flex: "none", fontSize: 15, fontWeight: 800, color: BROWN }}>{firstOfGroup ? t.group : ""}</span>
              <span style={{ width: 230, flex: "none", fontSize: 17, fontWeight: 700, color: INK, ...wordWrap }}>{t.name}</span>
              <span style={{ width: 118, flex: "none", display: "flex" }}>
                {t.result ? (
                  <ResultPill r={t.result}>
                    {TEST_RESULT_LABELS[t.result].mark} {TEST_RESULT_LABELS[t.result].label}
                  </ResultPill>
                ) : null}
              </span>
              <span style={{ flex: 1, minWidth: 0, fontSize: 16, lineHeight: 1.5, color: BODY, ...wordWrap }}>{t.note}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function FindingCard({ finding, stacked }: { finding: TrialFinding; stacked: boolean }) {
  const def = finding.figure ? getFigure(finding.figure) : undefined;
  const text = (
    <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 8 }}>
      {finding.title ? <h3 style={{ margin: 0, fontSize: 21, fontWeight: 800, color: INK, ...wordWrap }}>{finding.title}</h3> : null}
      {finding.description ? <Paragraphs text={finding.description} /> : null}
    </div>
  );
  if (stacked) {
    return (
      <div style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: 12 }}>
        {def ? (
          <div style={{ width: "100%", maxWidth: 360, alignSelf: "center" }}>
            <FigureView kind={def.key} params={finding.params} />
          </div>
        ) : null}
        {text}
      </div>
    );
  }
  return (
    <div style={{ ...cardStyle, display: "flex", alignItems: "center", gap: 32 }}>
      {def ? (
        <div style={{ width: 360, flex: "none" }}>
          <FigureView kind={def.key} params={finding.params} />
        </div>
      ) : null}
      {text}
    </div>
  );
}

function FindingsSection({ title, findings }: { title: string; findings: TrialFinding[] }) {
  const stacked = findings.length > 1;
  return (
    <div>
      <SectionTitle>{title}</SectionTitle>
      <div style={{ display: "grid", gridTemplateColumns: stacked ? "1fr 1fr" : "1fr", gap: 16 }}>
        {findings.map((f, i) => (
          <FindingCard key={i} finding={f} stacked={stacked} />
        ))}
      </div>
    </div>
  );
}

function NotesRow({ notes }: { notes: TrialReportContent["notes"] }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
      {notes.map((n, i) => {
        const color = n.title.includes("오른쪽") ? OAK : BROWN;
        const lines = n.body.split("\n").map((s) => s.trim()).filter(Boolean);
        return (
          <div key={i} style={{ ...cardStyle, padding: "18px 24px", display: "flex", flexDirection: "column", gap: 6 }}>
            <h3 style={{ margin: 0, fontSize: 19, fontWeight: 800, color, ...wordWrap }}>{n.title}</h3>
            {lines.map((l, k) => (
              <p key={k} style={{ margin: 0, fontSize: 16, lineHeight: 1.55, color: BODY, ...wordWrap }}>
                <Rich text={l} />
              </p>
            ))}
          </div>
        );
      })}
    </div>
  );
}

function StrengthsCard({ strengths }: { strengths: string[] }) {
  return (
    <div>
      <SectionTitle>이미 잘하고 계신 점</SectionTitle>
      <div style={{ ...cardStyle, display: "grid", gridTemplateColumns: strengths.length > 1 ? "1fr 1fr" : "1fr", gap: "12px 28px" }}>
        {strengths.map((p, i) => (
          <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
            <span
              style={{
                width: 26, height: 26, borderRadius: 999, background: BEIGE, color: BROWN, flex: "none", marginTop: 1,
                display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15, fontWeight: 900,
              }}
            >
              ✓
            </span>
            <p style={{ margin: 0, paddingTop: 1, fontSize: 17, fontWeight: 600, color: INK, lineHeight: 1.5, ...wordWrap }}>
              <Rich text={p} />
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function PrioritiesCard({ priorities }: { priorities: string[] }) {
  return (
    <div>
      <SectionTitle>먼저 함께 할 것</SectionTitle>
      <div style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: 14 }}>
        {priorities.map((p, i) => (
          <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 14 }}>
            <span
              style={{
                width: 30, height: 30, borderRadius: 999, background: BROWN, color: "#FFFFFF", flex: "none",
                display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, fontWeight: 800,
              }}
            >
              {String(i + 1).padStart(2, "0")}
            </span>
            <p style={{ margin: 0, paddingTop: 3, fontSize: 17, fontWeight: 600, color: INK, lineHeight: 1.5, ...wordWrap }}>
              <Rich text={p} />
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function DirectionCard({ goal, stages }: { goal: string; stages: TrialReportContent["stages"] }) {
  const list = stages.map((s, i) => ({ ...s, meta: ROADMAP_STAGE_META[i] })).filter((s) => s.title || s.description);
  return (
    <div>
      <SectionTitle>앞으로의 운동 방향</SectionTitle>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {goal ? (
          <div style={{ background: BROWN, color: "#FFFFFF", borderRadius: 16, padding: "14px 22px", display: "flex", gap: 12, alignItems: "baseline" }}>
            <span style={{ fontSize: 14, fontWeight: 700, opacity: 0.75, flex: "none" }}>목표</span>
            <span style={{ fontSize: 18, fontWeight: 700, lineHeight: 1.45, ...wordWrap }}>{goal}</span>
          </div>
        ) : null}
        {list.length ? (
          <div style={{ ...cardStyle, padding: "4px 24px" }}>
            {list.map((s, i) => (
              <div key={i} style={{ display: "flex", gap: 14, padding: "12px 0", borderTop: i ? `1.5px solid ${BEIGE}` : "none" }}>
                <span
                  style={{
                    flex: "none", alignSelf: "flex-start", fontSize: 13, fontWeight: 800, color: BROWN,
                    background: BEIGE, borderRadius: 999, padding: "4px 0", whiteSpace: "nowrap",
                    width: 64, textAlign: "center",
                  }}
                >
                  {s.meta.weekRange}
                </span>
                <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
                  {s.title ? <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: INK, ...wordWrap }}>{s.title}</h3> : null}
                  {s.description ? <Paragraphs text={s.description} size={15} /> : null}
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

// 본문 (자동 맞춤 대상)
function SheetBody({ data }: { data: TrialReportData }) {
  const { name, date, content } = data;
  const meta = REPORT_KIND_META[data.kind];
  const strengths = (content.strengths ?? []).filter((x) => x.trim());
  const states = content.states.filter((f) => f.figure || f.title || f.description);
  const causes = content.causes.filter((f) => f.figure || f.title || f.description);
  const notes = content.notes.filter((n) => n.title.trim() || n.body.trim());
  const tests = content.tests ?? [];
  const hasDirection = content.goal || content.stages.some((s) => s.title || s.description);
  const hasPriorities = content.priorities.length > 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: GAP, fontFamily: CARD_FONT_FAMILY, color: INK }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <h1 style={{ margin: 0, fontSize: 46, lineHeight: 1.25, fontWeight: 900, color: INK, letterSpacing: -1.2, ...wordWrap }}>
          {displayName(name) || "회원"}님 {meta.title}
        </h1>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {date ? (
            <span style={{ flex: "none", fontSize: 15, fontWeight: 700, color: BROWN, background: BEIGE, borderRadius: 999, padding: "5px 14px" }}>
              {formatDotDate(date)}
            </span>
          ) : null}
          <span style={{ fontSize: 17, color: BODY }}>{meta.intro}</span>
        </div>
      </div>

      {tests.length ? <TestsSection tests={tests} /> : null}
      {strengths.length ? <StrengthsCard strengths={strengths} /> : null}
      {states.length || notes.length ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {states.length ? <FindingsSection title="지금 몸의 상태" findings={states} /> : null}
          {notes.length ? <NotesRow notes={notes} /> : null}
        </div>
      ) : null}
      {causes.length ? <FindingsSection title="예상되는 원인" findings={causes} /> : null}
      {hasPriorities || hasDirection ? (
        <div style={{ display: "grid", gridTemplateColumns: hasPriorities && hasDirection ? "1fr 1fr" : "1fr", gap: 20, alignItems: "start" }}>
          {hasPriorities ? <PrioritiesCard priorities={content.priorities} /> : null}
          {hasDirection ? <DirectionCard goal={content.goal} stages={content.stages} /> : null}
        </div>
      ) : null}
    </div>
  );
}

/* ───────── 한 장 + 자동 맞춤 ───────── */

// 본문을 원래 크기로 재서 A4 본문 높이에 맞는 축소 비율을 구한다
export function useTrialReportFit(data: TrialReportData) {
  const ref = useRef<HTMLDivElement>(null);
  const [natural, setNatural] = useState(0);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setNatural(el.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    document.fonts?.ready.then(measure).catch(() => {});
    return () => ro.disconnect();
  }, [data]);

  const scale = natural > CONTENT_H ? Math.max(MIN_SCALE, CONTENT_H / natural) : 1;
  const measureNode = (
    <div ref={ref} style={{ width: CONTENT_W }}>
      <SheetBody data={data} />
    </div>
  );
  return { measureNode, scale, natural };
}

type SheetProps = { data: TrialReportData; scale: number; natural: number };

export const TrialReportSheet = forwardRef<HTMLDivElement, SheetProps>(function TrialReportSheet({ data, scale, natural }, ref) {
  // 줄인 만큼 본문 폭을 넓혀 그린 뒤 축소 → 좌우 여백은 그대로, 글 줄바꿈이 줄어 높이도 같이 줄어든다
  const bodyH = scale < 1 ? Math.ceil(natural * scale) : undefined;
  return (
    <div
      ref={ref}
      style={{
        width: PAGE_W,
        minHeight: PAGE_H,
        boxSizing: "border-box",
        padding: `${PAD_TOP}px ${PAD_X}px ${PAD_BOTTOM}px`,
        background: PAGE_BG,
        fontFamily: CARD_FONT_FAMILY,
        color: INK,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div style={{ height: 44, marginBottom: 28, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <LogoBadge />
          <span style={{ fontSize: 19, fontWeight: 700, color: BROWN }}>{REPORT_KIND_META[data.kind].title}</span>
        </div>
        <span style={{ fontSize: 17, color: MUTED, fontWeight: 600 }}>이음PT · 이순재 트레이너</span>
      </div>
      <div style={{ height: bodyH, overflow: "hidden" }}>
        <div style={{ width: CONTENT_W / scale, transform: scale < 1 ? `scale(${scale})` : undefined, transformOrigin: "top left" }}>
          <SheetBody data={data} />
        </div>
      </div>
      <div style={{ marginTop: "auto", paddingTop: 24, height: 22, boxSizing: "content-box", display: "flex", alignItems: "center", fontSize: 15, color: MUTED }}>
        <span>그림은 이해를 돕는 개념도이며, 실제 측정 각도가 아닙니다.</span>
      </div>
    </div>
  );
});
