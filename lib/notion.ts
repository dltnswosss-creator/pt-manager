import { Client } from "@notionhq/client";
import { formatDate } from "@/lib/utils";
import { cleanClientName } from "@/lib/clientName";
import { parseExerciseMemo } from "@/lib/exerciseMemo";
import { formatReps, setList } from "@/lib/setReps";

export const notion = new Client({ auth: process.env.NOTION_API_KEY });

function sessionDateTitle(date: string): string {
  // "2026-05-12" → "2026.05.12"
  return date.replace(/-/g, ".");
}

// oldTitles: 예전 제목(예: "OOO님님")으로 만들어진 페이지가 있으면 그 페이지를 쓰고 제목을 새 제목으로 고친다
async function getOrCreateChildPage(parentId: string, title: string, emoji: string, oldTitles: string[] = []): Promise<string> {
  let cursor: string | undefined;
  do {
    const res = await notion.blocks.children.list({
      block_id: parentId,
      start_cursor: cursor,
    });
    for (const block of res.results) {
      if ("type" in block && block.type === "child_page" && block.child_page.title === title) {
        return block.id;
      }
    }
    for (const block of res.results) {
      if ("type" in block && block.type === "child_page" && oldTitles.includes(block.child_page.title)) {
        await notion.pages
          .update({ page_id: block.id, properties: { title: { title: [{ type: "text", text: { content: title } }] } } })
          .catch((e) => console.error("노션 회원 페이지 제목 정리 실패:", e));
        return block.id;
      }
    }
    cursor = res.has_more ? (res.next_cursor ?? undefined) : undefined;
  } while (cursor);

  const page = await notion.pages.create({
    parent: { page_id: parentId },
    icon: { type: "emoji", emoji: emoji as Parameters<typeof notion.pages.create>[0]["icon"] extends { emoji: infer E } ? E : never },
    properties: {
      title: { title: [{ type: "text", text: { content: title } }] },
    },
  });
  return page.id;
}

type Exercise = {
  name: string;
  sets: number | null;
  reps: string | null;
  weight: number | null;
  setWeights?: string | null;
  unit: string;
  memo: string | null;
  videoUrls?: string[];
};

type SessionData = {
  clientName: string;
  date: string;
  sessionType: string;
  duration: number | null;
  memo: string | null;
  exercises: Exercise[];
};

function exerciseText(e: Exercise): string {
  // 세트마다 중량이 다르면 "3세트 · 10kg × 10회 → 12kg × 10회 → …"
  if (e.setWeights) {
    const list = setList(e).map((s) => [s.weight ? `${s.weight}${e.unit}` : null, formatReps(s.reps) || null].filter(Boolean).join(" × ") || "-");
    return `${e.sets}세트 · ${list.join(" → ")}`;
  }
  const parts = [
    e.sets ? `${e.sets}세트` : null,
    formatReps(e.reps) ? `× ${formatReps(e.reps)}` : null,
    e.weight ? `× ${e.weight}${e.unit}` : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" ") : "기록 없음";
}

function divider() {
  return { object: "block" as const, type: "divider" as const, divider: {} };
}

function paragraph(text: string, bold = false) {
  return {
    object: "block" as const,
    type: "paragraph" as const,
    paragraph: {
      rich_text: [
        {
          type: "text" as const,
          text: { content: text },
          annotations: { bold },
        },
      ],
    },
  };
}

function heading3(text: string) {
  return {
    object: "block" as const,
    type: "heading_3" as const,
    heading_3: {
      rich_text: [{ type: "text" as const, text: { content: text } }],
    },
  };
}

function callout(text: string, emoji: string) {
  return {
    object: "block" as const,
    type: "callout" as const,
    callout: {
      rich_text: [{ type: "text" as const, text: { content: text } }],
      icon: { type: "emoji" as const, emoji },
    },
  };
}

// 노션이 페이지 안에서 재생할 수 있는 형식 (webm은 지원하지 않는다)
const PLAYABLE_VIDEO = /\.(mp4|mov|m4v)$/i;

function videoBlock(url: string) {
  if (!PLAYABLE_VIDEO.test(url)) return videoLink(url);
  return {
    object: "block" as const,
    type: "video" as const,
    video: { type: "external" as const, external: { url } },
  };
}

function videoLink(url: string) {
  return {
    object: "block" as const,
    type: "paragraph" as const,
    paragraph: {
      rich_text: [
        {
          type: "text" as const,
          text: { content: "📹 영상 보기", link: { url } },
          annotations: { bold: false, italic: false, strikethrough: false, underline: true, code: false, color: "blue" as const },
        },
      ],
    },
  };
}

