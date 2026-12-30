"use client";

import { repsBoxes, setRepsBox } from "@/lib/setReps";

// 세트 수만큼 횟수 칸을 나눠 보여준다. 값은 지금까지처럼 "15/15/12" 한 줄로 주고받는다
export default function SetRepsInput({ sets, reps, onChange }: {
  sets: string;
  reps: string;
  onChange: (reps: string) => void;
}) {
  const boxes = repsBoxes(sets, reps);
  const multi = boxes.length > 1;

  // 1세트만 적고 넘어가면 나머지 세트도 같은 횟수로 채운다 (다르면 그 칸만 고치면 됨)
  const fillRest = () => {
    if (multi && boxes[0].trim() && boxes.slice(1).every((b) => !b.trim())) onChange(boxes[0].trim());
  };

  return (
    <div className="space-y-1">
      <p className="text-[10px] font-medium text-gray-400 text-center">{multi ? "세트별 횟수" : "횟수"}</p>
      <div className={multi ? "grid grid-cols-4 gap-2" : ""}>
        {boxes.map((value, i) => (
          <label key={i} className="block">
            <input
              type="text"
              value={value}
              aria-label={multi ? `${i + 1}세트 횟수` : "횟수"}
              onChange={(e) => onChange(setRepsBox(sets, reps, i, e.target.value))}
              onFocus={(e) => e.target.select()}
              onBlur={i === 0 ? fillRest : undefined}
              placeholder={multi ? "-" : "12"}
              className="w-full min-w-0 px-1 py-2.5 border border-gray-200 rounded-xl text-sm text-center text-gray-900 placeholder-gray-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition bg-white"
            />
            {multi && <span className="mt-0.5 block text-[10px] text-gray-400 text-center">{i + 1}세트</span>}
          </label>
        ))}
      </div>
    </div>
  );
}
