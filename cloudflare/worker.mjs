// Haber ve görsel köprüsü; okul verisi veya görsel sunucuya kaydedilmez.
const encoder = new TextEncoder();
const temelBasliklar = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'SAMEORIGIN',
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()'
};
const csp = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.meb.k12.tr https://*.meb.gov.tr https://*.ytimg.com https://*.youtube.com; font-src 'self' data:; connect-src 'self' https://api.open-meteo.com https://api.aladhan.com; media-src 'self' blob: data: https:; object-src 'none'; frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com; base-uri 'self'; form-action 'self'";

class ServisHatasi extends Error {
    constructor(mesaj, kod = 400) { super(mesaj); this.kod = kod; }
}
function hata(mesaj, kod) { throw new ServisHatasi(mesaj, kod); }
export function guvenliMebUrl(deger, tamamla = false) {
    if (typeof deger !== 'string' || !deger || deger.length > 4096 || /[\x00-\x20\x7f\\]/.test(deger)) hata('Geçersiz kaynak adresi.', 400);
    if (tamamla) deger = /^http:\/\//i.test(deger) ? deger.replace(/^http:/i, 'https:') : (/^https:\/\//i.test(deger) ? deger : 'https://' + deger);
    let adres;
    try { adres = new URL(deger); } catch { hata('Geçersiz kaynak adresi.', 400); }
    const alan = adres.hostname.toLowerCase();
    if (adres.protocol !== 'https:' || /^https?:\/\/[^/?#]*@/i.test(deger) || adres.port ||
        !/^(?:[a-z0-9-]+\.)*meb\.(?:k12|gov)\.tr$/.test(alan)) {
        hata('Yalnızca resmî HTTPS MEB adreslerine izin verilir.', 400);
    }
    adres.hash = '';
    return adres;
}
export function acikIpMi(ip) {
    if (typeof ip !== 'string') return false;
    if (ip.includes(':')) {
        if (!/^[a-f0-9:]+$/i.test(ip)) return false;
        let adres;
        try { adres = new URL('https://[' + ip + ']').hostname.slice(1, -1); } catch { return false; }
        return /^[23][0-9a-f]{3}:/i.test(adres) && !/^(?:2001:(?:0*:|db8:|[01][0-9a-f]{0,2}:)|2002:|3fff:)/i.test(adres);
    }
    if (!/^\d+\.\d+\.\d+\.\d+$/.test(ip)) return false;
    const p = ip.split('.').map(Number);
    if (p.join('.') !== ip || p.some(n => n > 255)) return false;
    const [a, b, c] = p;
    return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
        (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 168 || b === 0 || (b === 88 && c === 99))) ||
        (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) || (a === 203 && b === 0 && c === 113));
}
async function sinirliOku(yanit, sinir, sinyal) {
    if (Number(yanit.headers.get('content-length')) > sinir) { await yanit.body?.cancel(); hata('Yanıt boyutu sınırı aşıldı.', 413); }
    if (!yanit.body) return new Uint8Array();
    const okuyucu = yanit.body.getReader(), parcalar = [];
    let toplam = 0;
    const iptal = () => { void okuyucu.cancel(); };
    sinyal?.addEventListener('abort', iptal, { once: true });
    try {
        while (true) {
            if (sinyal?.aborted) hata('Kaynak yanıt süresi aşıldı.', 504);
            const { value, done } = await okuyucu.read();
            if (sinyal?.aborted) hata('Kaynak yanıt süresi aşıldı.', 504);
            if (done) break;
            toplam += value.byteLength;
            if (toplam > sinir) hata('Yanıt boyutu sınırı aşıldı.', 413);
            parcalar.push(value);
        }
    } finally { sinyal?.removeEventListener('abort', iptal); await okuyucu.cancel().catch(() => {}); }
    const sonuc = new Uint8Array(toplam);
    let konum = 0;
    for (const parca of parcalar) { sonuc.set(parca, konum); konum += parca.byteLength; }
    return sonuc;
}
async function dnsDogrula(adres, getir, sinyal) {
    let adet = 0;
    for (const tur of ['A', 'AAAA']) {
        const cevap = await getir('https://cloudflare-dns.com/dns-query?name=' + encodeURIComponent(adres.hostname) + '&type=' + tur,
            { headers: { Accept: 'application/dns-json' }, redirect: 'manual', signal: sinyal });
        if (!cevap.ok) hata('Kaynak DNS kaydı doğrulanamadı.', 502);
        const veri = JSON.parse(new TextDecoder().decode(await sinirliOku(cevap, 65536, sinyal)));
        if (veri.Status !== 0) hata('Kaynak DNS kaydı doğrulanamadı.', 502);
        for (const kayit of veri.Answer || []) {
            if (kayit.type !== 1 && kayit.type !== 28) continue;
            if (!acikIpMi(kayit.data)) hata('Özel veya rezerve hedef adres engellendi.', 403);
            adet++;
        }
    }
    if (!adet) hata('Kaynak sunucu çözümlenemedi.', 502);
}
async function kaynakOku(adres, sinir, kabul, getir, html = false) {
    const denetleyici = new AbortController();
    const zamanlayici = setTimeout(() => denetleyici.abort(), 25000);
    try {
        await dnsDogrula(adres, getir, denetleyici.signal);
        const cevap = await getir(adres.href, { method: 'GET', redirect: 'manual', signal: denetleyici.signal,
            headers: { 'User-Agent': 'Seyir-Dijital-Pano/1.0', Accept: kabul, 'Accept-Language': 'tr-TR,tr;q=0.9', Referer: adres.origin + '/' } });
        if (!cevap.ok) { await cevap.body?.cancel(); hata('MEB kaynağı alınamadı; yönlendirmeler takip edilmez.', 502); }
        if (Number(cevap.headers.get('content-length')) <= sinir && html
            && !/^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i.test(cevap.headers.get('content-type') || '')) {
            await cevap.body?.cancel();
            hata('Kaynak HTML içerik türünde olmalıdır.', 415);
        }
        return await sinirliOku(cevap, sinir, denetleyici.signal);
    } catch (sorun) {
        if (denetleyici.signal.aborted) hata('Kaynak yanıt süresi aşıldı.', 504);
        throw sorun;
    } finally { clearTimeout(zamanlayici); }
}
function cozumle(metin) {
    const adlar = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', laquo: '«', raquo: '»' };
    return String(metin).replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (tum, ad) => {
        if (ad[0] !== '#') return adlar[ad] ?? tum;
        const sayi = ad[1].toLowerCase() === 'x' ? parseInt(ad.slice(2), 16) : parseInt(ad.slice(1), 10);
        return sayi > 0 && sayi <= 0x10ffff && !(sayi >= 0xd800 && sayi <= 0xdfff) ? String.fromCodePoint(sayi) : '';
    });
}
function ozellik(metin, ad) { return cozumle(metin.match(new RegExp('(?:^|\\s)' + ad + '\\s*=\\s*(["\'])(.*?)\\1', 'is'))?.[2] || '').trim(); }
function baslikTemizle(metin) { return cozumle(metin.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim().slice(0, 1000); }
function mutlak(deger, kok) {
    if (!deger.trim()) return '';
    try { return guvenliMebUrl(new URL(cozumle(deger).replace(/^http:/i, 'https:'), kok + '/').href).href; } catch { return ''; }
}
function duyuruAlani(icerik, sinif) {
    const desen = new RegExp('<([a-z][\\w-]*)\\b[^>]*\\sclass\\s*=\\s*(["\'])(?:[^"\']*\\s)?'
        + sinif + '(?:\\s[^"\']*)?\\2[^>]*>(.*?)</\\1\\s*>', 'is');
    return baslikTemizle(icerik.match(desen)?.[3] || '');
}

function yeniTemaDuyurulari(html, kok) {
    const kutu = /<div\b[^>]*\sid\s*=\s*(["'])duyuruKutusu\1[^>]*>/is.exec(html);
    if (!kutu) return null;
    const baslangic = kutu.index + kutu[0].length;
    const devam = html.slice(baslangic);
    let derinlik = 1;
    let bitis = -1;
    for (const etiket of devam.matchAll(/<\/?div(?=[\s>])[^>]*>/gi)) {
        derinlik += etiket[0][1] === '/' ? -1 : 1;
        if (derinlik === 0) {
            bitis = etiket.index;
            break;
        }
    }
    if (bitis === -1) return null;
    const icerik = devam.slice(0, bitis);
    if (!icerik.trim()) return [];

    const aylar = ['ocak', 'şubat', 'mart', 'nisan', 'mayıs', 'haziran',
        'temmuz', 'ağustos', 'eylül', 'ekim', 'kasım', 'aralık'];
    const okul = new URL(kok).origin;
    const duyurular = new Map();
    for (const [, nitelikler, kart] of icerik.matchAll(/<a\b([^>]*)>(.*?)<\/a\s*>/gis)) {
        if (!ozellik(nitelikler, 'class').split(/\s+/).includes('duyuru-ogesi')) continue;

        const href = mutlak(ozellik(nitelikler, 'href'), kok);
        if (!href) continue;
        const adres = new URL(href);
        if (adres.origin !== okul || !/^\/icerikler\/[^/]+_\d+\.html$/i.test(adres.pathname)) continue;
        const link = okul + adres.pathname;
        const baslik = duyuruAlani(kart, 'duyuru-baslik');
        if (!baslik || duyurular.has(link)) continue;

        const gun = duyuruAlani(kart, 'gun');
        const ay = aylar.indexOf(duyuruAlani(kart, 'ay').toLocaleLowerCase('tr-TR')) + 1;
        const yil = duyuruAlani(kart, 'yil');
        const iso = `${yil}-${String(ay).padStart(2, '0')}-${gun.padStart(2, '0')}`;
        const date = new Date(iso + 'T00:00:00Z');
        const tarih = ay && /^\d{1,2}$/.test(gun) && /^[1-9]\d{3}$/.test(yil)
            && Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso
            ? iso.split('-').reverse().join('.') : '';

        duyurular.set(link, { baslik, icerik: duyuruAlani(kart, 'duyuru-metin'), tarih, link });
        if (duyurular.size >= 12) break;
    }
    return duyurular.size ? [...duyurular.values()] : null;
}

function yeniTemaHaberleri(html, kok) {
    const kartlar = new Map(), mansetler = new Map();
    for (const [, nitelikler, icerik] of html.matchAll(/<a\b([^>]*)>(.*?)<\/a\s*>/gis)) {
        const siniflar = ozellik(nitelikler, 'class').split(/\s+/);
        const kart = siniflar.includes('haber-karti');
        if (!kart && !siniflar.includes('manset-haber-link')) continue;

        const link = mutlak(ozellik(nitelikler, 'href'), kok);
        if (!link || !/^\/icerikler\/[^/]+_\d+\.html$/i.test(new URL(link).pathname)) continue;

        const img = icerik.match(/<img\b([^>]*)>/is)?.[1] || '';
        const gorsel = mutlak(ozellik(img, 'data-src'), kok) || mutlak(ozellik(img, 'src'), kok);
        const baslikHtml = kart ? icerik.match(/<h[1-6]\b[^>]*>(.*?)<\/h[1-6]\s*>/is)?.[1] || '' : icerik;
        const baslik = baslikTemizle(baslikHtml) || ozellik(img, 'alt');

        // Manşette başlık ve görsel aynı haberin ayrı bağlantılarında gelebilir.
        if (kart) {
            if (!kartlar.has(link)) kartlar.set(link, { baslik, gorsel });
        } else {
            const eski = mansetler.get(link);
            mansetler.set(link, { baslik: eski?.baslik || baslik, gorsel: eski?.gorsel || gorsel });
        }
    }
    for (const kayitlar of [kartlar, mansetler]) {
        const haberler = [];
        for (const [link, kayit] of kayitlar) {
            if (!kayit.baslik) continue;
            const gorsel = kayit.gorsel || mansetler.get(link)?.gorsel || '';
            haberler.push({ tip: gorsel ? 'slider' : 'metin', baslik: kayit.baslik, gorsel, link });
            if (haberler.length >= 12) break;
        }
        if (haberler.length) return haberler;
    }
    return [];
}

export function haberleriAyristir(html, kok) {
    let haberler = [], ayristirici = 'yok';
    function ekle(tip, baslik, gorsel, link) {
        const hedef = mutlak(link, kok), ad = baslikTemizle(baslik);
        if (!hedef || !ad || haberler.some(h => h.link === hedef) || haberler.length >= 50) return;
        haberler.push({ tip, baslik: ad, gorsel: mutlak(gorsel, kok), link: hedef });
    }
    const bant = html.match(/<div[^>]+id=["']haberbant["'][^>]*>(.*?)<\/div>\s*<div\s+id=["']bbb["']/is)?.[1];
    if (bant) {
        const resim = bant.match(/<ol[^>]+id=["']resim["'][^>]*>(.*?)<\/ol>/is)?.[1] || '';
        const yazi = bant.match(/<ol[^>]+id=["']yazi["'][^>]*>(.*?)<\/ol>/is)?.[1] || '';
        const resimler = [...resim.matchAll(/<li>\s*<a\s+href="([^"]+)"[^>]*>\s*<img\s+src="([^"]+)"/gis)];
        const yazilar = [...yazi.matchAll(/<a\s+href="([^"]+)"[^>]*>\s*<li>(.*?)<\/li>\s*<\/a>/gis)];
        for (let i = 0; i < Math.max(resimler.length, yazilar.length); i++) ekle('slider', yazilar[i]?.[2] || 'Haber ' + (i + 1), resimler[i]?.[2] || '', resimler[i]?.[1] || yazilar[i]?.[1] || '');
        if (haberler.length) ayristirici = 'tema4-haberbant';
    }
    if (!haberler.length) {
        const pgw = html.match(/<ul[^>]*class=["'][^"']*\bpgwSlider\b[^"']*["'][^>]*>(.*?)<\/ul>/is)?.[1] || '';
        for (const m of pgw.matchAll(/<li>.*?<img\s+src="([^"]+)".*?<a\s+href="([^"]+)"[^>]*>\s*<span>(.*?)<\/span>/gis)) ekle('slider', m[3], m[1], m[2]);
        if (haberler.length) ayristirici = 'tema5-pgwSlider';
    }
    if (!haberler.length) {
        const baslangic = /<(?:div|section)\b[^>]*class\s*=\s*(["'])[^"']*\b(?:main-carousel|main-slider|okul-haberler-slider)\b[^"']*\1[^>]*>/is.exec(html);
        if (baslangic) {
            const kalan = html.slice(baslangic.index + baslangic[0].length);
            const bitis = /<(?:div|section)\b[^>]*class\s*=\s*(["'])[^"']*(?:\bbaglantilar\b|\bduyurular\b|\bcol-xl-4\s+haberler\b|\bduyurular-slider\b)[^"']*\1[^>]*>/is.exec(kalan);
            for (const m of kalan.slice(0, bitis?.index ?? kalan.length).matchAll(/<a\b([^>]*)>(.*?)<\/a>/gis)) {
                const href = ozellik(m[1], 'href'), img = m[2].match(/<img\b([^>]*)>/is);
                if (!/\/icerikler\/(?!icerikler\/listele)[^?#]+_\d+\.html(?:$|[?#])/i.test(href) || !img) continue;
                const baslik = ozellik(m[1], 'title') || ozellik(img[1], 'alt') || m[2].match(/<[^>]+class\s*=\s*(["'])[^"']*\btitle\b[^"']*\1[^>]*>(.*?)<\/[^>]+>/is)?.[2] || '';
                const gorsel = ozellik(img[1], 'src');
                if (gorsel) ekle('slider', baslik, gorsel, href);
                if (haberler.length >= 12) break;
            }
            if (haberler.length) ayristirici = 'genel-meb-slider';
        }
    }
    if (!haberler.length) {
        haberler = yeniTemaHaberleri(html, kok);
        if (haberler.length) ayristirici = 'meb-yeni-tema';
    }
    const blok = html.match(/<div[^>]+id="haber_blok"[^>]*>(.*?)<div\s+class="row">/is)?.[1] || '';
    for (const m of blok.matchAll(/<p[^>]*><a\s+href="([^"]+)"[^>]*>(.*?)<\/a><\/p>/gis)) ekle('metin', m[2], '', m[1]);
    return { haberler, ayristirici, duyurular: yeniTemaDuyurulari(html, kok) };
}
export function gorselTuru(b) {
    if (b.length >= 24 && [137,80,78,71,13,10,26,10].every((n,i) => b[i] === n) && b[12] === 73 && b[13] === 72 && b[14] === 68 && b[15] === 82) return 'image/png';
    if (b.length >= 4 && b[0] === 255 && b[1] === 216 && b[2] === 255 && b.at(-2) === 255 && b.at(-1) === 217) return 'image/jpeg';
    const bas = String.fromCharCode(...b.slice(0, 12));
    if (b.length >= 13 && /^(?:GIF87a|GIF89a)/.test(bas)) return 'image/gif';
    if (b.length >= 16 && bas.startsWith('RIFF') && bas.slice(8) === 'WEBP') return 'image/webp';
    return '';
}
async function hizDogrula(istek, bag) {
    if (!bag) hata('Hız sınırı yapılandırması eksik.', 503);
    const ozet = await crypto.subtle.digest('SHA-256', encoder.encode(istek.headers.get('cf-connecting-ip') || 'bilinmeyen'));
    const anahtar = [...new Uint8Array(ozet)].map(n => n.toString(16).padStart(2, '0')).join('');
    if (!(await bag.limit({ key: anahtar })).success) hata('Çok fazla istek gönderildi.', 429);
}
function ayniKaynak(istek, baslik) {
    let kok;
    try { kok = new URL(istek.headers.get(baslik)).origin; } catch { hata('İstek kaynağına izin verilmedi.', 403); }
    const fetchSite = istek.headers.get('sec-fetch-site');
    if (kok !== new URL(istek.url).origin || (fetchSite && fetchSite !== 'same-origin')) hata('İstek kaynağına izin verilmedi.', 403);
}
function json(veri, durum = 200) { return new Response(JSON.stringify(veri), { status: durum, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } }); }

export async function istekIsle(istek, ortam, getir = fetch) {
    const yol = new URL(istek.url).pathname;
    let cevap;
    try {
        if (yol === '/admin.php') {
            cevap = new Response(null, { status: 302, headers: { Location: '/admin.html', 'Cache-Control': 'no-store' } });
        } else if (yol === '/fetch-haberler.php') {
            if (istek.method !== 'POST') return baslikEkle(new Response(null, { status: 405, headers: { Allow: 'POST' } }));
            ayniKaynak(istek, 'origin');
            await hizDogrula(istek, ortam.HABER_HIZI);
            if (!/^application\/x-www-form-urlencoded(?:;|$)/i.test(istek.headers.get('content-type') || '')) hata('İstek içerik türü desteklenmiyor.', 415);
            const denetleyici = new AbortController(), zamanlayici = setTimeout(() => denetleyici.abort(), 10000);
            let govde;
            try { govde = await sinirliOku(istek, 8192, denetleyici.signal); } finally { clearTimeout(zamanlayici); }
            const kaynak = guvenliMebUrl((new URLSearchParams(new TextDecoder().decode(govde)).get('url') || '').trim(), true);
            const ham = await kaynakOku(kaynak, 3 * 1024 * 1024, 'text/html,application/xhtml+xml', getir, true);
            let html;
            try { html = new TextDecoder('utf-8', { fatal: true }).decode(ham); } catch { html = new TextDecoder('iso-8859-9').decode(ham); }
            const sonuc = haberleriAyristir(html, kaynak.origin);
            if (!sonuc.haberler.length && sonuc.duyurular === null) hata('Kaynak sayfada desteklenen yapıda haber bulunamadı; bu cihazdaki mevcut haberler korundu.', 422);
            for (const haber of sonuc.haberler) if (haber.gorsel) haber.gorsel = 'fetch-gorsel.php?url=' + encodeURIComponent(haber.gorsel);
            cevap = json({ durum: 'basarili', guncelleme: new Date().toISOString(), kaynak: kaynak.href, haberler: sonuc.haberler, duyurular: sonuc.duyurular,
                istatistik: { toplam: sonuc.haberler.length, gorselli: sonuc.haberler.filter(h => h.gorsel).length, base64_embed: 0, metin_only: sonuc.haberler.filter(h => h.tip === 'metin').length, ayristirici: sonuc.ayristirici } });
        } else if (yol === '/fetch-gorsel.php') {
            if (istek.method !== 'GET') return baslikEkle(new Response(null, { status: 405, headers: { Allow: 'GET' } }));
            ayniKaynak(istek, 'referer');
            await hizDogrula(istek, ortam.GORSEL_HIZI);
            const kaynak = guvenliMebUrl(new URL(istek.url).searchParams.get('url') || '');
            const ham = await kaynakOku(kaynak, 8 * 1024 * 1024, 'image/jpeg,image/png,image/webp,image/gif', getir);
            const tur = gorselTuru(ham);
            if (!tur) hata('Kaynak geçerli bir haber görseli değil.', 415);
            cevap = new Response(ham, { headers: { 'Content-Type': tur, 'Content-Length': String(ham.length), 'Cache-Control': 'private, max-age=21600', 'Referrer-Policy': 'no-referrer' } });
        } else {
            if (!['GET', 'HEAD'].includes(istek.method)) return baslikEkle(new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } }));
            cevap = await ortam.ASSETS.fetch(istek);
        }
    } catch (sorun) {
        const kod = sorun instanceof ServisHatasi ? sorun.kod : 502;
        cevap = json({ durum: 'hata', kod, mesaj: sorun instanceof ServisHatasi ? sorun.message : 'Kaynak servise erişilemedi; mevcut haberler korundu.' }, kod);
        if (kod === 429) cevap.headers.set('Retry-After', '60');
    }
    return baslikEkle(cevap);
}
function baslikEkle(cevap) {
    const sonuc = new Response(cevap.body, cevap);
    for (const [ad, deger] of Object.entries(temelBasliklar)) if (!sonuc.headers.has(ad)) sonuc.headers.set(ad, deger);
    sonuc.headers.set('Content-Security-Policy', csp);
    return sonuc;
}
export default { fetch(istek, ortam) { return istekIsle(istek, ortam); } };
