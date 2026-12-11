import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import worker, { guvenliMebUrl, acikIpMi, haberleriAyristir, istekIsle } from '../cloudflare/worker.mjs';

let adet = 0;
function kontrol(ad, islev) { islev(); adet++; console.log('BAŞARILI: ' + ad); }
const kok = 'https://ornek.meb.k12.tr';
function phpDegeri(kod, ...degerler) {
    const dosya = fileURLToPath(new URL('../lib/meb-request.php', import.meta.url));
    return JSON.parse(execFileSync('php', ['-r', 'require $argv[1]; echo json_encode(' + kod + ');',
        dosya, ...degerler], { encoding: 'utf8' }));
}
for (const ad of ['tema4-haberbant', 'tema5-pgwslider', 'tema-main-carousel', 'tema6-kutlugun', 'tema-main-slider', 'tema-okul-haberler',
    'tema-yeni-haber-seridi', 'tema-yeni-manset']) {
    kontrol(ad + ': PHP ayrıştırıcısıyla eşlik', () => {
        const yol = new URL('./fixtures/' + ad + '.html', import.meta.url);
        const html = fs.readFileSync(yol, 'utf8');
        const php = JSON.parse(execFileSync('php', ['-r', 'require $argv[1]; echo json_encode(seyirMebHaberleriniAyristir(file_get_contents($argv[2]), $argv[3]));',
            fileURLToPath(new URL('../lib/meb-parser.php', import.meta.url)), fileURLToPath(yol), kok], { encoding: 'utf8' }));
        const js = haberleriAyristir(html, kok);
        for (const sonuc of [php, js]) for (const haber of sonuc.haberler) {
            haber.link = new URL(haber.link).href;
            if (haber.gorsel) haber.gorsel = new URL(haber.gorsel).href;
        }
        assert.deepEqual(js, php);
    });
}
kontrol('MEB adresi normalleştirme', () => {
    const ham = 'http://ornek.meb.k12.tr';
    assert.equal(guvenliMebUrl(ham, true).href, kok + '/');
    assert.equal(phpDegeri('seyirMebKaynakAdresi($argv[2], true)', ham), kok + '/');
});
for (const adres of ['https://evilmeb.gov.tr', 'https://meb.gov.tr.evil.test', 'https://meb.gov.tr@127.0.0.1',
    'https://user@meb.gov.tr', 'https://meb.gov.tr:8443', 'https://127.0.0.1', 'file:///etc/passwd',
    'https://meb.gov.tr\\@127.0.0.1', 'https://meb.gov.tr\n', 'https://meb.gov.tr./', 'https://@meb.gov.tr']) {
    kontrol('İzin dışı adres: ' + JSON.stringify(adres), () => {
        assert.throws(() => guvenliMebUrl(adres));
        assert.equal(phpDegeri('seyirMebKaynakAdresi($argv[2])', adres), '');
    });
}
for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.1.1', '172.16.1.1', '169.254.169.254', '100.64.1.1', '0.0.0.0',
    '192.0.2.1', '198.51.100.1', '203.0.113.1', '224.0.0.1', '::1', 'fc00::1', 'fe80::1', '::ffff:127.0.0.1',
    '2001:db8::1', '2001:0db8::1', '2001:0:0:0:0:0:0:1', '2001:4860:::8888']) {
    kontrol('Özel/rezerve veya geçersiz IP: ' + ip, () => {
        assert.equal(acikIpMi(ip), false);
        assert.equal(phpDegeri('(bool) seyirMebAcikIpMi($argv[2])', ip), false);
    });
}
kontrol('Küresel IP adresleri', () => {
    for (const ip of ['93.184.216.34', '2001:4860:4860::8888']) {
        assert(acikIpMi(ip));
        assert(phpDegeri('(bool) seyirMebAcikIpMi($argv[2])', ip));
    }
});
kontrol('Haberlerde tehlikeli bağlantı engeli', () => {
    const sonuc = haberleriAyristir('<div class="main-slider"><a href="https://evil.test/icerikler/haber_1.html"><img src="https://evil.test/x.png" alt="Başlık"></a></div>', kok);
    assert.equal(sonuc.haberler.length, 0);
});
const ortam = { HABER_HIZI: { limit: async () => ({ success: true }) }, GORSEL_HIZI: { limit: async () => ({ success: true }) },
    ASSETS: { fetch: async () => new Response('statik', { status: 404 }) } };
