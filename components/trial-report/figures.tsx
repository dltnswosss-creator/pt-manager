// 체험 수업 리포트용 개념도(그림) 라이브러리.
// 각 그림은 값(좌/우, 정도)만 받아서 SVG로 그려지고, 리포트 폼에서는 FIGURES 목록으로 선택한다.
// 새 그림을 추가할 때: 컴포넌트를 만들고 FIGURES에 { key, label, fields, defaults, Component, summary } 한 줄을 추가하면 된다.
import { BEIGE, BROWN, CARD_FONT_FAMILY, INK, MUTED } from "@/components/assessment/shared";

export const OAK = "#B9895F"; // 오른쪽 표시용 밝은 브라운
const GUIDE = "#CDBBAA"; // 점선 기준선
const GHOST = "#E8DCD0"; // 이상적인 정렬(흐린 실루엣)

export type FigureParams = Record<string, number | string>;
export type FigureParamField = {
  key: string;
  label: string;
  options: { value: number | string; label: string }[];
};

const LEVEL_WORD = ["", "약간", "보통", "많이"];
const LEVEL_OPTIONS = [
  { value: 0, label: "정상" },
  { value: 1, label: "약간" },
  { value: 2, label: "보통" },
  { value: 3, label: "많이" },
];

const lv = (v: number | string | undefined) => Math.max(0, Math.min(3, Math.abs(Number(v) || 0)));
const sign = (v: number | string | undefined) => Math.sign(Number(v) || 0);

function Svg({ viewBox, children }: { viewBox: string; children: React.ReactNode }) {
  return (
    <svg viewBox={viewBox} width="100%" style={{ display: "block", fontFamily: CARD_FONT_FAMILY }} xmlns="http://www.w3.org/2000/svg">
      <defs>
        <marker id="fig-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10" fill="none" stroke={INK} strokeWidth="1.8" />
        </marker>
      </defs>
      {children}
    </svg>
  );
}

function Label({ x, y, title, sub, color = INK }: { x: number; y: number; title: string; sub?: string; color?: string }) {
  return (
    <g textAnchor="middle">
      <text x={x} y={y} fontSize="17" fontWeight="700" fill={color}>{title}</text>
      {sub ? <text x={x} y={y + 22} fontSize="14" fill={MUTED}>{sub}</text> : null}
    </g>
  );
}

// 더 심한 쪽을 문장으로 알려주는 공통 문구
function worseSide(left: number, right: number, what: string) {
  if (left === right) return "";
  return ` 특히 ${left > right ? "왼쪽" : "오른쪽"}에서 ${what}`;
}

/* ───────────── 1. 골반 경사 (옆에서 본 모습) ───────────── */
const TILT_OPTIONS = [
  { value: -3, label: "후방 많이" },
  { value: -2, label: "후방 보통" },
  { value: -1, label: "후방 약간" },
  { value: 0, label: "정상" },
  { value: 1, label: "전방 약간" },
  { value: 2, label: "전방 보통" },
  { value: 3, label: "전방 많이" },
];

function tiltWord(v: number) {
  if (!v) return "정상";
  return `${v > 0 ? "전방" : "후방"} 경사 ${LEVEL_WORD[lv(v)]}`;
}

function PelvisSide({ cx, value, color, name }: { cx: number; value: number; color: string; name: string }) {
  const cy = 118;
  return (
    <g>
      <line x1={cx - 92} y1={cy} x2={cx + 92} y2={cy} stroke={GUIDE} strokeWidth="2" strokeDasharray="6 6" />
      <g transform={`translate(${cx} ${cy}) rotate(${value * 8})`}>
        <path d="M -66 0 L 66 0 C 66 46 36 76 0 76 C -36 76 -66 46 -66 0 Z" fill={color} />
      </g>
      <Label x={cx} y={232} title={name} sub={tiltWord(value)} color={color} />
    </g>
  );
}

function PelvicTiltFigure({ params }: { params: FigureParams }) {
  return (
    <Svg viewBox="0 0 520 270">
      <text x="196" y="40" fontSize="15" fill={MUTED} textAnchor="end">몸의 앞쪽</text>
      <line x1="208" y1="35" x2="290" y2="35" stroke={INK} strokeWidth="2" markerEnd="url(#fig-arrow)" />
      <PelvisSide cx={138} value={Number(params.left) || 0} color={BROWN} name="왼쪽" />
      <PelvisSide cx={382} value={Number(params.right) || 0} color={OAK} name="오른쪽" />
    </Svg>
  );
}

