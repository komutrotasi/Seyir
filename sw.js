/* Seyir: sürümlü uygulama kabuğu; kapsamı ve boyutu sınırlı çalışma önbelleği. */
// GENERATED-PRECACHE-START
const RELEASE = "111576b5400d1084";
const PRECACHE_ASSETS = [
    "./",
    "./index.html",
    "./admin.html",
    "./manifest.json",
    "./img/seyir-icon.svg",
    "./img/seyir-icon-192.png",
    "./img/seyir-icon-512.png",
    "./css/fonts/UthmanicHafs.otf",
    "./webfonts/fa-solid-900.woff2",
    "./data/data.json",
    "./data/dini_icerik.json",
    "./data/meb_haberler.json",
    "./css/fontawesome.min.css?v=20260930_ded1c367",
    "./css/seyir.css?v=20261211_94b5dd18",
    "./js/sehir-koordinat.js?v=20260930_5f6f637b",
    "./js/data-policy.js?v=20261211_017ab4b0",
    "./js/meb-duyurular.js?v=20261211_906fed82",
    "./js/audio-store.js?v=20261211_c85d6608",
    "./js/seyir.js?v=20261211_172424f4",
    "./css/admin.css?v=20261211_11fb2bfd",
    "./js/vendor/xlsx.full.min.js?v=20260930_6b3130af",
    "./js/backup.js?v=20261211_4d3e5e1f",
    "./js/backup-handle-store.js?v=20261004_91354023",
    "./js/local-auth.js?v=20261004_aa39bc11",
    "./js/admin-dialogs.js?v=20261211_df559557",
    "./js/admin.js?v=20261211_74f20ba5"
];
// GENERATED-PRECACHE-END
const PREFIX = 'seyir-' + encodeURIComponent(new URL(self.registration.scope).pathname) + '-';
const CACHE_NAME = PREFIX + 'shell-' + RELEASE;
const RUNTIME_NAME = PREFIX + 'runtime-v3';
const GORSEL_BAYT_SINIRI = 32 * 1024 * 1024;
const GORSEL_YAS_SINIRI = 24 * 60 * 60 * 1000;
const ASSETS = new Set(PRECACHE_ASSETS.map(path => new URL(path, self.registration.scope).href));
const PAGE_ASSETS = new Map([
    ['', './'],
    ['index.html', './index.html'],
    ['admin', './admin.html'],
    ['admin.html', './admin.html']
]);

