"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Download, Loader2, Share2, X } from "lucide-react";
import { REPORT_KIND_META, displayName } from "@/lib/trialReport";
import { PAGE_H, PAGE_W, TrialReportSheet, formatDotDate, useTrialReportFit, type TrialReportData } from "./TrialReportPages";

const PREVIEW_WIDTH = 340;

export default function TrialReportExportModal({ data, onClose }: { data: TrialReportData; onClose: () => void }) {
  const { measureNode, scale, natural } = useTrialReportFit(data);
  const sheetRef = useRef<HTMLDivElement>(null);
  const [sheetH, setSheetH] = useState(PAGE_H);
  const [busy, setBusy] = useState<"" | "copy" | "save" | "share">("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (sheetRef.current) setSheetH(sheetRef.current.offsetHeight);
  }, [scale, natural]);

  const previewScale = PREVIEW_WIDTH / PAGE_W;
  const meta = REPORT_KIND_META[data.kind];
  const fileName = `${displayName(data.name) || meta.short}_${formatDotDate(data.date).replace(/\. /g, "")}_${meta.short}리포트.png`;
  const canShareFiles =
    typeof navigator !== "undefined" && typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [new File([new Blob()], "t.png", { type: "image/png" })] });

  const render = async () => {
    const el = sheetRef.current;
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

  const save = () =>
    run("save", async () => {
      const blob = await render();
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

  const copy = () =>
    run("copy", async () => {
      const blob = await render();
      if (!blob) return;
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });

  const share = () =>
    run("share", async () => {
      const blob = await render();
      if (!blob) return;
      await navigator.share({ files: [new File([blob], fileName, { type: "image/png" })], title: `${displayName(data.name)}님 ${meta.title}` });
    });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      {/* 캡처 대상: 화면 밖에 원본 크기로 렌더링 */}
      <div style={{ position: "fixed", top: 0, left: -99999, pointerEvents: "none" }} aria-hidden>
        <div style={{ position: "absolute", visibility: "hidden" }}>{measureNode}</div>
        <TrialReportSheet ref={sheetRef} data={data} scale={scale} natural={natural} />
      </div>

      <div className="bg-white rounded-2xl shadow-2xl p-5 w-[400px] max-w-[94vw] max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-gray-800">리포트 이미지</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
        </div>

        <div className="mx-auto rounded-xl overflow-hidden border border-gray-100" style={{ width: PREVIEW_WIDTH, height: sheetH * previewScale }}>
          <div style={{ width: PAGE_W, transform: `scale(${previewScale})`, transformOrigin: "top left" }}>
            <TrialReportSheet data={data} scale={scale} natural={natural} />
          </div>
        </div>
        {scale < 1 && (
          <p className="mt-2 text-[11px] text-gray-400 text-center">
            한 장에 맞추려고 글자를 {Math.round(scale * 100)}% 크기로 줄였어요{sheetH > PAGE_H + 2 ? " · 내용이 많아 세로가 조금 길어졌어요" : ""}
          </p>
        )}

        {error && <p className="mt-3 text-xs text-red-500">{error}</p>}

        <div className="flex gap-2 mt-4">
          {canShareFiles ? (
            <button
              onClick={share}
              disabled={!!busy}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-60"
            >
              {busy === "share" ? <Loader2 size={15} className="animate-spin" /> : <Share2 size={15} />}
              공유
            </button>
          ) : (
            <button
              onClick={copy}
              disabled={!!busy}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-60"
            >
              {busy === "copy" ? <Loader2 size={15} className="animate-spin" /> : copied ? <Check size={15} /> : <Copy size={15} />}
              {copied ? "복사됨!" : "클립보드 복사"}
            </button>
          )}
          <button
            onClick={save}
            disabled={!!busy}
            className="flex items-center gap-2 px-4 py-2.5 border border-gray-200 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-60"
          >
            {busy === "save" ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
            저장
          </button>
        </div>
      </div>
    </div>
  );
}
