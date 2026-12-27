# 🐟 진주 붕빵지도

진주·사천의 붕어빵, 호떡, 어묵, 계란빵, 토스트 노점을 **지도에서 한눈에** 보고,
동네 이웃이 **"지금 있어요"** 를 남겨 실시간으로 확인하는 모바일 우선 웹앱입니다.
당근 카페 `진주 붕빵·분식·길거리간식 지도`의 모음글(2026-12-05, 38곳)과 이후 제보·카페 글(2026-12-27까지)을 합쳐
**118곳**을 담았습니다.

- 프레임워크·빌드 없음: 정적 파일 그대로 올리면 끝 (Netlify / Vercel / GitHub Pages)
- 지도: Leaflet + OpenStreetMap (API 키 불필요, `vendor/`에 라이브러리 동봉)
- 저장: 기본은 브라우저 `localStorage` → `config.js`에 Supabase 키를 넣으면 서버 공유 + 20초 폴링

---

## 1. 파일 구성

```
jinju-bungbbang-map/
├── index.html            화면 뼈대 (헤더 · 지도 · 목록 · 필터 시트 · 제보 모달)
├── style.css             디자인 (크림 아이보리 + 캐러멜 + 팥 브라운 + 세이지 민트)
├── app.js                상태 계산 · 지도 마커/클러스터 · 필터 · 제보 · 저장소
├── data.js               가게 118곳 데이터 (좌표 · 메뉴 · 가격 · 영업시간)
├── config.js             Supabase URL/키 설정 (연결됨: 실시간 공유 모드)
├── supabase-schema.sql   테이블 + RLS 정책
├── supabase-seed.sql     초기 시드 61곳 넣기 (여러 번 실행해도 안전)
├── supabase-update-coords.sql              기본 가게 좌표 정정 SQL (대시보드에서 수동 실행)
├── supabase-cleanup-user-reports-2026-12-27.sql  앱 제보 중복 정리 SQL (대시보드에서 수동 실행)
└── vendor/               Leaflet 1.9.4 (js · css · 이미지)
```

데이터 생성·좌표 확인·화면 검증용 스크립트(`build_data.py`, `geocode*.py`, `tools/`)와
검증 스크린샷(`preview_*.png`)은 개발 PC에만 두고 저장소에는 올리지 않습니다(`.gitignore`).

### 화면 구성

- **헤더**: `🐟 진주 붕빵지도` + 도장 모양 실시간 배지 → 최근 3시간 안에 `있어요`가 붙은 가게 수(없으면 오늘 영업 수)
- **실시간 띠**: 방금 올라온 제보를 4.5초마다 돌려서 보여 줌
- **툴바**: 검색(가게·메뉴·동네) · `필터` 버튼(적용 개수 배지) · `지도/목록` 뷰 전환
- **지도**: 메뉴별 이모지 핀(🐟 🍢 🥚 🍞) — 초록=지금 있어요, 주황=오늘 영업, 회색=휴무·미확인.
  멀리서 보면 가까운 핀은 숫자 클러스터로 묶이고, 누르면 그 일대가 확대됩니다.
- **핀 선택 카드**: 핀을 누르면 지도 밑에 그 가게 티켓 카드가 올라옵니다(가게명·동네/위치·메뉴 칩·가격·
  영업시간·상태 배지·`👍 있어요`/`문 닫음`·`🤍`·`✕`). 카드가 가리지 않게 핀 위치만큼 지도가 살짝 밀리고,
  `✕`나 지도 빈 곳을 누르면 닫힙니다. PC에서는 오른쪽 목록 카드도 같이 스크롤·강조됩니다.
- **목록**: 티켓 카드(뜯는 자국 · 스텁에 메뉴 아이콘) — 메뉴 칩, 위치, 가격, 영업시간,
  상태 배지, `👍 있어요` / `문 닫음` 리액션, `🤍` 즐겨찾기
- **탭**: 전체 / 오늘 영업 / 즐겨찾기
- **`＋ 가게 제보`**: 가게명·동네·메뉴·위치 설명·대표 메뉴·가격·메모를 넣으면 지도와 목록에 바로 추가

