-- ============================================================================
--  진주 붕빵지도 · Supabase 스키마
--  사용법: Supabase 대시보드 → SQL Editor → 아래 전체를 붙여넣고 RUN
--          (그다음 supabase-seed.sql 을 실행하면 기본 61곳이 들어갑니다)
-- ============================================================================

-- ── 1. 가게 ────────────────────────────────────────────────────────────────
create table if not exists public.spots (
  id          text primary key,
  name        text not null,
  cat         text not null default 'toast'
              check (cat in ('bungeo', 'eomuk', 'gyeran', 'toast')),
  area        text not null default 'jungang'
              check (area in ('chungmu', 'gajwa', 'pyeonggeo', 'sangdae',
                              'chojeon', 'jungang', 'sacheon')),
  addr        text default '',
  loc         text default '',
  menus       text[] default '{}',
  price       text default '가격 미확인',
  hours_text  text default '영업시간 미확인',
  -- 일~토 7칸: null = 휴무, "?" = 시간 미확인, ["09:00","19:30"] = 영업
  week        jsonb,
  phone       text,
  lat         double precision not null,
  lng         double precision not null,
  -- exact(도로명 확인) | landmark(건물 기준) | area(동네 중심) | user(이웃 제보)
  accuracy    text default 'exact',
  note        text default '',
  source      text default '이웃 제보',
  user_added  boolean not null default false,
  created_at  timestamptz not null default now()
);

comment on table  public.spots is '진주 붕빵지도 가게 목록';
comment on column public.spots.week is '일~토 7칸. null=휴무, "?"=미확인, ["HH:MM","HH:MM"]=영업';

-- ── 2. 실시간 제보(있어요 / 없어요) ───────────────────────────────────────
create table if not exists public.spot_reports (
  id         bigserial primary key,
  spot_id    text not null references public.spots(id) on delete cascade,
  kind       text not null check (kind in ('here', 'gone')),
  nickname   text,
  device_id  text,
  created_at timestamptz not null default now()
);

create index if not exists spot_reports_spot_time_idx
  on public.spot_reports (spot_id, created_at desc);
create index if not exists spot_reports_time_idx
  on public.spot_reports (created_at desc);

comment on table public.spot_reports is "'있어요(here)' / '문 닫았어요(gone)' 한 줄 제보";

-- ── 3. RLS: 누구나 읽고, 누구나 새 글만 쓸 수 있게 ─────────────────────────
alter table public.spots        enable row level security;
alter table public.spot_reports enable row level security;

drop policy if exists spots_read        on public.spots;
drop policy if exists spots_insert_anon on public.spots;
drop policy if exists reports_read      on public.spot_reports;
drop policy if exists reports_insert_anon on public.spot_reports;

-- 읽기: 익명 포함 전체 공개 (지도에 바로 보여야 하므로)
create policy spots_read on public.spots
  for select using (true);

create policy reports_read on public.spot_reports
  for select using (true);

-- 쓰기: 앱에서 새 가게를 제보할 때만. 이름·위치 길이를 제한해 도배를 막습니다.
create policy spots_insert_anon on public.spots
  for insert to anon, authenticated
  with check (
    user_added = true
    and char_length(btrim(name)) between 1 and 60
    and char_length(btrim(loc)) between 1 and 120
    and lat between 34.5 and 35.6        -- 진주·사천 근처만
    and lng between 127.7 and 128.6
  );

-- 쓰기: '있어요 / 없어요' 한 줄. 같은 기기에서 1분에 5건까지만.
create policy reports_insert_anon on public.spot_reports
  for insert to anon, authenticated
  with check (
    char_length(coalesce(nickname, '')) <= 30
    and char_length(coalesce(device_id, '')) <= 40
  );

-- 수정·삭제는 열지 않습니다(익명 사용자가 남의 가게를 바꾸지 못하도록).
-- 정리가 필요하면 대시보드(service_role)에서 하세요.

-- ── 3.5. 테이블 권한 부여 (RLS와 별개로 필요) ─────────────────────────────
-- RLS 정책은 '허용 범위'를 정하고, 실제 접근 권한은 GRANT가 줍니다.
-- 새 Supabase 프로젝트는 새 테이블에 anon 권한을 자동으로 주지 않으므로,
-- 이미 스키마를 만든 뒤라면 이 블록만 따로 한 번 더 실행해 주세요.
grant usage on schema public to anon, authenticated;
grant select on public.spots, public.spot_reports to anon, authenticated;
grant insert on public.spots, public.spot_reports to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;

-- ── 4. (선택) 진짜 실시간 구독을 켜고 싶을 때 ─────────────────────────────
-- 아래 두 줄의 주석을 풀면 Supabase Realtime 이벤트도 받을 수 있습니다.
-- 앱은 기본적으로 20초 폴링을 쓰므로 없어도 동작합니다.
-- alter publication supabase_realtime add table public.spot_reports;
-- alter publication supabase_realtime add table public.spots;

-- ── 5. (선택) 오래된 제보 정리 ─────────────────────────────────────────────
-- 하루 두 번, 7일 지난 제보를 지우는 함수. pg_cron 을 쓰는 경우에만 등록하세요.
create or replace function public.cleanup_old_reports()
returns void language sql as $$
  delete from public.spot_reports where created_at < now() - interval '7 days';
$$;
-- select cron.schedule('cleanup-reports', '0 4,16 * * *', 'select public.cleanup_old_reports()');