function istek(yol = '/fetch-haberler.php', ek = {}) {
    return new Request('https://seyir.test' + yol, { method: 'POST', headers: { Origin: 'https://seyir.test',
        'Sec-Fetch-Site': 'same-origin', 'Content-Type': 'application/x-www-form-urlencoded', 'CF-Connecting-IP': '192.0.2.10', ...ek.headers },
        body: 'url=' + encodeURIComponent(kok), ...Object.fromEntries(Object.entries(ek).filter(([ad]) => ad !== 'headers')) });
}
function sahteAg(ek = {}) {
    const cagrilar = [];
    const getir = async (adres, ayar) => {
        cagrilar.push({ adres: String(adres), ayar });
        if (String(adres).startsWith('https://cloudflare-dns.com/')) return Response.json({ Status: 0,
            Answer: String(adres).includes('type=AAAA') ? [] : [{ type: 1, data: ek.ip || '93.184.216.34' }] });
        const yanit = ek.cevap ? ek.cevap() : new Response(fs.readFileSync(new URL('./fixtures/tema4-haberbant.html', import.meta.url)));
        if (ayar.headers.Accept.startsWith('text/html')) yanit.headers.set('Content-Type', ek.icerikTuru || 'text/html; charset=UTF-8');
        return yanit;
    };
    return { getir, cagrilar };
}
async function yanitKontrol(ad, beklenen, talep, bag = ortam, ag = sahteAg()) {
    const cevap = await istekIsle(talep, bag, ag.getir);
    assert.equal(cevap.status, beklenen, ad);
    assert.equal(cevap.headers.get('X-Content-Type-Options'), 'nosniff');
    adet++; console.log('BAŞARILI: ' + ad);
    return { cevap, ag };
}
await yanitKontrol('Yanlış yöntem', 405, new Request('https://seyir.test/fetch-haberler.php'));
await yanitKontrol('Origin zorunlu', 403, istek(undefined, { headers: { Origin: '' } }));
await yanitKontrol('Farklı origin', 403, istek(undefined, { headers: { Origin: 'https://evil.test' } }));
await yanitKontrol('Farklı port', 403, istek(undefined, { headers: { Origin: 'https://seyir.test:8443' } }));
await yanitKontrol('Fetch metadata', 403, istek(undefined, { headers: { 'Sec-Fetch-Site': 'cross-site' } }));
await yanitKontrol('İçerik türü', 415, istek(undefined, { headers: { 'Content-Type': 'application/json' } }));
await yanitKontrol('İstek boyutu', 413, istek(undefined, { body: 'a'.repeat(8193) }));
await yanitKontrol('Hız sınırı yoksa güvenli ret', 503, istek(), { ...ortam, HABER_HIZI: undefined });
const red = await yanitKontrol('Hız sınırı', 429, istek(), { ...ortam, HABER_HIZI: { limit: async ({ key }) => {
    assert.match(key, /^[a-f0-9]{64}$/); return { success: false };
} } });
assert.equal(red.cevap.headers.get('Retry-After'), '60');
const ozelAg = sahteAg({ ip: '127.0.0.1' });
await yanitKontrol('Özel DNS hedefi', 403, istek(), ortam, ozelAg);
assert.equal(ozelAg.cagrilar.length, 1);
const yonlendirme = sahteAg({ cevap: () => new Response(null, { status: 302, headers: { Location: 'https://127.0.0.1' } }) });
await yanitKontrol('Kaynak yönlendirmesi izlenmez', 502, istek(), ortam, yonlendirme);
assert.equal(yonlendirme.cagrilar.length, 3);
assert.equal(yonlendirme.cagrilar[2].ayar.redirect, 'manual');
await yanitKontrol('Haber yanıt sınırı', 413, istek(), ortam, sahteAg({ cevap: () => new Response('x', { headers: { 'Content-Length': String(3 * 1024 * 1024 + 1) } }) }));
await yanitKontrol('Akışta haber yanıt sınırı', 413, istek(), ortam, sahteAg({ cevap: () => new Response(new ReadableStream({ start(c) {
    c.enqueue(new Uint8Array(2 * 1024 * 1024)); c.enqueue(new Uint8Array(2 * 1024 * 1024)); c.close();
} })) }));
await yanitKontrol('HTML dışı haber kaynağı', 415, istek(), ortam, sahteAg({ icerikTuru: 'application/json' }));
await yanitKontrol('Tanınmayan şablon', 422, istek(), ortam, sahteAg({ cevap: () => new Response('<html>Boş</html>') }));
const basarili = await yanitKontrol('Haber servisi sözleşmesi', 200, istek());
const veri = await basarili.cevap.json();
assert.equal(veri.durum, 'basarili');
assert.equal(veri.istatistik.toplam, 1);
assert.match(veri.haberler[0].gorsel, /^fetch-gorsel\.php\?url=/);
assert.equal(basarili.cevap.headers.get('Cache-Control'), 'no-store');
assert(!Object.keys(basarili.ag.cagrilar.at(-1).ayar.headers).some(ad => /cookie|authorization/i.test(ad)));
const yeniTemaHtml = fs.readFileSync(new URL('./fixtures/tema-yeni-haber-seridi.html', import.meta.url));
const yeniTema = await yanitKontrol('Yeni MEB teması haber servisi', 200, istek(), ortam,
    sahteAg({ cevap: () => new Response(yeniTemaHtml) }));
