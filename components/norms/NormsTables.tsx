"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import {
  formatAgeRange,
  GRIP_KNHANES,
  RELATIVE_GRIP_GRADES,
  VO2MAX_GRADES,
  PUSHUP_NORMS,
  WAIST_CUTOFF,
} from "@/lib/normsDisplay";
import RelativeGripCalculator from "./RelativeGripCalculator";

type Sex = "male" | "female";

function SexTabs({ sex, onChange }: { sex: Sex; onChange: (s: Sex) => void }) {
  return (
    <div className="inline-flex bg-gray-100 rounded-xl p-1 gap-1">
      {(["male", "female"] as const).map((s) => (
        <button
          key={s}
          onClick={() => onChange(s)}
          className={cn(
            "px-4 py-1.5 rounded-lg text-sm font-semibold transition-colors",
            sex === s ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"
          )}
        >
          {s === "male" ? "남성" : "여성"}
        </button>
      ))}
    </div>
  );
}

function Card({ title, source, note, children }: { title: string; source: string; note?: string; children: React.ReactNode }) {
  return (
    <div className="bg-gray-50 rounded-2xl p-4 space-y-3">
      <div>
        <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
        <p className="text-[11px] text-gray-400 mt-0.5">{source}</p>
      </div>
      <div className="overflow-x-auto">{children}</div>
      {note && <p className="text-xs text-gray-500">{note}</p>}
    </div>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  return <th className="pb-2 pr-4 text-left font-medium text-gray-400 whitespace-nowrap">{children}</th>;
}
function Td({ children, strong = false }: { children: React.ReactNode; strong?: boolean }) {
  return <td className={cn("py-1.5 pr-4 whitespace-nowrap", strong ? "font-semibold text-gray-900" : "text-gray-700")}>{children}</td>;
}

export default function NormsTables() {
  const [sex, setSex] = useState<Sex>("male");

  const gripRows = GRIP_KNHANES[sex];
  const relGripRows = RELATIVE_GRIP_GRADES[sex];
  const vo2Rows = VO2MAX_GRADES[sex];
  const pushupRows = PUSHUP_NORMS[sex];

  return (
    <div className="space-y-5">
      <SexTabs sex={sex} onChange={setSex} />

      <Card
        title="악력 또래 평균 (KNHANES)"
        source="Kim CR et al. PLoS One 2018 · 주사용 손 3회 평균"
        note="또래 비교 점수 z = (측정값 − 평균) ÷ 표준편차. z≥0 또래 평균 이상 · −1≤z<0 평균 근처 · z<−1 키워야 할 근력"
      >
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200">
              <Th>연령대</Th>
              <Th>평균(kg)</Th>
              <Th>표준편차</Th>
            </tr>
          </thead>
          <tbody>
            {gripRows.map((r) => (
              <tr key={r.age.join("-")} className="border-b border-gray-100 last:border-0">
                <Td strong>{formatAgeRange(r.age)}</Td>
                <Td>{r.mean}</Td>
                <Td>{r.sd}</Td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card
        title="상대악력 등급 (국민체력100)"
        source="[별표 3] 성인의 등급별 체력인증 기준 · 주사용 손 최고값 ÷ 체중 × 100"
        note="19~64세만 해당. 값 이상이면 해당 등급, 3등급 미만은 참고 등급 없음"
      >
        <div className="mb-3">
          <RelativeGripCalculator sex={sex} />
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200">
              <Th>연령대</Th>
              <Th>1등급 (상위 30%)</Th>
              <Th>2등급 (중간 이상)</Th>
              <Th>3등급</Th>
            </tr>
          </thead>
          <tbody>
            {relGripRows.map((r) => (
              <tr key={r.age.join("-")} className="border-b border-gray-100 last:border-0">
                <Td strong>{formatAgeRange(r.age)}</Td>
                <Td>{r.g1}%↑</Td>
                <Td>{r.g2}%↑</Td>
                <Td>{r.g3}%↑</Td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card
        title="심폐체력 VO2max 등급 (국민체력100)"
        source="[별표 3] 성인의 등급별 체력인증 기준 · 단위 ml/kg/min"
        note="19~64세만 해당. 이음PT는 Ebbeling 추정값을 대입한 참고 등급으로만 표시(국민체력100 공식 측정 아님)"
      >
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200">
              <Th>연령대</Th>
              <Th>1등급</Th>
              <Th>2등급</Th>
              <Th>3등급</Th>
            </tr>
          </thead>
          <tbody>
            {vo2Rows.map((r) => (
              <tr key={r.age.join("-")} className="border-b border-gray-100 last:border-0">
                <Td strong>{formatAgeRange(r.age)}</Td>
                <Td>{r.g1}↑</Td>
                <Td>{r.g2}↑</Td>
                <Td>{r.g3}↑</Td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card
        title="푸쉬업 등급 (ACSM/CSEP-PATH)"
        source="CSEP Physical Activity Training for Health 2판(2019) · 남 정자세 / 여 무릎 푸쉬업, 최소 반복 수"
        note="20~69세만 해당. '키워야 할 근력' = 보통(fair) 최솟값 미만"
      >
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200">
              <Th>연령대</Th>
              <Th>매우 우수</Th>
              <Th>우수</Th>
              <Th>좋음</Th>
              <Th>보통</Th>
            </tr>
          </thead>
          <tbody>
            {pushupRows.map((r) => (
              <tr key={r.age.join("-")} className="border-b border-gray-100 last:border-0">
                <Td strong>{formatAgeRange(r.age)}</Td>
                <Td>{r.excellent}회↑</Td>
                <Td>{r.very_good}회↑</Td>
                <Td>{r.good}회↑</Td>
                <Td>{r.fair}회↑</Td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card title="허리둘레 기준선" source="대한비만학회 2022 진료지침">
        <table className="w-full text-sm">
          <tbody>
            <tr className="border-b border-gray-100">
              <Td strong>남성</Td>
              <Td>{WAIST_CUTOFF.male_at_or_above}cm 이상</Td>
            </tr>
            <tr>
              <Td strong>여성</Td>
              <Td>{WAIST_CUTOFF.female_at_or_above}cm 이상</Td>
            </tr>
          </tbody>
        </table>
      </Card>
    </div>
  );
}
