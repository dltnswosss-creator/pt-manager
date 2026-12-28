-- 회원 이름 끝의 "님" 제거 (화면·노션에서 "OOO님님"으로 보이던 문제). 이름이 "님"뿐이면 그대로 둔다.
UPDATE "Client" SET "name" = btrim(regexp_replace("name", '\s*님\s*$', ''))
WHERE "name" ~ '님\s*$' AND btrim(regexp_replace("name", '\s*님\s*$', '')) <> '';

UPDATE "TrialReport" SET "name" = btrim(regexp_replace("name", '\s*님\s*$', ''))
WHERE "name" ~ '님\s*$' AND btrim(regexp_replace("name", '\s*님\s*$', '')) <> '';