const yeniVeri = await yeniTema.cevap.json();
assert.equal(yeniVeri.istatistik.ayristirici, 'meb-yeni-tema');
assert.equal(yeniVeri.istatistik.toplam, 3);
assert.equal(yeniVeri.istatistik.gorselli, 2);
assert.equal(yeniVeri.haberler[0].gorsel, 'fetch-gorsel.php?url=' + encodeURIComponent(kok + '/meb_iys_dosyalar/deneme.jpg'));
assert.equal(yeniVeri.haberler[2].tip, 'metin');
assert.deepEqual(yeniVeri.duyurular, [
    { baslik: 'Toplantı & Bilgilendirme', icerik: 'Toplantı salonda yapılacaktır.', tarih: '07.12.2026', link: kok + '/icerikler/duyuru_201.html' },
    { baslik: 'İkinci duyuru', icerik: '', tarih: '', link: kok + '/icerikler/%C5%9Fablon_202.html' }
]);
assert.equal(veri.duyurular, null);
const bosDuyuru = await yanitKontrol('Haber bulunmasa da doğrulanmış boş duyuru listesi döner', 200, istek(), ortam,
    sahteAg({ cevap: () => new Response('<div id="duyuruKutusu"></div>') }));
assert.deepEqual((await bosDuyuru.cevap.json()).duyurular, []);
await yanitKontrol('Tanınmayan duyuru kutusu boş listeye dönüşmez', 422, istek(), ortam,
    sahteAg({ cevap: () => new Response('<div id="duyuruKutusu"><p>Belirsiz içerik</p></div>') }));
const gorselIstek = () => new Request('https://seyir.test/fetch-gorsel.php?url=' + encodeURIComponent(kok + '/x.png'),
    { headers: { Referer: 'https://seyir.test/', 'Sec-Fetch-Site': 'same-origin' } });
await yanitKontrol('Görsel kaynağı zorunlu', 403, new Request('https://seyir.test/fetch-gorsel.php'));
await yanitKontrol('HTML görsel olarak iletilmez', 415, gorselIstek(), ortam, sahteAg({ cevap: () => new Response('<svg><script>alert(1)</script></svg>') }));
await yanitKontrol('Görsel boyut sınırı', 413, gorselIstek(), ortam, sahteAg({ cevap: () => new Response('x', { headers: { 'Content-Length': String(8 * 1024 * 1024 + 1) } }) }));
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j0X8AAAAASUVORK5CYII=', 'base64');
const gorsel = await yanitKontrol('Geçerli PNG iletimi', 200, gorselIstek(), ortam, sahteAg({ cevap: () => new Response(png) }));
assert.equal(gorsel.cevap.headers.get('Content-Type'), 'image/png');
assert.deepEqual(Buffer.from(await gorsel.cevap.arrayBuffer()), png);
const gecit = await worker.fetch(new Request('https://seyir.test/admin.php'), ortam, { waitUntil() {} });
assert.equal(gecit.status, 302); assert.equal(gecit.headers.get('Location'), '/admin.html'); adet++;
await yanitKontrol('Eksik statik dosya 404', 404, new Request('https://seyir.test/olmayan'), ortam);
console.log(`${adet} Cloudflare kontrolü başarılı.`);
