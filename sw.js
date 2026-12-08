/* 디알레고의 전사 — 서비스워커 (2026-12-06)
   화면(index.html)은 항상 네트워크에서 새로 받고, 끊겼을 때만 저장본을 씁니다.
   Apps Script(다른 도메인) 호출은 건드리지 않습니다.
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
var CACHE = 'dialego-warrior-v38-20261208';
var ASSETS = ['./', './index.html', './game.html', './manifest.webmanifest',
              './art/cm_hero.png', './art/cm_push.png', './art/dia_avatar.png',
              './icon-192.png', './icon-512.png', './apple-touch-icon.png',
              './icon-192-maskable.png', './icon-512-maskable.png'];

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
