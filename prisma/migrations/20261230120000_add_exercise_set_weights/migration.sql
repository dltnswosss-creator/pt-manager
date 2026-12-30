-- 세트마다 중량이 다를 때만 "10/12/12"로 저장 (weight는 가장 무거운 세트). 기존 기록은 NULL 그대로
ALTER TABLE "Exercise" ADD COLUMN "setWeights" TEXT;
