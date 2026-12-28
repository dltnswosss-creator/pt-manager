import { describe, it, expect } from "vitest";
import { notionLink } from "../notionLink";

describe("notionLink", () => {
  it("옛 notion.so 링크를 www.notion.so로 바꾼다", () => {
    expect(notionLink("https://notion.so/0123456789abcdef0123456789abcdef")).toBe("https://www.notion.so/0123456789abcdef0123456789abcdef");
  });
  it("이미 www면 그대로", () => {
    expect(notionLink("https://www.notion.so/abc")).toBe("https://www.notion.so/abc");
  });
  it("비어 있으면 null", () => {
    expect(notionLink(null)).toBeNull();
    expect(notionLink("")).toBeNull();
  });
});
