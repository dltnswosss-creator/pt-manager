"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { CONSENT_TYPE_LABELS, type ConsentType } from "@/lib/types";
import { formatDate, cn } from "@/lib/utils";

type Consent = { type: string; agreed: boolean; agreedAt: string };

const TYPES: ConsentType[] = ["personal_info", "sensitive_health", "marketing_photo", "anonymous_stats"];

export default function ConsentPanel({ clientId, consents }: { clientId: number; consents: Consent[] }) {
  const router = useRouter();
  const [saving, setSaving] = useState<string | null>(null);

  const byType = new Map(consents.map((c) => [c.type, c]));

  const toggle = async (type: ConsentType, nextAgreed: boolean) => {
    setSaving(type);
    await fetch(`/api/clients/${clientId}/consents`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, agreed: nextAgreed }),
    });
    setSaving(null);
    router.refresh();
  };

  return (
    <div className="bg-gray-50 rounded-2xl p-5 space-y-1">
      <h4 className="text-sm font-semibold text-gray-700 mb-2">동의 현황</h4>
      {TYPES.map((type) => {
        const c = byType.get(type);
        const agreed = c?.agreed ?? false;
        return (
          <div key={type} className="flex items-center justify-between py-2 border-b border-gray-100 last:border-0">
            <div className="min-w-0">
              <p className="text-sm text-gray-800">{CONSENT_TYPE_LABELS[type]}</p>
              {c && <p className="text-[11px] text-gray-400">{agreed ? "동의" : "미동의/철회"} · {formatDate(c.agreedAt.slice(0, 10))}</p>}
            </div>
            <button
              type="button"
              disabled={saving === type}
              onClick={() => toggle(type, !agreed)}
              className={cn(
                "shrink-0 w-7 h-7 rounded-full border flex items-center justify-center transition-colors disabled:opacity-50",
                agreed ? "bg-emerald-500 border-emerald-500 text-white" : "border-gray-300 text-transparent"
              )}
              aria-label={`${CONSENT_TYPE_LABELS[type]} ${agreed ? "동의됨" : "미동의"}`}
            >
              <Check size={14} strokeWidth={3} />
            </button>
          </div>
        );
      })}
      <p className="text-[11px] text-gray-400 pt-2">건강정보(민감정보) 동의가 없으면 체력측정·체중 기록 입력이 제한됩니다.</p>
    </div>
  );
}
