"use client";

// 체험 수업 리포트 A4 페이지 (1080×1527). 블록 단위로 높이를 재서 페이지에 자동으로 나눠 담는다.
import { forwardRef, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ROADMAP_STAGE_META } from "@/lib/types";
import {
  TEST_RESULT_LABELS, TEST_RESULT_ORDER, sortTests,
  type TrialFinding, type TrialReportContent, type TrialTest, type TrialTestResult,
} from "@/lib/trialReport";
import { LogoBadge, NumberBadge } from "@/components/assessment/parts";
import { BEIGE, BROWN, CARD_FONT_FAMILY, CARD_SHADOW, INK, MUTED, wordWrap } from "@/components/assessment/shared";
import { FigureView, OAK, getFigure } from "./figures";

export const PAGE_W = 1080;
export const PAGE_H = 1527; // A4 비율
const PAD_X = 76;
const CONTENT_W = PAGE_W - PAD_X * 2;
const PAGE_BG = "#FAF6F1";
const BODY = "#4A4038";
const BLOCK_GAP = 32;
// 페이지 위(헤더) 164px, 아래(안내 문구·쪽번호) 112px을 뺀 본문 높이
const CONTENT_H = PAGE_H - 164 - 112;

export type TrialReportData = { name: string; date: string; content: TrialReportContent };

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

function Paragraphs({ text }: { text: string }) {
  const paras = text.split("\n").map((s) => s.trim()).filter(Boolean);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {paras.map((p, i) => (
        <p key={i} style={{ margin: 0, fontSize: 21, lineHeight: 1.7, color: BODY, ...wordWrap }}>
          <Rich text={p} />
        </p>
      ))}
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 style={{ margin: "0 0 20px", fontSize: 30, fontWeight: 800, color: INK, letterSpacing: -0.5 }}>{children}</h2>;
}

const cardStyle: React.CSSProperties = {
  background: "#FFFFFF",
  borderRadius: 24,
  boxShadow: CARD_SHADOW,
  padding: "36px 40px",
  boxSizing: "border-box",
};

function FindingBlock({ finding, plain }: { finding: TrialFinding; plain?: boolean }) {
  const def = finding.figure ? getFigure(finding.figure) : undefined;
  const text = (
    <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 14 }}>
      {finding.title ? (
        <h3 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: INK, ...wordWrap }}>{finding.title}</h3>
      ) : null}
      {finding.description ? <Paragraphs text={finding.description} /> : null}
    </div>
  );
  return (
    <div style={{ ...(plain ? { padding: "8px 0" } : cardStyle), display: "flex", alignItems: "center", gap: 40 }}>
      {def ? (
        <div style={{ width: 380, flex: "none" }}>
          <FigureView kind={def.key} params={finding.params} />
        </div>
      ) : null}
      {text}
    </div>
  );
}

// 평가 결과 배지: ○ 진한 브라운 / △ 베이지 / × 테두리 (기존 움직임평가 카드의 StatusPill과 같은 규칙)
function resultPillStyle(r: Exclude<TrialTestResult, "">): React.CSSProperties {
  const base: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    borderRadius: 999,
    fontWeight: 700,
    whiteSpace: "nowrap",
    boxSizing: "border-box",
  };
  if (r === "good") return { ...base, background: BROWN, color: "#FFFFFF" };
  if (r === "mid") return { ...base, background: BEIGE, color: BROWN };
  return { ...base, background: "#FFFFFF", color: BROWN, border: `2px solid ${BROWN}` };
}

type Block = { key: string; node: React.ReactNode };

