/* 디알레고 수학 탐정 사무소 — 서비스워커 (2026-12-13)
   목적: 홈 화면 앱 아이콘으로 열 때 앱처럼(standalone) 뜨고, 지하철처럼 끊긴 곳에서도 열린다.
   전략: 화면(HTML)은 네트워크 우선 → 새 판이 올라오면 바로 반영, 끊기면 캐시로 연다.
         아이콘·매니페스트는 캐시 우선. 진행 상황은 원래대로 localStorage 에 남는다. */
var CACHE = 'dialego-detective-v2';
var ASSETS = ['./', './index.html', './manifest.webmanifest',
              './icon-192.png', './icon-512.png',
              './icon-maskable-192.png', './icon-maskable-512.png',
              './apple-touch-icon.png', './icon-32.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return Promise.all(ASSETS.map(function (u) {
        return c.add(new Request(u, { cache: 'reload' })).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  /* 같은 도메인(mathpapa81.github.io)에는 다른 디알레고 앱도 산다.
     그 앱들의 캐시는 건드리지 않고, 이름이 이 앱 것일 때만 지운다. */
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) {
        return k.indexOf('dialego-detective-') === 0 && k !== CACHE;
      }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req, { cache: 'no-store' }).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put('./index.html', copy); }).catch(function () {});
        }
        return res;
      }).catch(function () {
        return caches.match('./index.html', { ignoreSearch: true })
          .then(function (hit) { return hit || caches.match('./', { ignoreSearch: true }); })
          .then(function (hit) { return hit || Response.error(); });
      })
    );
    return;
  }

  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () {});
        }
        return res;
      });
    })
  );
});