self.addEventListener('install', event => {
    // Tek bir zorunlu varlık bile eksikse eski çalışan sürüm korunur.
    // Açık sekmelerdeki taslak, medya işlemi ve yayın kesilmez. Yeni sürüm,
    // eski sürümün kullandığı son sekme kapanınca tarayıcı tarafından etkinleşir.
    event.waitUntil(caches.open(CACHE_NAME)
        .then(cache => cache.addAll(PRECACHE_ASSETS.map(url => new Request(url, { cache: 'reload' })))));
});
self.addEventListener('activate', event => {
    event.waitUntil((async () => {
        for (const name of await caches.keys()) {
            if (name.startsWith(PREFIX) && name !== CACHE_NAME && name !== RUNTIME_NAME) await caches.delete(name);
            if (name === 'seyir-pano-offline-v1.0') await caches.delete(name);
        }
        try {
            const runtime = await caches.open(RUNTIME_NAME);
            await runtime.delete(new URL('data/data.json', self.registration.scope).href);
        } catch (_) {}
        await self.clients.claim();
    })());
});
const unavailable = () => new Response('İçerik çevrimdışı kullanılamıyor.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
async function network(request) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try { return await fetch(new Request(request, { signal: controller.signal })); }
    finally { clearTimeout(timeout); }
}
let cacheQueue = Promise.resolve();
function remember(key, response, gorselBayt = 0) {
    cacheQueue = cacheQueue.catch(() => {}).then(async () => {
        const cache = await caches.open(RUNTIME_NAME);
        if (gorselBayt) {
            const basliklar = new Headers(response.headers);
            basliklar.set('X-Seyir-Gorsel-Bayt', String(gorselBayt));
            basliklar.set('X-Seyir-Gorsel-Zaman', String(Date.now()));
            response = new Response(response.body, {status: response.status, headers: basliklar});
        }
        await cache.delete(key);
        await cache.put(key, response);
        const keys = await cache.keys();
        let toplamBayt = 0;
        let adet = 0;
        for (const kayit of keys.reverse()) {
            const sonuc = await cache.match(kayit);
            if (!sonuc) continue;
            const bayt = Number(sonuc.headers.get('X-Seyir-Gorsel-Bayt')) || 0;
            const zaman = Number(sonuc.headers.get('X-Seyir-Gorsel-Zaman'));
            const eski = bayt && (Date.now() < zaman || Date.now() - zaman > GORSEL_YAS_SINIRI);
            if (eski || adet >= 64 || toplamBayt + bayt > GORSEL_BAYT_SINIRI) await cache.delete(kayit);
            else {
                toplamBayt += bayt;
                adet++;
            }
        }
    });
    return cacheQueue;
}
self.addEventListener('fetch', event => {
    const req = event.request;
    const url = new URL(req.url);
    const scope = new URL(self.registration.scope);
    if (req.method !== 'GET' || req.headers.has('range') || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
    const relative = url.pathname.slice(scope.pathname.length);
    const pageAsset = req.mode === 'navigate' && PAGE_ASSETS.get(relative);
    if (pageAsset) {
        event.respondWith((async () => {
            const cache = await caches.open(CACHE_NAME);
            const page = await cache.match(new URL(pageAsset, scope).href);
            if (!page || (page.redirected && new URL(page.url).origin !== scope.origin)) {
                return network(req).catch(unavailable);
            }
            // Cloudflare'ın 307 ile ulaşılan HTML yanıtını tarayıcı gezinmede reddeder.
            // HTML gövdesini ve güvenlik başlıklarını yeni bir sayfa yanıtında koru.
            return page.redirected ? new Response(page.body, {
                status: page.status, statusText: page.statusText, headers: page.headers
            }) : page;
        })());
        return;
    }
    // API yanıtlarını burada güncelmiş gibi sunma; tarih/konum kontrolü istemcide yapılır.
    const isData = ['data/data.json', 'data/dini_icerik.json', 'data/meb_haberler.json'].includes(relative);
    const key = isData ? new URL(relative, scope).href : req.url;
    if (isData) {
        event.respondWith((async () => {
            try {
                const res = await network(req);
                if (res.ok) { await remember(key, res.clone()).catch(() => {}); return res; }
            } catch (_) { /* Aynı veri dosyasının son sağlam kopyasına dön. */ }
            return await (await caches.open(RUNTIME_NAME)).match(key) || await (await caches.open(CACHE_NAME)).match(key) || unavailable();
        })());
        return;
    }
    if (ASSETS.has(req.url)) {
        event.respondWith((async () => await (await caches.open(CACHE_NAME)).match(req) || await network(req).catch(unavailable))());
        return;
    }
    if (req.destination === 'image') {
        event.respondWith((async () => {
            const cache = await caches.open(RUNTIME_NAME);
            const hit = await cache.match(key);
            const zaman = Number(hit?.headers.get('X-Seyir-Gorsel-Zaman'));
            if (hit && Date.now() >= zaman && Date.now() - zaman <= GORSEL_YAS_SINIRI) return hit;
            if (hit) await cache.delete(key);
            try {
                const res = await network(req);
                const bayt = Number(res.headers.get('Content-Length'));
                if (res.ok && Number.isSafeInteger(bayt) && bayt > 0 && bayt <= 8 * 1024 * 1024
                    && !res.headers.get('Content-Encoding') && /^image\//.test(res.headers.get('Content-Type') || '')) {
                    await remember(key, res.clone(), bayt).catch(() => {});
                }
                return res;
            } catch (_) { return unavailable(); }
        })());
    }
});
