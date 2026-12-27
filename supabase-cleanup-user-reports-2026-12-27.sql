-- ============================================================================
--  진주 붕빵지도 · 앱 '가게 제보'로 들어온 중복 제보 정리 (2026-12-27)
--  앱의 anon 키로는 spots 삭제 권한이 없어(HTTP 401) 여기서는 SQL로만 지웁니다.
--  사용법: Supabase 대시보드 → SQL Editor → 아래 전체 붙여넣고 RUN.
--
--  배경: 12/17~12/24 앱의 '+ 가게 제보'로 들어온 6건은 모두 동네 중심 좌표
--  (상대동 35.188,128.116 / 중앙 35.193,128.084)에 찍혀 있고, 일부는 같은 가게가 두 번 올라가 있어요.
--  data.js 에 정확한 좌표로 다시 등록한 가게와 겹치는 5건을 지웁니다.
--  (코피치 u_my0wcyh7 은 노점 위치를 확인하지 못해 그대로 둡니다.)
-- ============================================================================

-- 1) 중복 가게 5건 삭제
delete from public.spots where id in (
  'u_mxr68c6t',  -- 아몽즈커피 붕어빵 → data.js '금빛잉어빵 (공단광장)' (아몽즈커피 상대점 앞 35.179486,128.114999)
  'u_mxswcae7',  -- 아몽즈커피 붕어빵(중복) → 위와 같은 가게
  'u_mxvr15mt',  -- 경대 칠암캠 정문 메가커피 → 기존 '칠암동 메가커피 앞 쌀 잉어빵'(chilam, 35.17981,128.091059)과 같은 자리
  'u_mxvr45fb',  -- 엘에스 → data.js '엘에스슈퍼 상봉점 앞 붕어빵' (상봉대룡길 22 35.20146,128.06847)
  'u_mxvrf7l0'   -- 엘에스슈퍼(중복) → 위와 같은 가게
);

-- 2) 지운 가게에 달려 있던 '있어요' 기록도 함께 정리
delete from public.spot_reports where spot_id in (
  'u_mxr68c6t', 'u_mxswcae7', 'u_mxvr15mt', 'u_mxvr45fb', 'u_mxvrf7l0'
);

-- 확인: select id, name, user_added, lat, lng from public.spots where user_added = true order by created_at;
-- 확인: select spot_id, count(*) from public.spot_reports where spot_id like 'u_%' group by spot_id;
