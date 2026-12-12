/* 디알레고의 전사 — 서비스워커 (2026-12-12)
   화면(index.html)은 항상 네트워크에서 새로 받고, 끊겼을 때만 저장본을 씁니다.
   Apps Script(다른 도메인) 호출은 건드리지 않습니다.
   v47: 🚑 사진 채점 제출이 다른 학생과 겹쳐도 '프로세스 초과'가 나지 않게 — 업로드 대기 240초,
        붐빌 때 안내 문구를 '10초 뒤 다시 눌러 주세요'로 바꿨습니다(서버 잠금 구간 축소).
   v46: 📸 사진 채점 — 한 번에 최대 15장(10→15) · 폰 파일 선택기가 열리지 않던 문제를
        <label for="ph-file"> 네이티브 연결로 고쳤습니다(인앱 브라우저·iOS/Android).
   v44: 🧾 시험지 QR — ?exam=T024 로 들어오면 그 시험이 노출중일 때 바로 그 시험의
        답안·채점 화면을 엽니다. 내 학년·반 기본 목록에 없는 시험이면 '내 목록'에 넣습니다.
   v40: 🔔 웹 푸시 + 바탕화면 아이콘 배지 — 손풀이가 올라오면 push 이벤트로 알림을 띄우고
        navigator.setAppBadge(숫자)로 아이콘에 '안 본 손풀이 + 남은 할 일' 숫자를 표시합니다.
        알림을 누르면 앱(질문 탭)을 엽니다.
   v38: 부분 채점 — 50문항 중 15문항만 넣고 채점해도 입력한 문항만 먼저 채점하고, 비워 둔 문항은 '미입력'으로 남겨 나중에 이어 채점(1차 답안 병합).
   v37: 자동채점 답안 자동 임시저장 — 답을 고를 때마다 dialego_omr_draft_{학생}_{시험}에 남기고, 같은 시험에 다시 들어오면 '💾 임시저장된 답안을 불러왔어요 (N/M문항 입력)' 안내와 [처음부터 다시]와 함께 복원. 채점 제출을 마치면 그 시험의 임시저장은 삭제.
   v36b: 보안 — 체험(데모) 화면의 원장님 모드 가상 PIN을 0000으로 바꾸고, 실제 PIN 숫자는 화면 소스에서 제거.
   v36: 질문요정 디아(워터걸) — 학생 홈 낚시 배지 아래 질문 독려 카드(art/dia_avatar.png + 문구 5종 순환), 누르면 💬 질문 탭·입력 칸으로.
   v35i: 학생 홈 — 유튜브·인스타 로고 낚시 배지 + '🚨 딱 걸렸다!' 팩폭 모달(개념맨 힘주는 표정 art/cm_push.png).
   v35h: 소코반 — 상자를 미는 순간 개념맨이 두 손으로 미는 포즈(art/cm_push.png)로 바뀌었다가 서 있는 전신으로 복귀.
   v35g: 소코반 — 캐릭터 전신(art/cm_hero.png)·상자 밀기 저항감·Web Audio 효과음(🔊 토글)·스테이지마다 공부 명언.
   v35f: 질문 작성 사진 안내에 '자동채점 시험지는 사진 없이 시험명·번호만 적어도 질문 가능' 한 줄 추가.
   v35e: 학생 질문 문제 사진(📷 최대 2장)은 화면만 바뀝니다(qimg 폴더와 무관).
   v29: 틀린 문항 문제 사진(qimg/T###/qNN.jpg)을 처음 볼 때만 받아 저장합니다(미리 받지 않음).
   화면을 크게 고치면 CACHE 이름의 버전을 올려 주세요. */
var CACHE = 'dialego-warrior-v47-20261212';
var ASSETS = ['./', './index.html', './game.html', './manifest.webmanifest',
              './art/cm_hero.png', './art/cm_push.png', './art/dia_avatar.png',
              './icon-192.png', './icon-512.png', './apple-touch-icon.png',
              './icon-192-maskable.png', './icon-512-maskable.png'];