function pelvicTiltSummary(p: FigureParams) {
  const l = Number(p.left) || 0;
  const r = Number(p.right) || 0;
  const dir = sign(l + r);
  if (!l && !r) return { title: "골반 정렬 양호", description: "골반의 앞뒤 기울기가 정상 범위입니다." };
  const name = dir >= 0 ? "전방" : "후방";
  return {
    title: `${name} 경사 체형`,
    description: `골반이 ${dir >= 0 ? "앞" : "뒤"}으로 기울어진 체형입니다.${worseSide(lv(l), lv(r), "더 많이 진행되어 있습니다.")}`,
  };
}

/* ───────────── 2. 골반 회전 (위에서 본 모습) ───────────── */
function PelvicRotationFigure({ params }: { params: FigureParams }) {
  const dir = params.direction === "left" ? -1 : 1;
  const level = lv(params.level);
  const angle = dir * level * 7;
  const cx = 260;
  const cy = 200;
  const rad = (angle * Math.PI) / 180;
  const hip = (x: number) => ({ x: cx + x * Math.cos(rad), y: cy + x * Math.sin(rad) });
  const L = hip(-120);
  const R = hip(120);
  // 골반이 향한 방향(앞쪽 벡터를 회전)
  const fx = Math.sin(rad);
  const fy = -Math.cos(rad);
  const legLen = 118;
  const leftRole = dir > 0 ? "외회전 편향" : "내회전 편향";
  const rightRole = dir > 0 ? "내회전 편향" : "외회전 편향";
  return (
    <Svg viewBox="0 0 520 410">
      <text x="260" y="34" fontSize="15" fill={MUTED} textAnchor="middle">
        {level ? `${dir > 0 ? "오른쪽" : "왼쪽"}으로 회전` : "회전 없음"}
      </text>
      {level ? (
        <path
          d={dir > 0 ? "M 210 58 Q 260 38 310 58" : "M 310 58 Q 260 38 210 58"}
          fill="none"
          stroke={INK}
          strokeWidth="2.2"
          markerEnd="url(#fig-arrow)"
        />
      ) : null}
      <g transform={`translate(${cx} ${cy}) rotate(${angle})`}>
        <path
          d="M -150 6 C -150 -40 -96 -62 -40 -48 C -14 -42 14 -42 40 -48 C 96 -62 150 -40 150 6 C 150 48 92 62 40 52 C 14 48 -14 48 -40 52 C -92 62 -150 48 -150 6 Z"
          fill={BEIGE}
          stroke={OAK}
          strokeWidth="3"
        />
        <ellipse cx="0" cy="2" rx="46" ry="24" fill="#FFFFFF" stroke={OAK} strokeWidth="3" />
      </g>
      {[L, R].map((h, i) => (
        <g key={i}>
          <line x1={h.x} y1={h.y} x2={h.x + fx * legLen} y2={h.y + fy * legLen} stroke={OAK} strokeWidth="2.5" strokeDasharray="6 6" />
          <line x1={h.x} y1={h.y} x2={h.x} y2={h.y - legLen} stroke={BROWN} strokeWidth="9" strokeLinecap="round" />
          <circle cx={h.x} cy={h.y} r="13" fill={BROWN} />
        </g>
      ))}
      <Label x={L.x} y={318} title="왼쪽" sub={level ? leftRole : undefined} />
      <Label x={R.x} y={318} title="오른쪽" sub={level ? rightRole : undefined} />
      <g fontSize="14" fill={MUTED}>
        <line x1="120" y1="392" x2="152" y2="392" stroke={BROWN} strokeWidth="7" strokeLinecap="round" />
        <text x="162" y="397">다리 방향</text>
        <line x1="280" y1="392" x2="312" y2="392" stroke={OAK} strokeWidth="2.5" strokeDasharray="6 5" />
        <text x="322" y="397">골반이 향한 방향</text>
      </g>
    </Svg>
  );
}

