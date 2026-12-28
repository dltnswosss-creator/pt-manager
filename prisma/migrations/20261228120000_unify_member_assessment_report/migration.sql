-- 회원 움직임 평가를 체험 리포트와 같은 도구(TrialReport)로 통일
ALTER TABLE "TrialReport" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'trial';
ALTER TABLE "TrialReport" ADD COLUMN "clientId" INTEGER;

CREATE INDEX "TrialReport_clientId_idx" ON "TrialReport"("clientId");

ALTER TABLE "TrialReport" ADD CONSTRAINT "TrialReport_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 예전 회원 평가(MovementAssessment)를 새 형식으로 옮긴다. 원본 테이블은 지우지 않는다.
-- 고정 6항목 → 평가지 "기본 움직임" 그룹 (good→good, mid→mid, care→bad), comment → note
INSERT INTO "TrialReport" ("name", "date", "kind", "clientId", "content", "createdAt", "updatedAt")
SELECT
  c."name",
  m."date",
  'member',
  m."clientId",
  jsonb_build_object(
    'tests', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'group', '기본 움직임',
          'name', it->>'name',
          'result', CASE it->>'status' WHEN 'good' THEN 'good' WHEN 'mid' THEN 'mid' WHEN 'care' THEN 'bad' ELSE '' END,
          'note', COALESCE(it->>'comment', '')
        ) ORDER BY ord)
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(m."items") = 'array' THEN m."items" ELSE '[]'::jsonb END) WITH ORDINALITY AS t(it, ord)
    ), '[]'::jsonb),
    'strengths', CASE WHEN jsonb_typeof(m."strengths") = 'array' THEN m."strengths" ELSE '[]'::jsonb END,
    'states', '[]'::jsonb,
    'notes', '[]'::jsonb,
    'causes', '[]'::jsonb,
    'priorities', CASE WHEN jsonb_typeof(m."priorities") = 'array' THEN m."priorities" ELSE '[]'::jsonb END,
    'goal', COALESCE(m."goal", ''),
    'stages', CASE WHEN jsonb_typeof(m."stages") = 'array' THEN m."stages" ELSE '[]'::jsonb END
  ),
  m."createdAt",
  m."updatedAt"
FROM "MovementAssessment" m
JOIN "Client" c ON c."id" = m."clientId"
ORDER BY m."id";