var APP_URL = './?tab=qna';

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(ASSETS.map(function (u) {
      return c.add(new Request(u, { cache: 'reload' })).catch(function () {});
    }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

/* ─────────── 🔔 웹 푸시 (2026-12-08 v40) ───────────
   payload(JSON): { title, body, badge, tag, url }
   · badge  = 안 본 손풀이·답변 + 남은 할 일(숙제·오답) 수 → 바탕화면 아이콘 숫자
   · 알림을 눌러 앱을 열면 그 화면에서 배지를 다시 계산해 맞춥니다. */
function pushBadgeSet(n) {
  var num = Number(n || 0);
  try {
    var nav = self.navigator || {};
    if (num > 0) {
      if (nav.setAppBadge) { nav.setAppBadge(num); return; }
      if (self.setAppBadge) { self.setAppBadge(num); return; }
    } else {
      if (nav.clearAppBadge) { nav.clearAppBadge(); return; }
      if (self.clearAppBadge) { self.clearAppBadge(); return; }
    }
  } catch (e) { /* 배지 미지원 기기 — 알림만 띄운다 */ }
}

self.addEventListener('push', function (e) {
  var d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch (err) {
    try { d = { body: e.data ? e.data.text() : '' }; } catch (e2) { d = {}; }
  }
  var badge = Number(d.badge || 0);
  pushBadgeSet(badge);
  var title = d.title || '📩 선생님 손풀이가 도착했어요';
  var body = d.body || '앱을 열어 확인해 보세요.';
  var url = d.url || APP_URL;
  e.waitUntil(self.registration.showNotification(title, {
    body: body,
    icon: './icon-192.png',
    badge: './icon-192.png',
    tag: d.tag || 'dialego-push',
    renotify: true,
    vibrate: [90, 40, 90],
    data: { url: url, badge: badge },
    actions: [{ action: 'open', title: '앱 열기' }]
  }));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || APP_URL;
  e.waitUntil((self.clients ? self.clients.matchAll({ type: 'window', includeUncontrolled: true }) : Promise.resolve([]))
    .then(function (list) {
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        if (c.url && c.url.indexOf(self.registration.scope) === 0) {
          return c.focus().then(function () {
            try { c.postMessage({ type: 'push-open', url: url }); } catch (err) {}
          });
        }
      }
      if (self.clients && self.clients.openWindow) return self.clients.openWindow(url);
    }).catch(function () {
      if (self.clients && self.clients.openWindow) return self.clients.openWindow(url);
    }));
});

/* 구독이 브라우저 쪽에서 바뀌면(만료·키 교체) 앱이 다시 켜질 때 새 구독을 저장합니다. */
self.addEventListener('pushsubscriptionchange', function (e) {
  e.waitUntil(self.registration.showNotification('🔔 알림을 다시 켜 주세요', {
    body: '폰이 알림 설정을 갱신했어요. 앱을 열어 알림을 한 번만 다시 켜 주면 계속 받을 수 있어요.',
    icon: './icon-192.png',
    tag: 'dialego-push-resub'
  }).catch(function () {}));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;   // Apps Script·드라이브는 그대로

  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(function (r) {
      var cp = r.clone();
      caches.open(CACHE).then(function (c) { c.put('./index.html', cp); });
      return r;
    }).catch(function () {
      return caches.match('./index.html').then(function (hit) {
        return hit || caches.match('./');
      });
    }));
    return;
  }

  // 캐릭터 그림(art/)은 처음 볼 때만 받아 저장하고, 다음부터는 저장본을 씁니다.
  if (/\/art\/[a-z0-9_]+\.(jpg|jpeg|png)$/.test(url.pathname)) {
    e.respondWith(caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (r) {
        if (r && r.ok) {
          var cp = r.clone();
          caches.open(CACHE).then(function (c) { c.put(req, cp); }).catch(function () {});
        }
        return r;
      });
    }));
    return;
  }

  // 문제 사진은 처음 볼 때만 받아 저장하고, 다음부터는 저장본을 씁니다. (7MB 전체 미리 받기 방지)
  if (/\/qimg\/T\d{3}\/q\d{2}\.jpg$/.test(url.pathname)) {
    e.respondWith(caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (r) {
        if (r && r.ok) {
          var cp = r.clone();
          caches.open(CACHE).then(function (c) { c.put(req, cp); });
        }
        return r;
      });
    }));
    return;
  }

  e.respondWith(caches.match(req).then(function (hit) {
    return hit || fetch(req);
  }));
});
