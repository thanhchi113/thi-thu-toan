const CACHE_NAME = 'khao-thi-toan-shell-v45';
const PDF_CACHE_NAME = 'khao-thi-pdfs-v1';
const BANK_CACHE_NAME = 'khao-thi-kho-cau-hoi-v1';
const BANK_CACHE_MAX = 1500;
const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './css/mst_bank.css',
  './css/noi_dung.css',
  './js/pdf_storage.js',
  './js/grading.js',
  './js/exam_data.js',
  './js/curriculum_data.js',
  './js/seed_data.js',
  './js/tex_question_parser.js',
  './js/latex_engine.js',
  './js/math_renderer.js',
  './js/noi_dung.js',
  './js/sua_cau.js',
  './js/chibank_view.js',
  './js/practice_view.js',
  './js/kt_api.js',
  './js/kt_accounts.js',
  './js/app.js',
  './cursor-text.svg',
  './cursor/arrow.webp',
  './cursor/arrow-2x.webp',
  './cursor/hand.webp',
  './cursor/hand-2x.webp',
  './cursor/grab.webp',
  './cursor/grab-2x.webp',
  './cursor/grabbing.webp',
  './cursor/grabbing-2x.webp',
  './icons/apple-touch-icon.png',
  './icons/favicon.png',
  './icons/logo-ch1math.png',
  './icons/logo-mark.png',
  './icons/icon-192.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(
        SHELL_ASSETS.map((u) =>
          fetch(new Request(u, { cache: 'no-cache' }))
            .then((r) => (r && r.ok ? cache.put(u, r) : null))
            .catch(() => {})
        )
      )
    ).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== PDF_CACHE_NAME && k !== BANK_CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const urlObj = new URL(req.url);
  const isSupabaseImmutablePdf =
    urlObj.pathname.includes('/storage/v1/object/public/khao-thi-pdfs/') &&
    urlObj.pathname.toLowerCase().endsWith('.pdf');

  // Cache-First siêu tốc cho file PDF bất biến (gắn timestamp) trên Supabase Storage
  if (isSupabaseImmutablePdf) {
    event.respondWith(
      caches.open(PDF_CACHE_NAME).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res && res.status === 200) {
          cache.put(req, res.clone()).catch(() => {});
        }
        return res;
      })
    );
    return;
  }

  if (!req.url.startsWith(self.location.origin)) return;

  // Kho câu hỏi: gói có ?v= và hình đặt tên theo nội dung không bao giờ đổi, nên lấy bản đã lưu trước
  if (urlObj.pathname.includes('/bank/v2/') && (urlObj.searchParams.has('v') || urlObj.pathname.endsWith('.webp'))) {
    event.respondWith(
      caches.open(BANK_CACHE_NAME).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res && res.status === 200) {
          cache.put(req, res.clone())
            .then(() => cache.keys())
            .then((keys) => (keys.length > BANK_CACHE_MAX ? Promise.all(keys.slice(0, 300).map((k) => cache.delete(k))) : null))
            .catch(() => {});
        }
        return res;
      })
    );
    return;
  }

  // Stale-While-Revalidate cho các file PDF tĩnh nội bộ (/pdfs/)
  if (urlObj.pathname.includes('/pdfs/')) {
    event.respondWith(
      caches.open(PDF_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req);
        const netPromise = fetch(req)
          .then((res) => {
            if (res && res.status === 200) cache.put(req, res.clone()).catch(() => {});
            return res;
          })
          .catch(() => cached);
        return cached || netPromise;
      })
    );
    return;
  }

  event.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((cached) => cached || caches.match('./index.html')))
  );
});
