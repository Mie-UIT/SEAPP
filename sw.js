const CACHE_NAME = 'miaucook-v7';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './public/manifest.json',
  './public/icon/cat_icon.png',
  './public/icon/icon-192.png',
  './public/icon/icon-512.png',
  './public/icon/badge-cat.png',
  './public/icon/badge-cat-192.png',
  './src/style/main.css',
  './src/main.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS_TO_CACHE))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  const isSameOrigin = url.origin === self.location.origin;
  const isCodeAsset =
    event.request.mode === 'navigate' ||
    /\.(html|js|css|json)$/i.test(url.pathname);

  // Network-First cho HTML/JS/CSS/JSON để luôn nhận bản cập nhật mới nhất khi có mạng
  if (isSameOrigin && isCodeAsset) {
    event.respondWith(
      fetch(event.request, { cache: 'no-cache' })
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() =>
          caches.match(event.request).then((cached) => cached || caches.match('./index.html'))
        )
    );
    return;
  }

  // Cache-First cho hình ảnh / icon tĩnh
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => caches.match('./index.html'));
    })
  );
});

self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = { body: event.data.text() };
    }
  }

  const title = payload.title || 'MiauCook - Nhắc hạn sử dụng';
  const options = {
    body: payload.body || 'Kiểm tra nguyên liệu sắp hết hạn trong tủ lạnh của bạn.',
    tag: payload.tag || 'miaucook-expiry-push',
    icon: './public/icon/icon-192.png',
    badge: './public/icon/badge-cat.png',
    data: { url: payload.url || './index.html' }
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification?.data?.url || './index.html';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    })
  );
});