---

## 2. 그냥 열어 보기

```bash
cd jinju-bungbbang-map
python3 -m http.server 8000
# 브라우저에서 http://localhost:8000
```

`index.html`을 더블클릭해도 되지만, 이때는 지도 타일이 안 뜰 수 있어 간단한 서버로 여는 걸 권합니다.
키가 없어도 필터·검색·지도·제보·리액션이 모두 동작하고, 남긴 제보는 그 브라우저에 저장됩니다.

---

## 3. 배포하기 (셋 중 하나)

### ① Netlify Drop — 가장 빠름
1. https://app.netlify.com/drop 접속
2. `jinju-bungbbang-map` 폴더를 통째로 끌어다 놓기
3. `https://xxxx.netlify.app` 주소가 바로 생김 (로그인하면 주소 고정·이름 변경 가능)

### ② Vercel
```bash
npm i -g vercel
cd jinju-bungbbang-map
vercel            # 프레임워크: Other, 빌드 명령 없음, 출력 디렉터리: .
```

### ③ GitHub Pages
```bash
cd jinju-bungbbang-map
git init && git add . && git commit -m "진주 붕빵지도"
git remote add origin https://github.com/<계정>/jinju-bungbbang-map.git
git push -u origin main
# GitHub → Settings → Pages → Source: Deploy from a branch → main / (root)
```

배포 뒤 휴대폰에서 열고 **홈 화면에 추가**하면 앱처럼 전체 화면으로 뜹니다.
(아이콘·이름은 `index.html`의 `<title>`과 파비콘을 따라갑니다.)

---

## 4. 이웃과 실시간으로 쓰기 (Supabase 연결)

지금은 제보가 내 브라우저에만 쌓입니다. 여러 사람이 같이 쓰려면 5분이면 됩니다.

1. https://supabase.com 에서 새 프로젝트 만들기 (무료 플랜으로 충분)
2. 왼쪽 **SQL Editor** → `supabase-schema.sql` 내용 전체를 붙여넣고 **RUN**
3. 이어서 `supabase-seed.sql` 내용을 붙여넣고 **RUN** → 초기 61곳이 들어갑니다 (그 뒤 추가된 가게는 `data.js`에서 바로 보여요)
4. **Project Settings → Data API** 의 `Project URL`, **API Keys** 의 `anon public` 키를 복사
5. `config.js` 에 붙여넣기

```js
window.JBMAP_CONFIG = {
  SUPABASE_URL: "https://abcdefgh.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOi...",
  POLL_MS: 20000,
  LIVE_WINDOW_MIN: 180
};
```

6. 다시 배포(또는 새로고침) → 이제 `있어요`·제보가 모든 사람에게 보입니다.

### 안전장치

- `anon` 키는 원래 공개되는 키입니다. 위험한 건 **권한**이고, 그건 RLS가 막습니다.
- `spots`, `spot_reports` 모두 **읽기만 공개**, **쓰기는 INSERT만** 허용 (수정·삭제 정책 없음)
- 제보 INSERT에는 길이 제한과 **진주·사천 근처 좌표만** 통과하는 조건이 걸려 있습니다
- 정리가 필요하면 대시보드(service_role)에서 하세요. `cleanup_old_reports()` 함수도 넣어 두었습니다.
- 7일 지난 제보 자동 삭제는 `pg_cron`을 쓰는 경우에만 주석을 풀어 등록하세요.

### 실시간성을 더 높이려면

기본은 **20초마다 새 제보 확인(폴링)** 입니다. Supabase Realtime을 쓰고 싶다면
`schema.sql` 마지막의 `alter publication supabase_realtime ...` 두 줄의 주석을 풀고,
`app.js`의 `setInterval(pollReports, POLL_MS)` 부분을 Realtime 구독으로 바꾸면 됩니다.

---

## 5. 데이터 고치기

### 가게 정보(이름·가격·영업시간) 바꾸기

- **Supabase 연결 전**: `data.js`에서 해당 항목을 직접 고칩니다.
  `week`는 일~토 7칸이고 `null`=휴무, `"?"`=시간 미확인, `["09:00","19:30"]`=영업입니다.