function bullet(text: string) {
  return {
    object: "block" as const,
    type: "bulleted_list_item" as const,
    bulleted_list_item: { rich_text: [{ type: "text" as const, text: { content: text } }] },
  };
}

function note(text: string) {
  return {
    object: "block" as const,
    type: "paragraph" as const,
    paragraph: {
      rich_text: [{ type: "text" as const, text: { content: text }, annotations: { color: "gray" as const } }],
    },
  };
}

// 코칭은 앞의 3개만 바로 보이고, 나머지는 접어 둔다
const VISIBLE_CUES = 3;

function memoBlocks(memo: string | null) {
  const { cues, notes } = parseExerciseMemo(memo);
  const rest = cues.slice(VISIBLE_CUES);
  return [
    ...cues.slice(0, VISIBLE_CUES).map(bullet),
    ...(rest.length
      ? [{
          object: "block" as const,
          type: "toggle" as const,
          toggle: {
            rich_text: [{ type: "text" as const, text: { content: `코칭 ${rest.length}개 더 보기` }, annotations: { color: "gray" as const } }],
            children: rest.map(bullet),
          },
        }]
      : []),
    ...notes.map(note),
  ];
}

export function buildExerciseBlocks(exercises: Exercise[]) {
  const blocks: object[] = [];
  exercises.forEach((e, i) => {
    // 메모는 기록 줄의 하위 블록으로 넣는다: 들여쓰기로 구분되고, 페이지를 다시 쓸 때 한 번에 지워진다
    const children = memoBlocks(e.memo);
    const record = paragraph(exerciseText(e));
    blocks.push(
      paragraph(`${i + 1}. ${e.name}`, true),
      children.length ? { ...record, paragraph: { ...record.paragraph, children } } : record
    );
    e.videoUrls?.forEach((url) => blocks.push(videoBlock(url)));
  });
  return blocks;
}

export async function createSessionNotionPage(data: SessionData): Promise<string> {
  const rootId = process.env.NOTION_PARENT_PAGE_ID!;
  const typeLabel = data.sessionType === "individual" ? "1:1 PT" : "그룹 PT";
  const durationText = data.duration ? `  ⏱ ${data.duration}분` : "";

  // PT 수업일지 → 회원명님 → 날짜
  const name = cleanClientName(data.clientName);
  const clientPageId = await getOrCreateChildPage(rootId, `${name}님`, "👤", [`${name}님님`]);

  const children: object[] = [
    callout(`📅 ${formatDate(data.date)}   ${typeLabel}${durationText}`, "📋"),
    divider(),
    heading3("운동 목록"),
    ...buildExerciseBlocks(data.exercises),
    divider(),
  ];

  if (data.memo) {
    children.push(callout(data.memo, "💬"));
  }

  const response = await notion.pages.create({
    parent: { page_id: clientPageId },
    icon: { type: "emoji", emoji: "🏋️" },
    properties: {
      title: {
        title: [{ type: "text", text: { content: sessionDateTitle(data.date) } }],
      },
    },
    children: children as Parameters<typeof notion.pages.create>[0]["children"],
  });

  return `https://www.notion.so/${response.id.replace(/-/g, "")}`;
}

// ── Notion URL → page ID 변환 ────────────────────────────────
function notionUrlToPageId(url: string): string {
  const raw = url.split("/").pop()?.split("?")[0] ?? "";
  if (raw.length === 32) {
    return `${raw.slice(0, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}-${raw.slice(16, 20)}-${raw.slice(20)}`;
  }
  return raw;
}

async function clearPageBlocks(pageId: string): Promise<void> {
  let cursor: string | undefined;
  do {
    const res = await notion.blocks.children.list({ block_id: pageId, start_cursor: cursor });
    await Promise.all(res.results.map((block) => notion.blocks.delete({ block_id: block.id })));
    cursor = res.has_more ? (res.next_cursor ?? undefined) : undefined;
  } while (cursor);
}

export async function updateSessionNotionPage(notionUrl: string, data: SessionData): Promise<void> {
  const pageId = notionUrlToPageId(notionUrl);
  const typeLabel = data.sessionType === "individual" ? "1:1 PT" : "그룹 PT";
  const durationText = data.duration ? `  ⏱ ${data.duration}분` : "";

  await clearPageBlocks(pageId);

  const children: object[] = [
    callout(`📅 ${formatDate(data.date)}   ${typeLabel}${durationText}`, "📋"),
    divider(),
    heading3("운동 목록"),
    ...buildExerciseBlocks(data.exercises),
    divider(),
  ];
  if (data.memo) children.push(callout(data.memo, "💬"));

  await notion.blocks.children.append({
    block_id: pageId,
    children: children as Parameters<typeof notion.blocks.children.append>[0]["children"],
  });
}

