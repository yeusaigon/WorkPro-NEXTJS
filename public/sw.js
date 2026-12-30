const CACHE_NAME = 'icc-portal-cache-v7';
const urlsToCache = [
  '/',
  '/su-kien/',
  '/su-kien/dang-ky/',
  '/led-nha-h/',
  '/chup-hinh/',
  '/logo.svg',
  '/manifest.json',
];

const NO_CACHE_PREFIXES = ['/admin', '/system-admin', '/gate-icc', '/login', '/nghiep-vu', '/api'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(urlsToCache)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') {
    return;
  }

  const requestUrl = new URL(event.request.url);

  // Không can thiệp các request chéo tên miền (Google Sheet, icc.iuh.edu.vn, GitHub Raw, Firestore, Turnstile)
  if (requestUrl.origin !== self.location.origin) {
    return;
  }

  // Tuyệt đối không cache các đường dẫn nội bộ quản trị hoặc API xác thực
  if (NO_CACHE_PREFIXES.some((prefix) => requestUrl.pathname === prefix || requestUrl.pathname.startsWith(`${prefix}/`))) {
    return;
  }

  // Dữ liệu JSON nội bộ ưu tiên mạng trước, fallback cache khi ngoại tuyến
  if (requestUrl.pathname.startsWith('/data/')) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            void caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => caches.match(event.request)),
    );
    return;
  }

  const isHtmlRequest =
    event.request.mode === 'navigate' ||
    event.request.headers.get('accept')?.includes('text/html');
  const isStaticAsset =
    requestUrl.pathname.startsWith('/_next/static/') ||
    requestUrl.pathname.startsWith('/fonts/') ||
    requestUrl.pathname.endsWith('.woff2');

  if (isHtmlRequest) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.status === 200) {
            const responseClone = response.clone();
            void caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseClone));
          }
          return response;
        })
        .catch(() => caches.match(event.request)),
    );
    return;
  }

  if (isStaticAsset) {
    event.respondWith(
      caches.match(event.request).then((response) => {
        if (response) {
          return response;
        }

        return fetch(event.request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone();
            void caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseClone));
          }

          return networkResponse;
        });
      }),
    );
    return;
  }

  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request)),
  );
});

self.addEventListener('activate', (event) => {
  const whitelist = [CACHE_NAME];
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(names.map((name) => (whitelist.includes(name) ? undefined : caches.delete(name)))),
      )
      .then(() => self.clients.claim()),
  );
});