function pelvicRotationSummary(p: FigureParams) {
  const level = lv(p.level);
  if (!level) return { title: "골반 회전 없음", description: "골반이 좌우로 돌아가지 않고 정면을 향하고 있습니다." };
  const right = p.direction !== "left";
  const side = right ? "오른쪽" : "왼쪽";
  return {
    title: `골반의 ${side} 회전`,
    description: `골반이 ${side}으로 돌아가면서 왼쪽은 ${right ? "외회전" : "내회전"}, 오른쪽은 ${right ? "내회전" : "외회전"} 쪽으로 치우쳐 반대 방향의 움직임이 제한됩니다.`,
  };
}

/* ───────────── 3. 거북목 / 라운드숄더 (옆에서 본 모습) ───────────── */
function UpperPostureFigure({ params }: { params: FigureParams }) {
  const head = lv(params.head);
  const shoulder = lv(params.shoulder);
  const baseX = 230;
  const hipY = 300;
  // 이상적인 정렬
  const ideal = { sx: baseX, sy: 150, hx: baseX + 6, hy: 74 };
  // 실제 정렬: 어깨가 말리면 어깨가 앞으로, 등이 뒤로 굽음 / 거북목이면 머리가 앞으로
  const sx = baseX + shoulder * 14;
  const sy = 150 + shoulder * 6;
  const hx = sx + 6 + head * 22;
  const hy = 74 + head * 8 + shoulder * 4;
  const backX = baseX - 10 - shoulder * 16;
  const torso = (x: number, y: number, bx: number) => `M ${baseX} ${hipY} Q ${bx} ${(hipY + y) / 2 + 10} ${x} ${y}`;
  return (
    <Svg viewBox="0 0 520 380">
      <line x1={baseX} y1="10" x2={baseX} y2="330" stroke={GUIDE} strokeWidth="2" strokeDasharray="6 6" />
      <text x={baseX - 14} y="330" fontSize="14" fill={MUTED} textAnchor="end">바른 정렬선</text>
      {/* 이상적인 실루엣 */}
      <path d={torso(ideal.sx, ideal.sy, baseX - 10)} fill="none" stroke={GHOST} strokeWidth="26" strokeLinecap="round" />
      <line x1={ideal.sx} y1={ideal.sy} x2={ideal.hx} y2={ideal.hy + 26} stroke={GHOST} strokeWidth="16" strokeLinecap="round" />
      <circle cx={ideal.hx} cy={ideal.hy} r="32" fill={GHOST} />
      {/* 실제 */}
      <path d={torso(sx, sy, backX)} fill="none" stroke={BROWN} strokeWidth="24" strokeLinecap="round" />
      <line x1={sx} y1={sy} x2={hx - 4} y2={hy + 24} stroke={BROWN} strokeWidth="14" strokeLinecap="round" />
      <circle cx={hx} cy={hy} r="30" fill={BROWN} />
      <circle cx={sx + 4} cy={sy + 8} r="12" fill={OAK} />
      {head ? (
        <g>
          <line x1={ideal.hx + 36} y1={hy - 40} x2={hx + 36} y2={hy - 40} stroke={INK} strokeWidth="2" markerEnd="url(#fig-arrow)" />
          <text x={ideal.hx + 36} y={hy - 54} fontSize="16" fontWeight="700" fill={INK}>머리가 앞으로 {LEVEL_WORD[head]}</text>
        </g>
      ) : null}
      {shoulder ? (
        <g>
          <text x={sx + 34} y={sy + 16} fontSize="16" fontWeight="700" fill={OAK}>어깨가 앞으로 말림 {LEVEL_WORD[shoulder]}</text>
          <text x={backX - 30} y={(hipY + sy) / 2 + 8} fontSize="14" fill={MUTED} textAnchor="end">등이 둥글게</text>
        </g>
      ) : null}
      <text x="490" y="366" fontSize="14" fill={MUTED} textAnchor="end">옆에서 본 모습 · 오른쪽이 몸의 앞</text>
    </Svg>
  );
}

function upperPostureSummary(p: FigureParams) {
  const head = lv(p.head);
  const shoulder = lv(p.shoulder);
  if (!head && !shoulder) return { title: "상체 정렬 양호", description: "머리와 어깨가 바른 정렬선 근처에 있습니다." };
  const parts = [head ? "거북목" : "", shoulder ? "라운드숄더" : ""].filter(Boolean).join(" · ");
  const desc = [
    head ? "머리가 몸보다 앞으로 나와 목과 어깨 뒤쪽에 부담이 커지는 자세입니다." : "",
    shoulder ? "어깨가 앞으로 말리면서 등이 둥글어지고 가슴 앞쪽이 짧아져 있습니다." : "",
  ]
    .filter(Boolean)
    .join(" ");
  return { title: parts, description: desc };
}

