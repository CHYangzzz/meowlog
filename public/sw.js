// 自愈清理脚本：清除此前版本的旧离线缓存并自动注销 Service Worker，
// 避免 iOS PWA 连续更新时因缓存失配导致 CSS/UI 失效。
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .then(() => self.registration.unregister())
      .then(() => self.clients.matchAll({ type: 'window' }))
      .then((clients) => {
        for (const client of clients) {
          client.navigate(client.url);
        }
      })
      .catch(() => undefined)
  );
});
