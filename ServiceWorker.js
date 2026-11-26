const CACHE_NAME = 'smartbep-v2';

// Danh sách các tài nguyên tĩnh cần cache sẵn
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './public/manifest.json',
  './src/data/data.json'
];

// 1. Cài đặt Service Worker và lưu cache
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('[PWA Service Worker] Caching app shell & static assets');
      return cache.addAll(ASSETS_TO_CACHE);
    })
  );
  self.skipWaiting();
});

// 2. Kích hoạt và dọn dẹp cache cũ
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keyList) => {
      return Promise.all(
        keyList.map((key) => {
          if (key !== CACHE_NAME) {
            console.log('[PWA Service Worker] Deleting old cache:', key);
            return caches.delete(key);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// 3. Phản hồi request: Ưu tiên Network để luôn nhận bản mới, fallback Cache khi offline
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.ok && event.request.url.startsWith(self.location.origin)) {
          const copy = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).catch(() => {});
        }
        return networkResponse;
      })
      .catch(() => caches.match(event.request))
  );
});

// 4. Nhận sự kiện Web Push từ server và hiện popup thông báo trên điện thoại / trình duyệt
self.addEventListener('push', (event) => {
  let payload = {
    title: 'SmartBếp: Nhắc hạn dùng',
    body: 'Bạn có nguyên liệu sắp hết hạn, kiểm tra tủ lạnh ngay nhé!',
    tag: 'smartbep-reminder',
    url: './'
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = {
        ...payload,
        ...parsed
      };
    } catch {
      payload.body = event.data.text() || payload.body;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      tag: payload.tag || 'smartbep-reminder',
      icon: './public/icons/icon-192x192.png',
      badge: './public/icons/icon-192x192.png',
      vibrate: [200, 100, 200],
      data: { url: payload.url || './' }
    })
  );
});

// 5. Khi người dùng bấm vào popup thông báo -> mở lại hoặc focus cửa sổ app
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification?.data?.url || './';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});