/* ───────────── 4. 무릎 안쪽 무너짐 (정면) ───────────── */
function Leg({ x, level, color, inward }: { x: number; level: number; color: string; inward: 1 | -1 }) {
  const top = 70;
  const bottom = 300;
  const kneeY = 186;
  const kx = x + inward * level * 16;
  return (
    <g>
      <line x1={x} y1={top} x2={x} y2={bottom} stroke={GUIDE} strokeWidth="2" strokeDasharray="6 6" />
      <polyline points={`${x},${top} ${kx},${kneeY} ${x},${bottom}`} fill="none" stroke={color} strokeWidth="20" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={kx} cy={kneeY} r="15" fill="#FFFFFF" stroke={color} strokeWidth="5" />
      <ellipse cx={x - inward * 10} cy={bottom + 14} rx="26" ry="9" fill={color} />
      {level ? (
        <line x1={kx + inward * 22} y1={kneeY} x2={kx + inward * 54} y2={kneeY} stroke={INK} strokeWidth="2.2" markerEnd="url(#fig-arrow)" />
      ) : null}
    </g>
  );
}

function KneeValgusFigure({ params }: { params: FigureParams }) {
  const l = lv(params.left);
  const r = lv(params.right);
  return (
    <Svg viewBox="0 0 520 396">
      <rect x="150" y="48" width="220" height="30" rx="15" fill={BEIGE} />
      <Leg x={170} level={l} color={BROWN} inward={1} />
      <Leg x={350} level={r} color={OAK} inward={-1} />
      <Label x={130} y={354} title="왼쪽" sub={l ? `안쪽 무너짐 ${LEVEL_WORD[l]}` : "정상"} color={BROWN} />
      <Label x={390} y={354} title="오른쪽" sub={r ? `안쪽 무너짐 ${LEVEL_WORD[r]}` : "정상"} color={OAK} />
    </Svg>
  );
}

function kneeValgusSummary(p: FigureParams) {
  const l = lv(p.left);
  const r = lv(p.right);
  if (!l && !r) return { title: "무릎 정렬 양호", description: "앉았다 일어날 때 무릎이 발끝 방향과 잘 맞습니다." };
  return {
    title: "무릎이 안쪽으로 모이는 패턴",
    description: `앉았다 일어날 때 무릎이 안쪽으로 모입니다.${worseSide(l, r, "더 크게 나타납니다.")} 엉덩이 바깥쪽 근육을 함께 강화하면 좋아집니다.`,
  };
}

/* ───────────── 5. 가동범위 좌우 비교 ───────────── */
const ROM_JOINTS = [
  "고관절 굴곡",
  "고관절 내회전",
  "고관절 외회전",
  "어깨 굴곡",
  "어깨 내회전",
  "어깨 외회전",
  "발목 배측굴곡",
  "흉추 회전",
];
const ROM_PCT = [1, 0.8, 0.6, 0.4];
const ROM_WORD = ["정상 범위", "약간 제한", "보통 제한", "많이 제한"];

function arcPath(cx: number, cy: number, r: number, from: number, to: number) {
  // 각도: 180(왼쪽) → 0(오른쪽), 위쪽 반원
  const p = (deg: number) => ({ x: cx + r * Math.cos((deg * Math.PI) / 180), y: cy - r * Math.sin((deg * Math.PI) / 180) });
  const a = p(from);
  const b = p(to);
  return `M ${a.x} ${a.y} A ${r} ${r} 0 0 1 ${b.x} ${b.y}`;
}

function Gauge({ cx, level, color, name }: { cx: number; level: number; color: string; name: string }) {
  const cy = 190;
  const r = 92;
  const pct = ROM_PCT[level];
  return (
    <g>
      <path d={arcPath(cx, cy, r, 180, 0)} fill="none" stroke={BEIGE} strokeWidth="24" strokeLinecap="round" />
      <path d={arcPath(cx, cy, r, 180, 180 - 180 * pct)} fill="none" stroke={color} strokeWidth="24" strokeLinecap="round" />
      <text x={cx} y={cy - 8} fontSize="20" fontWeight="800" fill={color} textAnchor="middle">{name}</text>
      <text x={cx} y={cy + 40} fontSize="16" fill={MUTED} textAnchor="middle">{ROM_WORD[level]}</text>
    </g>
  );
}

