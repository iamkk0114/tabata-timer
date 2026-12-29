// 由 tools/build-sw.mjs 產生，不要直接改 sw.js。
// 全部檔案先存好，之後優先用存好的版本，所以離線也能開；新版在下次開啟時生效。
const PREFIX = 'tabata-timer-';
const CACHE = PREFIX + 'bf5a25edc814';
const FILES = [
  "./",
  "manifest.webmanifest",
  "css/app.css",
  "fonts/saira-extra-condensed-latin-700-normal.woff2",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "icons/icon.svg",
  "js/cues.js",
  "js/dom.js",
  "js/engine.js",
  "js/exercises.js",
  "js/figure.js",
  "js/main.js",
  "js/parts.js",
  "js/sources.js",
  "js/store.js",
  "js/view-edit.js",
  "js/view-home.js",
  "js/view-run.js"
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  // 同一個 github.io 網域可能有別的專案，只清自己的舊快取
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = e.request.mode === 'navigate' ? './' : e.request;
    return (await cache.match(key, { ignoreSearch: true })) ?? fetch(e.request);
  })());
});
