/* ==========================================================================
   진주 붕빵지도 설정
   --------------------------------------------------------------------------
   1) 지금 그대로 쓰기 (미리보기 · 데모)
      두 값을 비워 두면 됩니다. 제보와 '있어요' 표시는 이 브라우저(localStorage)에만
      저장되고, 새로고침해도 남아 있습니다.

   2) 이웃과 함께 쓰기 (실시간 공유) — 지금 이 상태
      Supabase 프로젝트를 만들고 supabase-schema.sql → supabase-seed.sql 순서로
      실행한 뒤, 아래 두 값을 채웁니다. 값이 채워지면 자동으로 서버 저장 +
      20초마다 새 제보를 받아 옵니다.
      · SUPABASE_URL      : Project Settings → Data API 의 Project URL
      · SUPABASE_ANON_KEY : Project Settings → API Keys 의 anon public 키
        (anon 키는 공개되어도 되는 키입니다. 쓰기 권한은 RLS 정책으로 제한합니다.)
   ========================================================================== */

window.JBMAP_CONFIG = {
  SUPABASE_URL: "https://xymmuwplcfyjumjsaygz.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_vWVyrdQ8tBPLwnUEPWNguw_UCgWEdkf",

  POLL_MS: 20000,          // 새 제보 확인 주기(ms)
  LIVE_WINDOW_MIN: 180     // '있어요'를 실시간으로 볼 시간(분)
};
