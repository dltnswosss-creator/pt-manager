// 메모를 제목 줄 기준으로 나눠, 지정한 섹션(들)을 빼고 새 섹션을 맨 앞에 넣는다
export const replaceSection = (text: string, headings: string[], remove: string[], heading: string, body: string): string => {
  const sections: { heading: string | null; lines: string[] }[] = [];
  for (const line of text.split("\n")) {
    if (headings.includes(line.trim())) sections.push({ heading: line.trim(), lines: [] });
    else if (sections.length) sections[sections.length - 1].lines.push(line);
    else sections.push({ heading: null, lines: [line] });
  }
  const kept = sections
    .filter((sec) => !(sec.heading && remove.includes(sec.heading)) && sec.heading !== null)
    .map((sec) => [sec.heading, ...sec.lines].join("\n").trim())
    .filter(Boolean);
  // 제목 없이 직접 쓴 앞부분은 트레이너가 손으로 쓴 내용일 수 있어 그대로 둔다
  const lead = sections.find((sec) => sec.heading === null)?.lines.join("\n").trim();
  return [body ? `${heading}\n${body}` : "", ...kept, lead ?? ""].filter(Boolean).join("\n\n");
};
