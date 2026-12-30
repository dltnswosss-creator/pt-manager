"use client";

import { repsBoxes, setRepsBox } from "@/lib/setReps";

const INPUT =
  "w-full min-w-0 px-1 py-2.5 border border-gray-200 rounded-xl text-sm text-center text-gray-900 placeholder-gray-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition bg-white";

// 세트마다 한 줄씩 중량·횟수를 적는다. 값은 "20/25/25", "12/12/10" 한 줄로 주고받는다 (모두 같으면 "25")
export default function SetRowsInput({ sets, weight, reps, unit, onWeight, onReps }: {
  sets: string;
  weight: string;
  reps: string;
  unit: string;
  onWeight: (weight: string) => void;
  onReps: (reps: string) => void;
}) {
  const weights = repsBoxes(sets, weight);
  const counts = repsBoxes(sets, reps);
  const multi = weights.length > 1;

  // 1세트만 적고 넘어가면 나머지 세트도 같은 값으로 채운다 (다르면 그 칸만 고치면 됨)
  const fillRest = (boxes: string[], onChange: (v: string) => void) => {
    if (multi && boxes[0].trim() && boxes.slice(1).every((b) => !b.trim())) onChange(boxes[0].trim());
  };

  return (
    <div className="grid grid-cols-[2.5rem_1fr_1fr] items-center gap-x-2 gap-y-1.5">
      <span />
      <p className="text-[10px] font-medium text-gray-400 text-center">중량({unit})</p>
      <p className="text-[10px] font-medium text-gray-400 text-center">횟수</p>
      {weights.map((w, i) => {
        const label = multi || sets === "1" ? `${i + 1}세트` : "세트당";
        return (
          <div key={i} className="contents">
            <span className="text-xs text-gray-500">{label}</span>
            <input
              type="text"
              inputMode="decimal"
              value={w}
              aria-label={`${label} 중량`}
              onChange={(e) => onWeight(setRepsBox(sets, weight, i, e.target.value.replace(multi ? /[^\d.]/g : /[^\d./?]/g, "")))}
              onFocus={(e) => e.target.select()}
              onBlur={i === 0 ? () => fillRest(weights, onWeight) : undefined}
              placeholder={multi ? "-" : "60"}
              className={INPUT}
            />
            <input
              type="text"
              value={counts[i]}
              aria-label={`${label} 횟수`}
              onChange={(e) => onReps(setRepsBox(sets, reps, i, e.target.value))}
              onFocus={(e) => e.target.select()}
              onBlur={i === 0 ? () => fillRest(counts, onReps) : undefined}
              placeholder={multi ? "-" : "12"}
              className={INPUT}
            />
          </div>
        );
      })}
    </div>
  );
}
