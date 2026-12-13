-- ============================================================================
--  진주 붕빵지도 · 기본 가게 좌표 정정 (2026-12-10, 2026-12-13 갱신)
--  앱의 anon 키로는 spots UPDATE 권한이 없어(HTTP 401 / 42501) 여기서는 SQL로만 고칩니다.
--  사용법: Supabase 대시보드 → SQL Editor → 아래 전체 붙여넣고 RUN.
--  (앱은 user_added=false인 기본 가게를 data.js 좌표로 먼저 표시하므로, 이 SQL은 서버 기록 정리용입니다.)
-- ============================================================================

update public.spots set name='초전동 엠코타운 크레페 트럭', addr='초북로 77 (엠코타운 더이스턴파크 정문)', loc='초전동 · 엠코타운 더이스턴파크 정문 GS25 옆', accuracy='exact', lat=35.21275, lng=128.10835, note='월요일은 서진주 먹자골목, 주말엔 순천 등 다른 지역으로 가요.' where id='crepe';
update public.spots set name='중앙시장 입구 먹을래싸갈래 앞', addr='진주대로1070번길 3 (중앙시장 입구)', loc='중앙시장 입구 · 먹을래싸갈래 앞', accuracy='landmark', lat=35.195094, lng=128.083917, note='먹을래싸갈래(진주대로1070번길 3) 앞 자리예요.' where id='meokeullae';
update public.spots set name='땅콩당 인생땅콩빵 (본점)', addr='진주대로 1074 1층 (대안동)', loc='중앙시장 인근 · 진주대로 1074 1층', accuracy='exact', lat=35.195453, lng=128.083744, note='본점 주소는 진주대로 1074 1층(대안동)이에요.' where id='peanut_pyeong';
update public.spots set name='수정동 분식박스', addr='장대로 78 1층 (수정동)', loc='수정동 장대로 78 · 붕호빵까지 있는 집', accuracy='exact', lat=35.198117, lng=128.086475, note='모음글 댓글로 들어온 제보예요.' where id='bunsikbox';
update public.spots set name='초전동 맛ket 붕어빵', addr='초장로114번길 10 1층 (초전동)', loc='초전동 · 초장로114번길 10 (맛켓)', accuracy='exact', lat=35.209606, lng=128.110362, note='' where id='matket';
update public.spots set name='초전동 왕씨앗호떡차', addr='초장로 (초전 해모로4단지 앞)', loc='화요일 해모로4 정문 앞 · 일요일 힐스 정문 맞은편', accuracy='landmark', lat=35.21234, lng=128.10861, note='요일마다 자리가 바뀌는 트럭이에요. 화요일은 해모로4단지 앞 초장로 도로변이에요.' where id='hotteoktruck';
update public.spots set name='충무공동 행복한붕어빵', addr='소호로19번길 11', loc='혁신도시 · 중흥에스클래스 더프라임 상가B동 1층 (더벤티 옆)', accuracy='landmark', lat=35.16823, lng=128.13343, note='2026년 10월 30일 문 연 새 가게예요. 상가B동 1층(더벤티 옆) 도로변 좌표입니다.' where id='haengbok';
update public.spots set name='중흥 12단지 요거엔 붕어빵', addr='소호로19번길 11', loc='혁신도시 중흥 12단지 상가B동 1층 (파리바게뜨 건너편)', accuracy='exact', lat=35.168188, lng=128.13342, note='카카오맵 등록 위치(상가B동 1층) 기준이에요. 단지 안쪽이 아니라 103동 왼쪽 도로변이에요.' where id='yogeoen';
update public.spots set name='충무공동 소금빵 트럭', addr='사들로17번길 (대방노블랜드 후문 앞)', loc='혁신도시 · 대방노블랜드 후문과 LH8단지 사이 도로변', accuracy='landmark', lat=35.17269, lng=128.14714, note='요일마다 자리가 바뀌어요. 단지 안이 아니라 두 단지 사이 사들로17번길 도로변이에요.' where id='saltbread';

-- 확인: select id,name,addr,accuracy,lat,lng from public.spots where id in ('crepe', 'meokeullae', 'peanut_pyeong', 'bunsikbox', 'matket', 'hotteoktruck', 'haengbok', 'yogeoen', 'saltbread');
