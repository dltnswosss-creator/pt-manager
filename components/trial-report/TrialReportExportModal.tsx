"use client";

import { useRef, useState } from "react";
import { Check, Copy, Download, Loader2, Share2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { PAGE_H, PAGE_W, TrialReportPage, formatDotDate, useTrialReportPages, type TrialReportData } from "./TrialReportPages";

const PREVIEW_WIDTH = 340;

export default function TrialReportExportModal({ data, onClose }: { data: TrialReportData; onClose: () => void }) {
  const { pages, measureNode } = useTrialReportPages(data);
  const pageRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [current, setCurrent] = useState(0);
  const [busy, setBusy] = useState<"" | "copy" | "save" | "share">("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const page = Math.min(current, pages.length - 1);
  const scale = PREVIEW_WIDTH / PAGE_W;
  const fileBase = `${data.name || "체험"}_${formatDotDate(data.date).replace(/\. /g, "")}_체험리포트`;
  const canShareFiles =
    typeof navigator !== "undefined" && typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [new File([new Blob()], "t.png", { type: "image/png" })] });

  const render = async (i: number) => {
    const el = pageRefs.current[i];
    if (!el) return null;
    const { toBlob } = await import("html-to-image");
    return toBlob(el, { backgroundColor: "#FAF6F1", pixelRatio: 2, width: PAGE_W, height: el.offsetHeight });
  };

  const run = async (kind: "copy" | "save" | "share", fn: () => Promise<void>) => {
    setBusy(kind);
    setError("");
    try {
      await fn();
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") setError("이미지를 만들지 못했어요. 다시 시도해주세요.");
    } finally {
      setBusy("");
    }
  };

  const download = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const saveAll = () =>
    run("save", async () => {
      for (let i = 0; i < pages.length; i++) {
        const blob = await render(i);
        if (blob) download(blob, pages.length > 1 ? `${fileBase}_${i + 1}.png` : `${fileBase}.png`);
        await new Promise((r) => setTimeout(r, 300)); // 브라우저가 연속 다운로드를 막지 않도록
      }
    });

  const copyCurrent = () =>
    run("copy", async () => {
      const blob = await render(page);
      if (!blob) return;
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });

  const shareAll = () =>
    run("share", async () => {
      const files: File[] = [];
      for (let i = 0; i < pages.length; i++) {
        const blob = await render(i);
        if (blob) files.push(new File([blob], `${fileBase}_${i + 1}.png`, { type: "image/png" }));
      }
      await navigator.share({ files, title: `${data.name}님 체험 수업 리포트` });
    });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      {/* 캡처 대상: 화면 밖에 원본 크기로 렌더링 */}
      <div style={{ position: "fixed", top: 0, left: -99999, pointerEvents: "none" }} aria-hidden>
        <div style={{ position: "absolute", visibility: "hidden" }}>{measureNode}</div>
        {pages.map((blocks, i) => (
          <TrialReportPage key={i} ref={(el) => { pageRefs.current[i] = el; }} blocks={blocks} pageNo={i + 1} pageCount={pages.length} />
        ))}
      </div>

      <div className="bg-white rounded-2xl shadow-2xl p-5 w-[400px] max-w-[94vw] max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-gray-800">리포트 이미지 ({pages.length}장)</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
        </div>

        {pages.length > 1 && (
          <div className="flex gap-1.5 mb-3 bg-gray-100 rounded-lg p-1">
            {pages.map((_, i) => (
              <button
                key={i}
                onClick={() => setCurrent(i)}
                className={cn("flex-1 py-1.5 text-xs font-medium rounded-md transition-colors", page === i ? "bg-white text-gray-900 shadow-sm" : "text-gray-500")}
              >
                {i + 1}쪽
              </button>
            ))}
          </div>
        )}

        <div className="mx-auto rounded-xl overflow-hidden border border-gray-100" style={{ width: PREVIEW_WIDTH, height: PAGE_H * scale }}>
          <div style={{ width: PAGE_W, transform: `scale(${scale})`, transformOrigin: "top left" }}>
            {pages[page] && <TrialReportPage blocks={pages[page]} pageNo={page + 1} pageCount={pages.length} />}
          </div>
        </div>

        {error && <p className="mt-3 text-xs text-red-500">{error}</p>}

        <div className="flex gap-2 mt-4">
          {canShareFiles ? (
            <button
              onClick={shareAll}
              disabled={!!busy}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-60"
            >
              {busy === "share" ? <Loader2 size={15} className="animate-spin" /> : <Share2 size={15} />}
              전체 공유
            </button>
          ) : (
            <button
              onClick={copyCurrent}
              disabled={!!busy}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-60"
            >
              {busy === "copy" ? <Loader2 size={15} className="animate-spin" /> : copied ? <Check size={15} /> : <Copy size={15} />}
              {copied ? "복사됨!" : `${page + 1}쪽 복사`}
            </button>
          )}
          <button
            onClick={saveAll}
            disabled={!!busy}
            className="flex items-center gap-2 px-4 py-2.5 border border-gray-200 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-60"
          >
            {busy === "save" ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
            전체 저장
          </button>
        </div>
      </div>
    </div>
  );
}