function RangeOfMotionFigure({ params }: { params: FigureParams }) {
  return (
    <Svg viewBox="0 0 520 250">
      <text x="260" y="40" fontSize="19" fontWeight="800" fill={INK} textAnchor="middle">{String(params.joint || ROM_JOINTS[0])}</text>
      <Gauge cx={138} level={lv(params.left)} color={BROWN} name="왼쪽" />
      <Gauge cx={382} level={lv(params.right)} color={OAK} name="오른쪽" />
    </Svg>
  );
}

function romSummary(p: FigureParams) {
  const joint = String(p.joint || ROM_JOINTS[0]);
  const l = lv(p.left);
  const r = lv(p.right);
  if (!l && !r) return { title: `${joint} 양호`, description: `${joint} 가동범위가 양쪽 모두 정상 범위입니다.` };
  const side = l && r ? (l === r ? "양쪽" : l > r ? "왼쪽" : "오른쪽") : l ? "왼쪽" : "오른쪽";
  return { title: `${side} ${joint} 제한`, description: `${joint} 움직임이 ${side === "양쪽" ? "양쪽 모두" : side + "에서 더"} 제한되어 있습니다.` };
}

/* ───────────── 목록 ───────────── */
export type FigureKind = "pelvicTilt" | "pelvicRotation" | "upperPosture" | "kneeValgus" | "rangeOfMotion";

export type FigureDef = {
  key: FigureKind;
  label: string;
  fields: FigureParamField[];
  defaults: FigureParams;
  Component: (props: { params: FigureParams }) => React.ReactElement;
  summary: (params: FigureParams) => { title: string; description: string };
};

export const FIGURES: FigureDef[] = [
  {
    key: "pelvicTilt",
    label: "골반 경사 (전방/후방)",
    fields: [
      { key: "left", label: "왼쪽", options: TILT_OPTIONS },
      { key: "right", label: "오른쪽", options: TILT_OPTIONS },
    ],
    defaults: { left: 2, right: 1 },
    Component: PelvicTiltFigure,
    summary: pelvicTiltSummary,
  },
  {
    key: "pelvicRotation",
    label: "골반 회전",
    fields: [
      { key: "direction", label: "방향", options: [{ value: "right", label: "오른쪽으로" }, { value: "left", label: "왼쪽으로" }] },
      { key: "level", label: "정도", options: LEVEL_OPTIONS },
    ],
    defaults: { direction: "right", level: 2 },
    Component: PelvicRotationFigure,
    summary: pelvicRotationSummary,
  },
  {
    key: "upperPosture",
    label: "거북목 / 라운드숄더",
    fields: [
      { key: "head", label: "거북목", options: LEVEL_OPTIONS },
      { key: "shoulder", label: "라운드숄더", options: LEVEL_OPTIONS },
    ],
    defaults: { head: 2, shoulder: 1 },
    Component: UpperPostureFigure,
    summary: upperPostureSummary,
  },
  {
    key: "kneeValgus",
    label: "무릎 안쪽 무너짐",
    fields: [
      { key: "left", label: "왼쪽", options: LEVEL_OPTIONS },
      { key: "right", label: "오른쪽", options: LEVEL_OPTIONS },
    ],
    defaults: { left: 1, right: 2 },
    Component: KneeValgusFigure,
    summary: kneeValgusSummary,
  },
  {
    key: "rangeOfMotion",
    label: "가동범위 좌우 비교",
    fields: [
      { key: "joint", label: "관절/움직임", options: ROM_JOINTS.map((j) => ({ value: j, label: j })) },
      { key: "left", label: "왼쪽", options: ROM_WORD.map((w, i) => ({ value: i, label: w })) },
      { key: "right", label: "오른쪽", options: ROM_WORD.map((w, i) => ({ value: i, label: w })) },
    ],
    defaults: { joint: "고관절 내회전", left: 2, right: 0 },
    Component: RangeOfMotionFigure,
    summary: romSummary,
  },
];

export function getFigure(key: string) {
  return FIGURES.find((f) => f.key === key);
}

export function FigureView({ kind, params }: { kind: string; params: FigureParams }) {
  const def = getFigure(kind);
  if (!def) return null;
  return <def.Component params={{ ...def.defaults, ...params }} />;
}