- **연결 후**: Supabase **Table Editor → spots** 에서 고치면 새로고침 즉시 반영됩니다.
  `supabase-seed.sql`은 id 기준 upsert라, 파일을 고쳐 다시 실행해도 안전합니다.
- 이웃이 앱에서 제보한 가게는 `spots.user_added = true` 로 들어옵니다. 확인해서 좌표만 정확히 잡아 주면 됩니다.

### 좌표 정확도 (`accuracy`)

| 값 | 뜻 |
|---|---|
| `exact` | 도로명 주소를 지오코딩해 확인 |
| `landmark` | 건물·랜드마크(공영주차장, 학교 앞 등) 기준 |
| `area` | 동네 중심에 표시 (노점 위치가 계속 바뀌는 곳) |
| `user` | 앱에서 이웃이 제보 (동네 중심으로 표시) |

모든 좌표는 카카오맵/구글 지오코딩으로 확인해 진주·사천 안에 실제로 있는 위치입니다.
같은 건물에 핀이 겹치면 화면에서만 20m 안쪽으로 살짝 밀어 보여 줍니다(데이터는 그대로).

---

## 6. 동작 규칙(상태 계산)

- `있어요` 제보는 **3시간** 동안 유효합니다 (`LIVE_WINDOW_MIN`).
- 가장 최근 제보가 `문 닫음`이면 상태가 "방금 문 닫았대요"로 바뀝니다.
- 영업시간(`week`)과 지금 시각을 비교해 `오늘 영업 중` / `오늘 휴무` / `영업 전` / `영업 종료`를 계산합니다.
- 영업시간을 모르는 노점은 **회색(미확인)** 으로 두고, 지어내지 않습니다.
- 화면은 1분마다 상태만 다시 칠합니다(지도는 그대로, 팝업이 닫히지 않게).

---

## 7. 알려진 한계

- **노점·트럭은 자리와 시간이 자주 바뀝니다.** 크레페 트럭, 호떡 트럭처럼 요일별로 이동하는 곳은
  카드 메모에 그 사실을 적어 두었습니다. 방문 전 `있어요` 제보를 확인하세요.
- 가격·영업시간이 **"미확인"** 인 곳이 꽤 있습니다. 모음글에 없던 정보라 비워 둔 것이니,
  현장에서 확인되면 카페 댓글이나 앱 제보로 채워 주세요.
- 지도 타일은 OpenStreetMap 무료 서버를 씁니다. 하루 수천 명 수준의 동네 앱에는 충분하지만,
  크게 커지면 타일 제공처(예: MapTiler, Stadia) 키로 바꾸는 게 좋습니다. `app.js`의 `L.tileLayer` 한 줄만 고치면 됩니다.
- 카페 게시글에는 외부 링크를 넣는 것이 당근 정책상 문제가 될 수 있습니다.
  지도 링크는 **카페 소개·프로필 등 정책상 허용되는 자리**에만 넣고, 게시글 본문에는 넣지 마세요.

---

## 8. 개발용 스크립트 (저장소 미포함)

> 아래 스크립트는 로컬 개발용이라 공개 저장소에는 들어 있지 않습니다. 로컬 폴더에서만 쓰세요.

```bash
python3 geocode.py            # 가게 후보지 좌표 확인 (maps CLI)
python3 build_data.py         # 표로 정리한 내용 → data.js 생성
python3 tools/check.py        # 로컬 서버 띄우고 화면·기능 검증 + 미리보기 스크린샷
```

`tools/check.py`는 전체 가게 렌더, 검색, 필터(카테고리·동네), 클러스터 확대, `있어요` 반응,
즐겨찾기, 제보 등록, 마커 팝업, 뷰 전환을 자동으로 확인합니다.
(개발 PC에 `pip install playwright && playwright install chromium` 이 필요합니다.
`geocode.py`는 이 저장소를 만든 환경의 `maps` 명령을 쓰므로, 다른 곳에서는 좌표를 직접 고치면 됩니다.)