function buildBlocks({ name, content }: TrialReportData): Block[] {
  const blocks: Block[] = [];

  blocks.push({
    key: "title",
    node: (
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <h1 style={{ margin: 0, fontSize: 60, lineHeight: 1.25, fontWeight: 900, color: INK, letterSpacing: -1.5, ...wordWrap }}>
          {name || "회원"}님 체험 수업 리포트
        </h1>
        <p style={{ margin: 0, fontSize: 22, color: BODY, lineHeight: 1.6, ...wordWrap }}>
          체험 수업에서 확인한 몸의 상태와 예상되는 원인, 앞으로의 운동 방향을 정리했습니다.
        </p>
      </div>
    ),
  });

  // 평가 결과: 진행한 항목만, 부위(그룹)별 카드 하나씩
  const tests = sortTests(content.tests ?? []);
  if (tests.length) {
    const groups: { group: string; items: TrialTest[] }[] = [];
    tests.forEach((t) => {
      const g = groups.find((x) => x.group === t.group);
      if (g) g.items.push(t);
      else groups.push({ group: t.group, items: [t] });
    });
    const counts = TEST_RESULT_ORDER.map((r) => ({ r, n: tests.filter((t) => t.result === r).length })).filter((c) => c.n);
    groups.forEach((g, gi) => {
      blocks.push({
        key: `tests-${g.group}`,
        node: (
          <div>
            {gi === 0 ? (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, marginBottom: 20 }}>
                <h2 style={{ margin: 0, fontSize: 30, fontWeight: 800, color: INK, letterSpacing: -0.5 }}>평가 결과</h2>
                <div style={{ display: "flex", gap: 10 }}>
                  {counts.map(({ r, n }) => (
                    <span key={r} style={{ ...resultPillStyle(r), height: 40, padding: "0 16px", fontSize: 17 }}>
                      {TEST_RESULT_LABELS[r].mark} {TEST_RESULT_LABELS[r].label} {n}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
            <div style={{ ...cardStyle, padding: "28px 40px" }}>
              <h3 style={{ margin: "0 0 8px", fontSize: 22, fontWeight: 800, color: BROWN }}>{g.group}</h3>
              {g.items.map((t, i) => (
                <div
                  key={t.name}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 24,
                    padding: "16px 0",
                    borderTop: i ? `1.5px solid ${BEIGE}` : "none",
                  }}
                >
                  <span style={{ width: 270, flex: "none", fontSize: 21, fontWeight: 700, color: INK, ...wordWrap }}>{t.name}</span>
                  <span style={{ width: 150, flex: "none", display: "flex" }}>
                    {t.result ? (
                      <span style={{ ...resultPillStyle(t.result), height: 40, padding: "0 16px", fontSize: 17 }}>
                        {TEST_RESULT_LABELS[t.result].mark} {TEST_RESULT_LABELS[t.result].label}
                      </span>
                    ) : null}
                  </span>
                  <span style={{ flex: 1, minWidth: 0, fontSize: 19, lineHeight: 1.55, color: BODY, ...wordWrap }}>{t.note}</span>
                </div>
              ))}
            </div>
          </div>
        ),
      });
    });
  }

  content.states
    .filter((f) => f.figure || f.title || f.description)
    .forEach((f, i) => {
      blocks.push({
        key: `state-${i}`,
        node: (
          <div>
            {i === 0 ? <SectionTitle>지금 몸의 상태</SectionTitle> : null}
            <FindingBlock finding={f} />
          </div>
        ),
      });
    });

  const notes = content.notes.filter((n) => n.title.trim() || n.body.trim());
  for (let i = 0; i < notes.length; i += 2) {
    const row = notes.slice(i, i + 2);
    blocks.push({
      key: `notes-${i}`,
      node: (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
          {row.map((n, j) => {
            const color = n.title.includes("오른쪽") ? OAK : BROWN;
            const lines = n.body.split("\n").map((s) => s.trim()).filter(Boolean);
            return (
              <div key={j} style={{ ...cardStyle, padding: "32px 36px", display: "flex", flexDirection: "column", gap: 14 }}>
                <h3 style={{ margin: 0, fontSize: 25, fontWeight: 800, color, ...wordWrap }}>{n.title}</h3>
                {lines.map((l, k) => (
                  <p key={k} style={{ margin: 0, fontSize: 20, lineHeight: 1.6, color: BODY, ...wordWrap }}>
                    <Rich text={l} />
                  </p>
                ))}
              </div>
            );
          })}
        </div>
      ),
    });
  }

  content.causes
    .filter((f) => f.figure || f.title || f.description)
    .forEach((f, i) => {
      blocks.push({
        key: `cause-${i}`,
        node: (
          <div>
            {i === 0 ? <SectionTitle>예상되는 원인</SectionTitle> : null}
            <FindingBlock finding={f} plain />
          </div>
        ),
      });
    });

  if (content.priorities.length) {
    blocks.push({
      key: "priorities",
      node: (
        <div>
          <SectionTitle>먼저 함께 할 것</SectionTitle>
          <div style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: 22 }}>
            {content.priorities.map((p, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 20 }}>
                <NumberBadge n={i + 1} size={44} />
                <p style={{ margin: 0, fontSize: 22, fontWeight: 600, color: INK, lineHeight: 1.5, ...wordWrap }}>
                  <Rich text={p} />
                </p>
              </div>
            ))}
          </div>
        </div>
      ),
    });
  }

  const stages = content.stages
    .map((s, i) => ({ ...s, meta: ROADMAP_STAGE_META[i] }))
    .filter((s) => s.title || s.description);
  const goalNode = content.goal ? (
    <div style={{ background: BROWN, color: "#FFFFFF", borderRadius: 20, padding: "24px 32px", display: "flex", gap: 18, alignItems: "baseline" }}>
      <span style={{ fontSize: 18, fontWeight: 700, opacity: 0.75, flex: "none" }}>목표</span>
      <span style={{ fontSize: 23, fontWeight: 700, lineHeight: 1.5, ...wordWrap }}>{content.goal}</span>
    </div>
  ) : null;
  // 단계 3개를 카드 하나에 구분선으로 나눠 담아 높이를 줄인다 (운동 방향은 페이지에서 쪼개지지 않음)
  if (content.goal || stages.length) {
    blocks.push({
      key: "direction",
      node: (
        <div>
          <SectionTitle>앞으로의 운동 방향</SectionTitle>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {goalNode}
            {stages.length ? (
              <div style={{ ...cardStyle, padding: "8px 36px" }}>
                {stages.map((s, i) => (
                  <div
                    key={i}
                    style={{
                      display: "flex",
                      gap: 28,
                      alignItems: "flex-start",
                      padding: "24px 0",
                      borderTop: i ? `1.5px solid ${BEIGE}` : "none",
                    }}
                  >
                    <div style={{ flex: "none", width: 110, display: "flex", flexDirection: "column", gap: 6 }}>
                      <span style={{ fontSize: 18, fontWeight: 800, color: BROWN }}>{s.meta.phase}</span>
                      <span style={{ alignSelf: "flex-start", fontSize: 16, fontWeight: 700, color: BROWN, background: BEIGE, borderRadius: 999, padding: "4px 12px" }}>
                        {s.meta.weekRange}
                      </span>
                    </div>
                    <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
                      {s.title ? <h3 style={{ margin: 0, fontSize: 23, fontWeight: 800, color: INK, ...wordWrap }}>{s.title}</h3> : null}
                      {s.description ? <Paragraphs text={s.description} /> : null}
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      ),
    });
  }

  return blocks;
}

// 높이 순서대로 페이지에 담기 (한 블록이 페이지보다 크면 그 블록만 한 페이지에)
function paginate(heights: number[]): number[][] {
  const pages: number[][] = [];
  let cur: number[] = [];
  let used = 0;
  heights.forEach((h, i) => {
    const need = cur.length ? used + BLOCK_GAP + h : h;
    if (cur.length && need > CONTENT_H) {
      pages.push(cur);
      cur = [i];
      used = h;
    } else {
      cur.push(i);
      used = need;
    }
  });
  if (cur.length) pages.push(cur);
  return pages;
}

type PageProps = { blocks: React.ReactNode[]; pageNo: number; pageCount: number };

export const TrialReportPage = forwardRef<HTMLDivElement, PageProps>(function TrialReportPage({ blocks, pageNo, pageCount }, ref) {
  return (
    <div
      ref={ref}
      style={{
        width: PAGE_W,
        minHeight: PAGE_H,
        boxSizing: "border-box",
        padding: `64px ${PAD_X}px 56px`,
        background: PAGE_BG,
        fontFamily: CARD_FONT_FAMILY,
        color: INK,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div style={{ height: 44, marginBottom: 56, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <LogoBadge />
          <span style={{ fontSize: 20, fontWeight: 700, color: BROWN }}>체험 수업 리포트</span>
        </div>
        <span style={{ fontSize: 18, color: MUTED, fontWeight: 600 }}>이음PT · 이순재 트레이너</span>
      </div>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: BLOCK_GAP }}>{blocks}</div>
      <div style={{ marginTop: 32, height: 24, display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 16, color: MUTED }}>
        <span>그림은 이해를 돕는 개념도이며, 실제 측정 각도가 아닙니다.</span>
        <span style={{ fontWeight: 600 }}>{pageNo} / {pageCount}</span>
      </div>
    </div>
  );
});

// 블록을 화면 밖에서 재고 → 페이지 구성 반환
export function useTrialReportPages(data: TrialReportData) {
  const blocks = useMemo(() => buildBlocks(data), [data]);
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const [heights, setHeights] = useState<number[]>([]);

  const measure = useCallback(() => {
    setHeights(blocks.map((_, i) => refs.current[i]?.offsetHeight ?? 0));
  }, [blocks]);

  useLayoutEffect(() => {
    measure();
    const ro = new ResizeObserver(measure);
    refs.current.forEach((el) => el && ro.observe(el));
    document.fonts?.ready.then(measure).catch(() => {});
    return () => ro.disconnect();
  }, [measure]);

  const pages = useMemo(() => {
    const hs = heights.length === blocks.length ? heights : blocks.map(() => 0);
    return paginate(hs).map((idxs) => idxs.map((i) => <div key={blocks[i].key}>{blocks[i].node}</div>));
  }, [heights, blocks]);

  const measureNode = (
    <div style={{ width: CONTENT_W, fontFamily: CARD_FONT_FAMILY }}>
      {blocks.map((b, i) => (
        <div key={b.key} ref={(el) => { refs.current[i] = el; }}>
          {b.node}
        </div>
      ))}
    </div>
  );

  return { pages, measureNode };
}
