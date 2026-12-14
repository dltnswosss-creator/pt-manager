"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Copy, Check, Loader2, X } from "lucide-react";
import type { MovementAssessmentItem, RoadmapStage } from "@/lib/types";
import { cn } from "@/lib/utils";
import MovementAssessmentCard from "./MovementAssessmentCard";
import RoadmapCard from "./RoadmapCard";
import { CARD_FONT_LINK } from "./shared";

type Props = {
  clientName: string;
  date: string;
  items: MovementAssessmentItem[];
  strengths: string[];
  priorities: string[];
  goal: string;
  stages: RoadmapStage[];
  onClose: () => void;
};

const PREVIEW_WIDTH = 320;

export default function AssessmentExportModal({ clientName, date, items, strengths, priorities, goal, stages, onClose }: Props) {
  const [tab, setTab] = useState<"main" | "roadmap">("main");
  const [copied, setCopied] = useState(false);
  const [loadingCopy, setLoadingCopy] = useState(false);
  const [loadingDown, setLoadingDown] = useState(false);
  const mainRef = useRef<HTMLDivElement>(null);
  const roadmapRef = useRef<HTMLDivElement>(null);
  const [heights, setHeights] = useState({ main: 2160, roadmap: 2340 });

  useEffect(() => {
    const measure = () => {
      setHeights({
        main: mainRef.current?.offsetHeight || 2160,
        roadmap: roadmapRef.current?.offsetHeight || 2340,
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (mainRef.current) ro.observe(mainRef.current);
    if (roadmapRef.current) ro.observe(roadmapRef.current);
    return () => ro.disconnect();
  }, [clientName, date, items, strengths, priorities, goal, stages]);

  const activeRef = tab === "main" ? mainRef : roadmapRef;
  const activeHeight = tab === "main" ? heights.main : heights.roadmap;
  const scale = PREVIEW_WIDTH / 1080;

  const getBlob = async (): Promise<Blob | null> => {
    if (!activeRef.current) return null;
    const { toBlob } = await import("html-to-image");
    return await toBlob(activeRef.current, { backgroundColor: "#ffffff", pixelRatio: 2 });
  };

  const handleDownload = async () => {
    setLoadingDown(true);
    try {
      const blob = await getBlob();
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${clientName}_${date}_${tab === "main" ? "움직임평가" : "운동로드맵"}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setLoadingDown(false);
    }
  };

  const handleCopy = async () => {
    setLoadingCopy(true);
    try {
      const blob = await getBlob();
      if (!blob) return;
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      await handleDownload();
    } finally {
      setLoadingCopy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <link rel="stylesheet" href={CARD_FONT_LINK} />

      {/* 실제 캡처 대상: 화면 밖에 1080px 원본 크기 그대로 렌더링 */}
      <div style={{ position: "fixed", top: 0, left: -99999, pointerEvents: "none" }} aria-hidden>
        <MovementAssessmentCard ref={mainRef} clientName={clientName} date={date} items={items} strengths={strengths} priorities={priorities} />
        <RoadmapCard ref={roadmapRef} clientName={clientName} goal={goal} stages={stages} />
      </div>

      <div className="bg-white rounded-2xl shadow-2xl p-5 w-[380px] max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-gray-800">이미지로 내보내기</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
        </div>

        <div className="flex gap-1.5 mb-3 bg-gray-100 rounded-lg p-1">
          <button
            onClick={() => setTab("main")}
            className={cn("flex-1 py-1.5 text-xs font-medium rounded-md transition-colors", tab === "main" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500")}
          >
            움직임 평가 결과
          </button>
          <button
            onClick={() => setTab("roadmap")}
            className={cn("flex-1 py-1.5 text-xs font-medium rounded-md transition-colors", tab === "roadmap" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500")}
          >
            12주 로드맵
          </button>
        </div>

        {/* 미리보기 (축소) */}
        <div
          className="mx-auto rounded-xl overflow-hidden border border-gray-100"
          style={{ width: PREVIEW_WIDTH, height: activeHeight * scale }}
        >
          <div style={{ width: 1080, height: activeHeight, transform: `scale(${scale})`, transformOrigin: "top left" }}>
            {tab === "main" ? (
              <MovementAssessmentCard clientName={clientName} date={date} items={items} strengths={strengths} priorities={priorities} />
            ) : (
              <RoadmapCard clientName={clientName} goal={goal} stages={stages} />
            )}
          </div>
        </div>

        <div className="flex gap-2 mt-4">
          <button
            onClick={handleCopy}
            disabled={loadingCopy || loadingDown}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-60 transition-colors"
          >
            {loadingCopy ? <Loader2 size={15} className="animate-spin" /> : copied ? <Check size={15} /> : <Copy size={15} />}
            {loadingCopy ? "처리 중..." : copied ? "복사됨!" : "클립보드 복사"}
          </button>
          <button
            onClick={handleDownload}
            disabled={loadingCopy || loadingDown}
            className="flex items-center gap-2 px-4 py-2.5 border border-gray-200 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-60 transition-colors"
          >
            {loadingDown ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
            {loadingDown ? "저장 중..." : "저장"}
          </button>
        </div>
      </div>
    </div>
  );
}
