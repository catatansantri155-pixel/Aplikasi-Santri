/* Cache publik saja. Tidak menyimpan halaman akun, RSC, API, atau respons Supabase. */
const CACHE = "santri-public-v4";
const PUBLIC = ["/offline.html", "/brand/logo-192.png", "/brand/logo-512.png"];
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        Promise.all(
          PUBLIC.map((path) =>
            cache.add(
              new Request(path, { cache: "reload", credentials: "omit" }),
            ),
          ),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("santri-public-") && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
// Navigasi yang tersendat memakai halaman offline publik, bukan HTML
// akun lama. Jangan menangkap atau mengulang POST.
async function navigasi(request) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    return await fetch(request, { signal: controller.signal });
  } finally { clearTimeout(timer); }
}
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  // Hanya aset publik yang sudah diprecache; jangan cache respons navigasi,
  // API, RSC, atau berkas Supabase. Logo offline juga perlu dilayani saat
  // permintaan subresource, bukan hanya saat navigasi.
  if (!url.search && PUBLIC.includes(url.pathname)) {
    event.respondWith(
      // Do not reopen a cache that a newer worker just removed.
      caches.match(url.pathname, { cacheName: CACHE }).then(
        (response) => response || fetch(event.request),
      ),
    );
    return;
  }
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    navigasi(event.request).catch(() =>
      caches.match("/offline.html", { cacheName: CACHE })
        .then(
          (response) =>
            response ||
            new Response(
              "Koneksi terputus. Sambungkan internet lalu muat ulang.",
              {
                status: 503,
                headers: { "Content-Type": "text/plain; charset=utf-8" },
              },
            ),
        ),
    ),
  );
});
