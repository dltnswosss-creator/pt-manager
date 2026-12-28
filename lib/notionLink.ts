// 노션 페이지 링크를 휴대폰 노션 앱이 바로 그 페이지로 여는 형태로 맞춘다.
// 2026-12-28: 예전에 저장한 "https://notion.so/<id>"는 www로 리다이렉트되는데, iOS는 리다이렉트를 거친 링크를 앱으로 바로 넘기지 않는다
// (notion.so에는 앱 연결 정보가 없고 www.notion.so에만 있음). 그래서 노션 앱이 그냥 열리면서 마지막으로 보던 페이지(이전 회원 일지)가 떴다.
export function notionLink(url: string): string;
export function notionLink(url: string | null | undefined): string | null;
export function notionLink(url: string | null | undefined): string | null {
  if (!url) return null;
  return url.replace(/^https?:\/\/(?:www\.)?notion\.so\//, "https://www.notion.so/");
}
