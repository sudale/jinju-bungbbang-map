/* ==========================================================================
   진주 붕빵지도 — app.js
   · 카페 모음글(38곳) + 이후 제보를 정리한 60여 곳을 지도·목록으로 보여줍니다.
   · Supabase 키가 config.js에 채워지면 REST로 읽고 쓰고, 비어 있으면
     localStorage에 저장해 그대로 동작합니다(미리보기용).
   ========================================================================== */
(function () {
  'use strict';

  /* ─────────────────────────  설정  ───────────────────────── */
  var CFG = window.JBMAP_CONFIG || {};
  var LIVE_WIN = (CFG.LIVE_WINDOW_MIN || 180) * 60000;   // '있어요' 유효 시간
  var POLL_MS = CFG.POLL_MS || 20000;
  var SB_URL = (CFG.SUPABASE_URL || '').replace(/\/+$/, '');
  var SB_KEY = CFG.SUPABASE_ANON_KEY || '';
  var REMOTE = !!(SB_URL && SB_KEY);

  var WEEK = ['일', '월', '화', '수', '목', '금', '토'];

  var CATS = [
    { id: 'all',    label: '전체',            short: '전체',        stub: '전체',   emoji: '✨' },
    { id: 'bungeo', label: '붕어빵·호떡',      short: '붕어빵·호떡',  stub: '붕어빵',  emoji: '🐟' },
    { id: 'eomuk',  label: '어묵·떡볶이',      short: '어묵·떡볶이',  stub: '어묵',    emoji: '🍢' },
    { id: 'gyeran', label: '계란빵·타코야끼',  short: '계란빵',      stub: '계란빵',  emoji: '🥚' },
    { id: 'toast',  label: '토스트·만두·기타',  short: '토스트·기타',  stub: '토스트',  emoji: '🍞' }
  ];
  var CAT_BY = {};
  CATS.forEach(function (c) { CAT_BY[c.id] = c; });

  var AREAS = [
    { id: 'all',       label: '전체 진주·사천', center: [35.185, 128.095] },
    { id: 'chungmu',   label: '충무공·혁신',    center: [35.172, 128.138] },
    { id: 'gajwa',     label: '가좌·호탄',      center: [35.157, 128.110] },
    { id: 'pyeonggeo', label: '평거·신안',      center: [35.175, 128.064] },
    { id: 'sangdae',   label: '상대·하대',      center: [35.188, 128.116] },
    { id: 'chojeon',   label: '초전·금산',      center: [35.207, 128.118] },
    { id: 'jungang',   label: '중앙·이현·기타',  center: [35.193, 128.084] },
    { id: 'sacheon',   label: '사천',           center: [35.084, 128.089] }
  ];
  var AREA_BY = {};
  AREAS.forEach(function (a) { AREA_BY[a.id] = a; });

  /* ─────────────────────────  작은 도구들  ───────────────────────── */
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var LS = {
    get: function (k, dflt) {
      try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : dflt; }
      catch (e) { return dflt; }
    },
    set: function (k, v) {
      try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
    }
  };
  var KEY = {
    rep:  'jbmap.reports.v1',
    spot: 'jbmap.spots.v1',
    fav:  'jbmap.favs.v1',
    own:  'jbmap.own.v1',
    dev:  'jbmap.device.v1'
  };

  function deviceId() {
    var id = LS.get(KEY.dev, null);
    if (!id) {
      id = 'd_' + (window.crypto && crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '').slice(0, 20)
        : Math.random().toString(36).slice(2) + Date.now().toString(36));
      LS.set(KEY.dev, id);
    }
    return id;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function ago(ts) {
    var d = Math.max(0, Date.now() - ts);
    if (d < 60000) return '방금';
    if (d < 3600000) return Math.floor(d / 60000) + '분 전';
    if (d < 86400000) return Math.floor(d / 3600000) + '시간 전';
    return Math.floor(d / 86400000) + '일 전';
  }

  function toMin(hhmm) {
    if (typeof hhmm !== 'string' || hhmm.indexOf(':') < 0) return null;
    var p = hhmm.split(':');
    return (+p[0]) * 60 + (+p[1]);
  }

  function clock(hhmm) {
    var m = toMin(hhmm);
    if (m == null) return hhmm;
    var h = Math.floor(m / 60), mm = m % 60;
    if (m === 1440) return '24:00';
    var ampm = h < 12 ? '오전' : '오후';
    var h12 = h % 12; if (h12 === 0) h12 = 12;
    return ampm + ' ' + h12 + (mm ? ':' + (mm < 10 ? '0' + mm : mm) : '시');
  }

  /* ─────────────────────────  저장소  ───────────────────────── */
  var store = {
    reports: {},    // spotId -> [{kind, at, nick}]  (최신순)
    custom: [],     // 이웃이 제보한 가게
    favs: {},
    own: {},        // 내가 마지막으로 누른 리액션

    loadLocal: function () {
      store.reports = LS.get(KEY.rep, {});
      store.custom = LS.get(KEY.spot, []);
      store.favs = LS.get(KEY.fav, {});
      store.own = LS.get(KEY.own, {});
      store.prune();
    },

    prune: function () {
      var cutoff = Date.now() - 8 * 86400000;
      Object.keys(store.reports).forEach(function (id) {
        var list = (store.reports[id] || []).filter(function (r) { return r.at > cutoff; }).slice(0, 12);
        if (list.length) store.reports[id] = list; else delete store.reports[id];
      });
    },

    saveLocal: function () {
      LS.set(KEY.rep, store.reports);
      LS.set(KEY.spot, store.custom);
      LS.set(KEY.fav, store.favs);
      LS.set(KEY.own, store.own);
    },

    addReport: function (spotId, kind) {
      var now = Date.now();
      (store.reports[spotId] = store.reports[spotId] || []).unshift({ kind: kind, at: now });
      store.own[spotId] = { kind: kind, at: now };
      store.saveLocal();
      if (REMOTE) {
        sb('spot_reports', {
          method: 'POST',
          body: JSON.stringify({ spot_id: spotId, kind: kind, nickname: null, device_id: deviceId() })
        }).catch(function () { /* 오프라인이면 로컬 기록만 남깁니다 */ });
      }
    },

    addSpot: function (spot) {
      store.custom.unshift(spot);
      store.saveLocal();
      if (REMOTE) {
        sb('spots', {
          method: 'POST',
          body: JSON.stringify({
            id: spot.id, name: spot.name, cat: spot.cat, area: spot.area,
            addr: spot.addr || '', loc: spot.loc, menus: spot.menus,
            price: spot.price, hours_text: spot.hoursText, week: null,
            lat: spot.lat, lng: spot.lng, accuracy: 'user',
            note: spot.note || '', source: '이웃 제보', user_added: true
          })
        }).catch(function () {});
      }
    },

    toggleFav: function (id) {
      if (store.favs[id]) delete store.favs[id]; else store.favs[id] = 1;
      LS.set(KEY.fav, store.favs);
      return !!store.favs[id];
    }
  };

  /* 숫자를 넣고 오프라인에서도 앱이 완전히 동작하도록 폴백합니다. */
  function sb(path, opts) {
    var o = opts || {};
    var headers = {
      'apikey': SB_KEY,
      'Authorization': 'Bearer ' + SB_KEY,
      'Content-Type': 'application/json'
    };
    if (o.method === 'POST') headers['Prefer'] = 'return=minimal';
    return fetch(SB_URL + '/rest/v1/' + path, {
      method: o.method || 'GET',
      headers: headers,
      body: o.body
    }).then(function (r) {
      if (!r.ok) throw new Error('supabase ' + r.status);
      return r.status === 204 ? null : r.json();
    });
  }

  function rowToSpot(r) {
    return {
      id: r.id, name: r.name, cat: r.cat || 'toast', area: r.area || 'jungang',
      addr: r.addr || '', loc: r.loc || '', menus: r.menus || [],
      price: r.price || '가격 미확인', hoursText: r.hours_text || '영업시간 미확인',
      week: r.week || null, phone: r.phone || null, note: r.note || '',
      src: r.source || '이웃 제보', acc: r.accuracy || 'user',
      lat: +r.lat, lng: +r.lng, userAdded: !!r.user_added
    };
  }

  var remoteReady = false;

  function loadRemote() {
    if (!REMOTE) return Promise.resolve();
    return Promise.all([
      sb('spots?select=*&order=created_at.asc&limit=500'),
      sb('spot_reports?select=*&order=created_at.desc&limit=400')
    ]).then(function (res) {
      var rows = res[0] || [];
      var byId = {};
      rows.forEach(function (r) { if (isFinite(+r.lat) && isFinite(+r.lng)) byId[r.id] = rowToSpot(r); });

      /* 기본 등록 가게(data.js)는 서버 행보다 data.js 쪽을 먼저 믿습니다.
         서버의 기본 행은 수정 권한이 없어 좌표를 고칠 수 없기 때문입니다.
         이웃이 새로 제보한 가게(user_added)만 서버 값을 그대로 씁니다. */
      var baseById = {};
      (window.SPOTS || []).forEach(function (s) { baseById[s.id] = s; });

      var merged = [], seen = {};
      Object.keys(byId).forEach(function (k) {
        var remote = byId[k], base = baseById[k];
        merged.push(!remote.userAdded && base ? base : remote);
        seen[k] = 1;
      });
      // 원격 목록에 없는 기본 데이터는 그대로 남겨 둡니다(시드 전에도 완전하게 보이도록).
      (window.SPOTS || []).forEach(function (s) { if (!seen[s.id]) merged.push(s); });

      var reps = {};
      (res[1] || []).forEach(function (r) {
        var t = Date.parse(r.created_at);
        (reps[r.spot_id] = reps[r.spot_id] || []).push({ kind: r.kind, at: isNaN(t) ? Date.now() : t, nick: r.nickname });
      });
      Object.keys(reps).forEach(function (k) { reps[k].sort(function (a, b) { return b.at - a.at; }); });

      store.reports = reps;
      var serverSpots = merged.filter(function (s) { return s.userAdded; });
      store.custom = serverSpots;
      state.spots = merged;
      remoteReady = true;
    }).catch(function () {
      remoteReady = false;   // 연결 실패 → 기본 데이터 + 로컬 저장으로 계속
    });
  }

  function pollReports() {
    if (!REMOTE || !remoteReady || document.hidden) return;
    var since = new Date(Date.now() - 6 * 3600000).toISOString();
    sb('spot_reports?select=*&created_at=gte.' + encodeURIComponent(since) + '&order=created_at.desc&limit=200')
      .then(function (rows) {
        var reps = {};
        (rows || []).forEach(function (r) {
          var t = Date.parse(r.created_at);
          (reps[r.spot_id] = reps[r.spot_id] || []).push({ kind: r.kind, at: isNaN(t) ? Date.now() : t, nick: r.nickname });
        });
        Object.keys(reps).forEach(function (k) { reps[k].sort(function (a, b) { return b.at - a.at; }); });
        // 원격에서 받은 최근 기록을 로컬 기록과 합칩니다.
        Object.keys(reps).forEach(function (k) {
          var seen = {};
          (reps[k] || []).forEach(function (r) { seen[r.at + r.kind] = 1; });
          (store.reports[k] || []).forEach(function (r) { if (!seen[r.at + r.kind]) reps[k].push(r); });
          reps[k].sort(function (a, b) { return b.at - a.at; });
        });
        store.reports = reps;
        render();
      }).catch(function () {});
  }

  /* ─────────────────────────  상태 계산  ───────────────────────── */
  var state = {
    spots: [],
    cat: 'all',
    area: 'all',
    q: '',
    tab: 'all',
    view: 'map',
    activeId: null
  };

  function latestReport(spotId) {
    var list = store.reports[spotId];
    if (!list || !list.length) return null;
    var r = list[0];
    return (Date.now() - r.at <= LIVE_WIN) ? r : null;
  }

  function baseStatus(spot, now) {
    var week = spot.week;
    var day = now.getDay();
    var t = now.getHours() * 60 + now.getMinutes();
    var today = (week && week.length === 7) ? week[day] : undefined;

    if (week && week.length === 7) {
      if (today === null) return { key: 'closed', label: '오늘 휴무' };
      if (today === '?' || today === undefined) return { key: 'unknown', label: '영업 여부 미확인' };
      var o = toMin(today[0]), c = toMin(today[1]);
      if (o == null || c == null) return { key: 'unknown', label: '영업 여부 미확인' };
      if (t < o) return { key: 'closed', label: clock(today[0]) + ' 오픈' };
      if (t >= c) return { key: 'closed', label: '오늘 영업 종료' };
      return { key: 'open', label: '오늘 영업 중' };
    }
    return { key: 'unknown', label: '영업 여부 미확인' };
  }

  function statusOf(spot, now) {
    var rep = latestReport(spot.id);
    var base = baseStatus(spot, now || new Date());
    if (rep && rep.kind === 'here') {
      return { key: 'live', label: '지금 있어요', rep: rep, base: base };
    }
    if (rep && rep.kind === 'gone') {
      return { key: 'closed', label: '방금 문 닫았대요', rep: rep, base: base, gone: true };
    }
    return base;
  }

  function hereCount(spotId) {
    var list = store.reports[spotId] || [];
    var dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
    return list.filter(function (r) { return r.kind === 'here' && r.at >= dayStart.getTime(); }).length;
  }

  function haystack(spot) {
    return [
      spot.name, (spot.menus || []).join(' '), spot.addr, spot.loc,
      AREA_BY[spot.area] ? AREA_BY[spot.area].label : '',
      CAT_BY[spot.cat] ? CAT_BY[spot.cat].label : ''
    ].join(' ').replace(/\s+/g, '').toLowerCase();
  }

  function matches(spot) {
    if (state.cat !== 'all' && spot.cat !== state.cat) return false;
    if (state.area !== 'all' && spot.area !== state.area) return false;
    if (state.q) {
      var q = state.q.replace(/\s+/g, '').toLowerCase();
      if (haystack(spot).indexOf(q) < 0) return false;
    }
    return true;
  }

  /* ─────────────────────────  지도  ───────────────────────── */
  var map, markers = {}, clusterLayer, clusterMarkers = [], zoomHandlerOn = false;
  function iconFor(spot, st, active) {
    var cls = 'pin pin--' + (st.key === 'live' ? 'live' : st.key === 'open' ? 'open' : 'off');
    if (active) cls += ' is-active';
    var emoji = (CAT_BY[spot.cat] || CAT_BY.toast).emoji;
    return L.divIcon({
      className: 'pin-wrap',
      html: '<div class="' + cls + '"><span>' + emoji + '</span></div>',
      iconSize: [34, 34],
      iconAnchor: [17, 34],
      popupAnchor: [0, -30]
    });
  }

  /* ── 선택한 핀 카드 ──
     지도 위의 작은 팝업 대신, 지도 아래 카드에서 정보와 버튼을 모두 다룹니다.
     (팝업이 지도를 가리지 않게 하고, 손가락으로 누를 곳을 한 군데로 모읍니다) */
  function spotById(id) {
    for (var i = 0; i < state.spots.length; i++) {
      if (state.spots[i].id === id) return state.spots[i];
    }
    return null;
  }

  function pinOpen() {
    var sheet = $('#pinSheet');
    return !!sheet && !sheet.hidden;
  }

  function paintPin(spot) {
    var body = $('#pinSheetBody');
    if (body) body.innerHTML = spot ? pinCardHtml(spot) : '';
    if (pinOpen()) setTimeout(syncPinRoom, 30);
  }

  /* 카드 높이를 재서 토스트가 카드 위에 뜨게 합니다. */
  function syncPinRoom() {
    var sheet = $('#pinSheet');
    if (!sheet || sheet.hidden) return;
    var r = sheet.getBoundingClientRect();
    if (!r.height) return;
    document.documentElement.style.setProperty('--pin-top', Math.round(window.innerHeight - r.top) + 'px');
  }

  function showPin(spot, pan) {
    if (!spot) return;
    paintPin(spot);
    var sheet = $('#pinSheet');
    if (sheet) { sheet.hidden = false; sheet.scrollTop = 0; }
    var wrap = $('.mapwrap');
    if (wrap) wrap.classList.add('has-pin');
    document.body.classList.add('has-pin');
    setTimeout(syncPinRoom, 260);      // 올라오는 동작이 끝난 뒤 한 번 더 재기
    if (pan) keepPinVisible(spot);
  }

  function hidePin() {
    var sheet = $('#pinSheet');
    if (sheet) sheet.hidden = true;
    paintPin(null);
    var wrap = $('.mapwrap');
    if (wrap) wrap.classList.remove('has-pin');
    document.body.classList.remove('has-pin');
    document.documentElement.style.removeProperty('--pin-top');
  }

  /* 고른 가게 핀이 카드에 가리지 않도록, 가려진 만큼만 지도를 밀어 줍니다. */
  function keepPinVisible(spot) {
    setTimeout(function () {
      if (!map || !spot) return;
      var m = markers[spot.id];
      var ll = m ? m.getLatLng() : L.latLng(spot.lat, spot.lng);
      var sheet = $('#pinSheet');
      var room = (sheet && !sheet.hidden) ? sheet.offsetHeight + 16 : 0;
      map.panInside(ll, {
        paddingTopLeft: [26, 26],
        paddingBottomRight: [26, room + 26],
        animate: true, duration: 0.28
      });
    }, 60);
  }

  function initMap() {
    map = L.map('map', { zoomControl: false, attributionControl: true, preferCanvas: false });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
    L.control.zoom({ position: 'topleft' }).addTo(map);
    clusterLayer = L.layerGroup().addTo(map);
    map.setView([35.183, 128.09], 12);
    if (!zoomHandlerOn) {
      /* 묶음은 '확대 단계'에서만 달라지므로 moveend에는 다시 그리지 않습니다.
         (팝업이 자동 이동으로 닫히는 것을 막고, 이동 중 핀이 흔들리지 않게) */
      map.on('zoomend', function () { drawPins(); });
      /* 지도 빈 곳을 탭하면 선택 카드를 닫습니다. */
      map.on('click', function () { if (state.activeId) clearSelection(); });
      zoomHandlerOn = true;
    }
  }

  /* 가까운 핀은 묶어서 숫자로 보여 주고, 확대하면 하나씩 드러납니다. */
  function clusterIcon(list, st) {
    var anyLive = list.some(function (s) { return statusOf(s).key === 'live'; });
    var anyOpen = list.some(function (s) { return statusOf(s).key === 'open'; });
    var cls = anyLive ? 'cl cl--live' : anyOpen ? 'cl cl--open' : 'cl cl--off';
    var n = list.length;
    return L.divIcon({
      className: 'cl-wrap',
      html: '<div class="' + cls + '"><b>' + n + '</b></div>',
      iconSize: [40, 40],
      iconAnchor: [20, 20]
    });
  }

  function drawPins() {
    if (!map) return;
    clusterLayer.clearLayers();
    markers = {};
    clusterMarkers = [];

    var visible = state.spots.filter(matches);
    var z = map.getZoom();
    var cell = z >= 16 ? 0 : 62;   // 16 이상에서는 하나씩 보여 줍니다
    var groups = {};
    var order = [];

    visible.forEach(function (spot) {
      var p = map.project([spot.lat, spot.lng], z);
      var key = cell ? (Math.floor(p.x / cell) + ':' + Math.floor(p.y / cell)) : ('s:' + spot.id);
      if (!groups[key]) { groups[key] = []; order.push(key); }
      groups[key].push(spot);
    });

    order.forEach(function (key) {
      var g = groups[key];
      if (g.length > 1) {
        var anyLive = g.some(function (s) { return statusOf(s).key === 'live'; });
        var mk = L.marker([g[0].lat, g[0].lng], {
          icon: clusterIcon(g, null), zIndexOffset: anyLive ? 500 : 0, title: g.length + '곳'
        });
        mk.on('click', function () {
          var b = L.latLngBounds(g.map(function (s) { return [s.lat, s.lng]; }));
          if (b.getNorthEast().equals(b.getSouthWest())) map.setView(b.getCenter(), Math.min(z + 3, 17));
          else map.fitBounds(b, { padding: [50, 50], maxZoom: 17 });
        });
        mk.addTo(clusterLayer);
        clusterMarkers.push(mk);
        return;
      }
      var spot = g[0];
      var active = state.activeId === spot.id;
      var st = statusOf(spot);
      var pos = cell ? [spot.lat, spot.lng] : pixelSpread(spot, z);
      var m = L.marker([pos[0], pos[1]], {
        icon: iconFor(spot, st, active), riseOnHover: true, title: spot.name
      });
      m.on('click', function (e) {
        L.DomEvent.stopPropagation(e);   // 지도 클릭으로 방금 연 카드가 바로 닫히지 않게
        setActive(spot.id, true);
        showPin(spot, true);
      });
      m.addTo(clusterLayer);
      m._spot = spot;
      markers[spot.id] = m;
    });
  }

  /* 확대했을 때 화면에서 겹치는 핀만 원형으로 살짝 벌려 줍니다.
     위치는 '화면 픽셀' 기준이라 확대 단계마다 한 번만 계산하고, 이동할 때는 그대로 둡니다. */
  var spreadZoom = null, spreadPix = {};
  function pixelSpread(spot, z) {
    if (spreadZoom !== z) { spreadZoom = z; spreadPix = {}; }
    if (spreadPix[spot.id]) return spreadPix[spot.id];
    var p = map.project([spot.lat, spot.lng], z);
    var mates = [];
    state.spots.forEach(function (o) {
      if (!matches(o)) return;
      var q = map.project([o.lat, o.lng], z);
      if (Math.abs(q.x - p.x) < 30 && Math.abs(q.y - p.y) < 30) mates.push(o);
    });
    var pos = [spot.lat, spot.lng];
    if (mates.length > 1) {
      var idx = 0;
      mates.forEach(function (o, i) { if (o.id === spot.id) idx = i; });
      var r = Math.min(58, Math.max(40, mates.length * 6));
      var ang = (idx / mates.length) * Math.PI * 2 - Math.PI / 2;
      var ll = map.unproject([p.x + Math.cos(ang) * r, p.y + Math.sin(ang) * r], z);
      pos = [ll.lat, ll.lng];
    }
    spreadPix[spot.id] = pos;
    return pos;
  }

  function fitVisible() {
    var visible = state.spots.filter(matches);
    if (!visible.length) return;
    if (visible.length === 1) {
      map.setView([visible[0].lat, visible[0].lng], 16);
      return;
    }
    var b = L.latLngBounds(visible.map(function (s) { return [s.lat, s.lng]; }));
    map.fitBounds(b, { padding: [36, 36], maxZoom: 16 });
  }

  /* 선택 표시(핀 확대 + 목록 카드 테두리)만 다시 칠합니다. */
  function paintActive() {
    $$('.ticket').forEach(function (el) {
      el.classList.toggle('is-active', el.dataset.id === state.activeId);
    });
    /* 아이콘을 다시 만들면 방금 고른 핀이 흔들리므로, 클래스만 바꿔 줍니다. */
    Object.keys(markers).forEach(function (mid) {
      var el = markers[mid].getElement && markers[mid].getElement();
      var pin = el && el.querySelector('.pin');
      if (pin) pin.classList.toggle('is-active', mid === state.activeId);
    });
  }

  function setActive(id, scroll) {
    state.activeId = id;
    paintActive();
    if (scroll && listVisible()) {
      var card = $('.ticket[data-id="' + id + '"]');
      if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function clearSelection() {
    state.activeId = null;
    paintActive();
    hidePin();
  }

  function listVisible() {
    return window.innerWidth >= 900 || state.view === 'list';
  }

  /* ─────────────────────────  화면 그리기  ───────────────────────── */
  function statusChip(st) {
    var cls = st.key === 'live' ? 'live' : st.key === 'open' ? 'open' : st.key === 'closed' ? 'closed' : 'unknown';
    var extra = '';
    if (st.key === 'live' && st.rep) extra = ' · ' + ago(st.rep.at);
    return '<span class="status status--' + cls + '">' + esc(st.label + extra) + '</span>';
  }

  function cardHtml(spot) {
    var st = statusOf(spot);
    var cat = CAT_BY[spot.cat] || CAT_BY.toast;
    var fav = !!store.favs[spot.id];
    var hc = hereCount(spot.id);
    var own = store.own[spot.id];
    var ownRecent = own && (Date.now() - own.at < 20 * 60000);
    var menus = (spot.menus || []).slice(0, 5).map(function (m) {
      return '<span>' + esc(m) + '</span>';
    }).join('');
    var priceUnknown = !spot.price || spot.price === '가격 미확인';

    return '' +
      '<article class="ticket' + (st.key === 'live' ? ' is-live' : '') + '" data-id="' + esc(spot.id) + '">' +
        '<span class="notch notch-top"></span><span class="notch notch-bot"></span>' +
        '<div class="stub"><span class="stub-emoji">' + cat.emoji + '</span>' +
          '<span class="stub-cat">' + esc(cat.stub) + '</span></div>' +
        '<div class="ticket-body">' +
          '<div class="ticket-head">' +
            '<h3>' + esc(spot.name) + '</h3>' +
            '<button class="fav' + (fav ? ' is-on' : '') + '" type="button" data-fav="' + esc(spot.id) + '" ' +
              'aria-label="즐겨찾기" aria-pressed="' + (fav ? 'true' : 'false') + '">' + (fav ? '🧡' : '🤍') + '</button>' +
          '</div>' +
          '<p class="ticket-loc"><span class="pin-dot">◍</span>' + esc(spot.loc || spot.addr || '위치 설명 없음') +
            (spot.addr && spot.loc !== spot.addr ? ' · ' + esc(spot.addr) : '') + '</p>' +
          (menus ? '<div class="menu-chips">' + menus + '</div>' : '') +
          '<div class="ticket-meta">' +
            '<span class="price' + (priceUnknown ? ' is-unknown' : '') + '">' + esc(spot.price || '가격 미확인') + '</span>' +
            '<span class="hours">' + esc(spot.hoursText || '영업시간 미확인') + '</span>' +
          '</div>' +
          (spot.note ? '<p class="ticket-note">' + esc(spot.note) + '</p>' : '') +
          '<div class="ticket-foot">' +
            statusChip(st) +
            '<div class="reacts">' +
              '<button class="react react-here' + (ownRecent && own.kind === 'here' ? ' is-done' : '') + '" type="button" ' +
                'data-react="here" data-id="' + esc(spot.id) + '">👍 있어요' +
                (hc ? ' <span class="react-count">' + hc + '</span>' : '') + '</button>' +
              '<button class="react react-gone" type="button" data-react="gone" data-id="' + esc(spot.id) + '">문 닫음</button>' +
            '</div>' +
          '</div>' +
          '<p class="ticket-src">' + esc(spot.src || '카페 모음글') + '</p>' +
        '</div>' +
      '</article>';
  }

  /* 지도 아래 선택 카드 — 목록 티켓과 같은 결을 유지한 요약 카드 */
  function pinCardHtml(spot) {
    var st = statusOf(spot);
    var cat = CAT_BY[spot.cat] || CAT_BY.toast;
    var fav = !!store.favs[spot.id];
    var hc = hereCount(spot.id);
    var own = store.own[spot.id];
    var ownRecent = own && (Date.now() - own.at < 20 * 60000);
    var menus = (spot.menus || []).slice(0, 5).map(function (m) {
      return '<span>' + esc(m) + '</span>';
    }).join('');
    var priceUnknown = !spot.price || spot.price === '가격 미확인';
    var areaLabel = AREA_BY[spot.area] ? AREA_BY[spot.area].label : '';

    return '' +
      '<article class="pincard' + (st.key === 'live' ? ' is-live' : '') + '" data-id="' + esc(spot.id) + '">' +
        '<span class="pc-stub"><span class="pc-emoji">' + cat.emoji + '</span>' +
          '<span class="pc-cat">' + esc(cat.stub) + '</span></span>' +
        '<div class="pc-body">' +
          '<div class="pc-head">' +
            '<h3>' + esc(spot.name) + '</h3>' +
            '<button class="fav' + (fav ? ' is-on' : '') + '" type="button" data-fav="' + esc(spot.id) + '" ' +
              'aria-label="즐겨찾기" aria-pressed="' + (fav ? 'true' : 'false') + '">' + (fav ? '🧡' : '🤍') + '</button>' +
            '<button class="pc-close" type="button" data-pin-close aria-label="선택한 가게 닫기">✕</button>' +
          '</div>' +
          '<p class="ticket-loc"><span class="pin-dot">◍</span>' + esc(spot.loc || spot.addr || '위치 설명 없음') +
            (areaLabel ? ' · ' + esc(areaLabel) : '') + '</p>' +
          (menus ? '<div class="menu-chips">' + menus + '</div>' : '') +
          '<div class="pc-meta">' +
            '<span class="price' + (priceUnknown ? ' is-unknown' : '') + '">' + esc(spot.price || '가격 미확인') + '</span>' +
            '<span class="hours">' + esc(spot.hoursText || '영업시간 미확인') + '</span>' +
          '</div>' +
          (spot.note ? '<p class="ticket-note">' + esc(spot.note) + '</p>' : '') +
          '<div class="pc-foot">' +
            statusChip(st) +
            '<div class="reacts">' +
              '<button class="react react-here' + (ownRecent && own.kind === 'here' ? ' is-done' : '') + '" type="button" ' +
                'data-react="here" data-id="' + esc(spot.id) + '">👍 있어요' +
                (hc ? ' <span class="react-count">' + hc + '</span>' : '') + '</button>' +
              '<button class="react react-gone" type="button" data-react="gone" data-id="' + esc(spot.id) + '">문 닫음</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</article>';
  }

  function render(keepMap) {
    var now = new Date();
    var filtered = state.spots.filter(matches);

    // 탭 카운트
    var openCnt = filtered.filter(function (s) {
      var k = statusOf(s, now).key; return k === 'open' || k === 'live';
    }).length;
    var favCnt = filtered.filter(function (s) { return store.favs[s.id]; }).length;
    $('#cntAll').textContent = filtered.length;
    $('#cntOpen').textContent = openCnt;
    $('#cntFav').textContent = favCnt;

    // 헤더 도장: 최근 '있어요'가 있으면 그 수, 없으면 오늘 영업 수
    var liveCnt = filtered.filter(function (s) { return statusOf(s, now).key === 'live'; }).length;
    var stamp = $('#liveStamp');
    if (liveCnt > 0) {
      stamp.classList.add('is-live');
      $('#stampLabel').textContent = '지금 있어요';
      $('#stampCount').textContent = liveCnt;
    } else {
      stamp.classList.remove('is-live');
      $('#stampLabel').textContent = '오늘 영업';
      $('#stampCount').textContent = openCnt;
    }

    // 목록 탭 적용
    var items = filtered.filter(function (s) {
      if (state.tab === 'open') { var k = statusOf(s, now).key; return k === 'open' || k === 'live'; }
      if (state.tab === 'fav') return !!store.favs[s.id];
      return true;
    });

    var rank = { live: 0, open: 1, unknown: 2, closed: 3 };
    items.sort(function (a, b) {
      var ra = rank[statusOf(a, now).key], rb = rank[statusOf(b, now).key];
      if (ra !== rb) return ra - rb;
      if (a.area !== b.area) return AREAS.findIndex(function (x) { return x.id === a.area; }) -
                                    AREAS.findIndex(function (x) { return x.id === b.area; });
      return a.name.localeCompare(b.name, 'ko');
    });

    var cards = $('#cards');
    if (!items.length) {
      cards.innerHTML = '<div class="empty"><span class="big">🐟</span>' +
        (state.tab === 'fav' ? '아직 즐겨찾기한 가게가 없어요.<br>마음에 드는 가게의 🤍를 눌러 두세요.'
          : '조건에 맞는 가게가 없어요.<br>필터를 풀거나 새 가게를 제보해 주세요.') + '</div>';
    } else {
      cards.innerHTML = items.map(cardHtml).join('');
    }

    // 안내문
    var bits = [];
    if (state.cat !== 'all') bits.push(CAT_BY[state.cat].label);
    if (state.area !== 'all') bits.push(AREA_BY[state.area].label);
    if (state.q) bits.push("'" + state.q + "' 검색");
    $('#listNote').textContent = (bits.length ? bits.join(' · ') + ' · ' : '') +
      items.length + '곳' + (openCnt ? ' · 지금 영업 ' + openCnt + '곳' : '');

    // 필터 버튼 배지
    var active = (state.cat !== 'all' ? 1 : 0) + (state.area !== 'all' ? 1 : 0);
    var fc = $('#filterCount');
    fc.hidden = !active;
    fc.textContent = active;

    $('#filterDoneCount').textContent = filtered.length + '곳 보기';

    // 선택 카드: 필터·검색에서 빠졌으면 닫고, 남아 있으면 최신 상태로 다시 칠합니다.
    if (state.activeId) {
      var act = spotById(state.activeId);
      if (!act || !matches(act)) clearSelection();
      else if (pinOpen()) paintPin(act);
    }

    if (keepMap) {
      updatePinsOnly();
    } else {
      drawPins();
    }
    renderStrip();
    paintFilters();
  }

  function updatePinsOnly() {
    Object.keys(markers).forEach(function (mid) {
      var m = markers[mid], spot = m._spot;
      if (spot) m.setIcon(iconFor(spot, statusOf(spot), state.activeId === mid));
    });
  }

  var stripTimer = null, stripIndex = 0;

  function renderStrip() {
    var all = [];
    Object.keys(store.reports).forEach(function (id) {
      (store.reports[id] || []).forEach(function (r) { all.push({ id: id, r: r }); });
    });
    all.sort(function (a, b) { return b.r.at - a.r.at; });
    all = all.slice(0, 8);

    var strip = $('#liveStrip'), text = $('#stripText');
    if (!all.length) {
      strip.classList.remove('is-live');
      text.innerHTML = "아직 오늘 제보가 없어요 · 가게 앞에서 <b>👍 있어요</b> 한 번 눌러주세요";
      if (stripTimer) { clearInterval(stripTimer); stripTimer = null; }
      return;
    }
    strip.classList.add('is-live');
    var byId = {};
    state.spots.forEach(function (s) { byId[s.id] = s; });

    function show(i) {
      var item = all[i % all.length];
      var spot = byId[item.id];
      var name = spot ? spot.name : '제보한 가게';
      text.innerHTML = ago(item.r.at) + ' · <b>' + esc(name) + '</b> ' +
        (item.r.kind === 'here' ? '있어요 👍' : '문 닫았어요');
    }
    stripIndex = 0;
    show(0);
    if (stripTimer) clearInterval(stripTimer);
    if (all.length > 1) {
      stripTimer = setInterval(function () { stripIndex++; show(stripIndex); }, 4500);
    }
  }

  /* ─────────────────────────  필터 UI  ───────────────────────── */
  function paintFilters() {
    $('#catTiles').innerHTML = CATS.map(function (c) {
      var n = state.spots.filter(function (s) {
        if (c.id !== 'all' && s.cat !== c.id) return false;
        if (state.area !== 'all' && s.area !== state.area) return false;
        if (state.q) { var q = state.q.replace(/\s+/g, '').toLowerCase(); if (haystack(s).indexOf(q) < 0) return false; }
        return true;
      }).length;
      return '<button type="button" class="cattile' + (state.cat === c.id ? ' is-on' : '') + '" data-cat="' + c.id + '">' +
        '<span class="tl-emoji">' + c.emoji + '</span>' + esc(c.label) +
        '<span class="tl-count">' + n + '</span></button>';
    }).join('');

    $('#areaChips').innerHTML = AREAS.map(function (a) {
      var n = state.spots.filter(function (s) {
        if (a.id !== 'all' && s.area !== a.id) return false;
        if (state.cat !== 'all' && s.cat !== state.cat) return false;
        if (state.q) { var q = state.q.replace(/\s+/g, '').toLowerCase(); if (haystack(s).indexOf(q) < 0) return false; }
        return true;
      }).length;
      return '<button type="button" class="areachip' + (state.area === a.id ? ' is-on' : '') + '" data-area="' + a.id + '">' +
        esc(a.label) + ' <em style="font-style:normal;opacity:.55;font-size:10px">' + n + '</em></button>';
    }).join('');
  }

  function openFilters() {
    $('#filterBackdrop').hidden = false;
    $('#filterSheet').hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closeFilters() {
    $('#filterBackdrop').hidden = true;
    $('#filterSheet').hidden = true;
    document.body.style.overflow = '';
  }

  /* ─────────────────────────  제보 모달  ───────────────────────── */
  function fillSelects() {
    var area = $('#reportForm select[name="area"]');
    var cat = $('#reportForm select[name="cat"]');
    area.innerHTML = AREAS.filter(function (a) { return a.id !== 'all'; })
      .map(function (a) { return '<option value="' + a.id + '">' + esc(a.label) + '</option>'; }).join('');
    cat.innerHTML = CATS.filter(function (c) { return c.id !== 'all'; })
      .map(function (c) { return '<option value="' + c.id + '">' + esc(c.label) + '</option>'; }).join('');
  }

  function openReport() {
    $('#reportBackdrop').hidden = false;
    $('#reportModal').hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(function () { $('#reportForm input[name="name"]').focus(); }, 80);
  }
  function closeReport() {
    $('#reportBackdrop').hidden = true;
    $('#reportModal').hidden = true;
    document.body.style.overflow = '';
  }

  function submitReport(ev) {
    ev.preventDefault();
    var f = ev.target;
    var name = f.name.value.trim();
    var loc = f.loc.value.trim();
    if (!name || !loc) { toast('가게 이름과 위치 설명을 적어주세요'); return; }

    var area = f.area.value, cat = f.cat.value;
    var menus = f.menus.value.split(',').map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 6);
    if (!menus.length) menus = [CAT_BY[cat].short];

    var c = (AREA_BY[area] || AREA_BY.jungang).center;
    var spot = {
      id: 'u_' + Date.now().toString(36),
      name: name,
      cat: cat,
      area: area,
      addr: '',
      loc: loc,
      menus: menus,
      price: f.price.value.trim() || '가격 미확인',
      hoursText: '영업시간 미확인',
      week: null,
      note: f.memo.value.trim(),
      src: (f.nick.value.trim() || '지나가던 이웃') + ' 님 제보 · ' + new Date().toLocaleDateString('ko-KR'),
      acc: 'user',
      lat: c[0],
      lng: c[1],
      userAdded: true
    };

    store.addSpot(spot);
    state.spots = state.spots.concat([spot]);
    f.reset();
    closeReport();
    render();
    setTimeout(function () { map.setView([spot.lat, spot.lng], 15); }, 60);
    toast('제보 고마워요! 지도에 올렸어요 🐟');
  }

  /* ─────────────────────────  토스트  ───────────────────────── */
  var toastTimer = null;
  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.classList.add('is-on');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-on'); }, 2400);
  }

  /* ─────────────────────────  이벤트  ───────────────────────── */
  function bind() {
    // 검색
    var q = $('#q');
    var typeTimer = null;
    q.addEventListener('input', function () {
      $('#qClear').hidden = !q.value;
      clearTimeout(typeTimer);
      typeTimer = setTimeout(function () {
        state.q = q.value.trim();
        render();
      }, 130);
    });
    $('#qClear').addEventListener('click', function () {
      q.value = ''; state.q = ''; $('#qClear').hidden = true; q.focus(); render();
    });

    // 뷰 전환
    $$('[data-view-set]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.view = b.dataset.viewSet;
        document.body.dataset.view = state.view;
        $$('[data-view-set]').forEach(function (x) { x.classList.toggle('is-on', x === b); });
        if (state.view === 'map') setTimeout(function () { map.invalidateSize(); }, 60);
      });
    });

    // 목록 탭
    $$('[data-tab]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.tab = b.dataset.tab;
        $$('[data-tab]').forEach(function (x) {
          x.classList.toggle('is-on', x === b);
          x.setAttribute('aria-selected', x === b ? 'true' : 'false');
        });
        render();
      });
    });

    // 필터
    $('#filterBtn').addEventListener('click', openFilters);
    $('#filterBackdrop').addEventListener('click', closeFilters);
    $$('[data-close-filter]').forEach(function (b) { b.addEventListener('click', closeFilters); });
    $('#catTiles').addEventListener('click', function (e) {
      var b = e.target.closest('[data-cat]'); if (!b) return;
      state.cat = b.dataset.cat; render();
    });
    $('#areaChips').addEventListener('click', function (e) {
      var b = e.target.closest('[data-area]'); if (!b) return;
      state.area = b.dataset.area; render();
    });
    $('#filterReset').addEventListener('click', function () {
      state.cat = 'all'; state.area = 'all'; render();
    });
    $('#filterDone').addEventListener('click', function () {
      closeFilters(); render(); fitVisible();
    });

    // 카드: 즐겨찾기 / 리액션 / 카드 클릭 (목록 티켓과 지도 밑 선택 카드가 같은 규칙을 씁니다)
    function onCardClick(e) {
      if (e.target.closest('[data-pin-close]')) { clearSelection(); return; }

      var fav = e.target.closest('[data-fav]');
      if (fav) {
        var on = store.toggleFav(fav.dataset.fav);
        toast(on ? '즐겨찾기에 담았어요 🧡' : '즐겨찾기에서 뺐어요');
        render();
        return;
      }
      var react = e.target.closest('[data-react]');
      if (react) {
        var rid = react.dataset.id;
        var mine = store.own[rid];
        if (mine && Date.now() - mine.at < 20000) { toast('방금 남기셨이요. 조금 뒤에 다시 눌러주세요'); return; }
        store.addReport(rid, react.dataset.react);
        render();
        toast(react.dataset.react === 'here' ? '있어요 표시를 남겼어요 👍' : '문 닫았어요 표시를 남겼어요');
        return;
      }
      var card = e.target.closest('.ticket');
      if (card) {
        var pid = card.dataset.id;
        var spot = spotById(pid);
        setActive(pid, false);
        if (markers[pid] && state.view === 'map') map.panTo(markers[pid].getLatLng(), { animate: true });
        /* PC 2단 뷰: 목록 카드를 눌러도 지도 밑에 같은 카드가 떠서 바로 누를 수 있게 */
        if (spot && listVisible()) showPin(spot, false);
      }
    }
    $('#cards').addEventListener('click', onCardClick);
    $('#pinSheetBody').addEventListener('click', onCardClick);

    // 제보 모달
    $('#openReport').addEventListener('click', openReport);
    $('#reportBackdrop').addEventListener('click', closeReport);
    $$('[data-close-report]').forEach(function (b) { b.addEventListener('click', closeReport); });
    $('#reportForm').addEventListener('submit', submitReport);

    // 지도 전체 보기
    $('#fitBtn').addEventListener('click', fitVisible);

    // ESC
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (!$('#reportModal').hidden) closeReport();
      else if (!$('#filterSheet').hidden) closeFilters();
      else if (state.activeId) clearSelection();
    });

    // 화면 크기 변경 시 지도 크기 갱신
    window.addEventListener('resize', function () {
      if (map) map.invalidateSize();
      if (pinOpen()) syncPinRoom();
    });
  }

  /* ─────────────────────────  시작  ───────────────────────── */
  function boot() {
    store.loadLocal();
    state.spots = (window.SPOTS || []).slice();

    fillSelects();
    initMap();
    bind();
    render();
    fitVisible();

    loadRemote().then(function () {
      render();
      fitVisible();
      if (REMOTE && remoteReady) setInterval(pollReports, POLL_MS);
    });

    // 시간이 지나면 '오늘 영업' 표시가 바뀌므로 1분마다 다시 칠합니다.
    setInterval(function () { if (!document.hidden) render(true); }, 60000);

    document.body.dataset.view = state.view;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
