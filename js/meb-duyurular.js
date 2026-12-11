/* MEB duyuruları yalnızca bu tarayıcının geçici pano önbelleğinde tutulur. */
(function (root) {
    'use strict';
    const STORAGE_KEY = 'seyir_meb_duyurular_v1';
    const YENILEME_SURESI = 60 * 60 * 1000;
    const DENEME_SURESI = 10 * 60 * 1000;
    let bellek = null;
    let sonDeneme = null;
    let aktifIstek = null;

    function kaynakAdresi(deger) {
        if (typeof deger !== 'string' || !deger.trim()) return '';
        try {
            const ham = deger.trim();
            const url = new URL(/^https?:\/\//i.test(ham) ? ham : 'https://' + ham);
            if (url.username || url.password || url.port || !/^(?:[a-z0-9-]+\.)*meb\.(?:k12|gov)\.tr$/i.test(url.hostname)) return '';
            return 'https://' + url.hostname + '/';
        } catch (_) {
            return '';
        }
    }

    function duyurulariDogrula(liste, kaynak) {
        if (!Array.isArray(liste) || !kaynak) return null;
        const origin = new URL(kaynak).origin;
        const duyurular = new Map();
        for (const kayit of liste.slice(0, 12)) {
            if (!kayit || typeof kayit.baslik !== 'string' || typeof kayit.link !== 'string'
                || typeof kayit.icerik !== 'string' || typeof kayit.tarih !== 'string') continue;
            let url;
            try { url = new URL(kayit.link); } catch (_) { continue; }
            if (url.origin !== origin || url.username || url.password || !/^\/icerikler\/[^/]+_\d+\.html$/i.test(url.pathname)) continue;
            const link = origin + url.pathname;
            const baslik = kayit.baslik.trim().slice(0, 1000);
            if (!baslik || duyurular.has(link)) continue;
            duyurular.set(link, {
                baslik, link, icerik: kayit.icerik.trim().slice(0, 1000),
                tarih: /^\d{2}\.\d{2}\.\d{4}$/.test(kayit.tarih) ? kayit.tarih : ''
            });
        }
        return liste.length && !duyurular.size ? null : [...duyurular.values()];
    }

    function kaydiOku(kaynak) {
        try {
            const kayit = JSON.parse(localStorage.getItem(STORAGE_KEY));
            if (kayit?.kaynak === kaynak && Number.isFinite(kayit.zaman)) {
                const liste = duyurulariDogrula(kayit.liste, kaynak);
                if (liste && (bellek?.kaynak !== kaynak || kayit.zaman >= bellek.zaman)) return { ...kayit, liste };
            }
        } catch (_) { /* Kota veya bozuk kayıt durumunda bu sekmenin son sonucunu kullan. */ }
        return bellek?.kaynak === kaynak ? bellek : null;
    }

    function oku(kaynak) {
        return kaydiOku(kaynakAdresi(kaynak))?.liste || [];
    }

    function kaydet(kaynak, liste) {
        kaynak = kaynakAdresi(kaynak);
        const gecerli = duyurulariDogrula(liste, kaynak);
        if (!gecerli) return false;
        bellek = { kaynak, zaman: Date.now(), liste: gecerli };
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(bellek)); } catch (_) {}
        return true;
    }

    async function yenile(kaynak, guncelKaynak) {
        if (!kaynak || !navigator.onLine || aktifIstek?.kaynak === kaynak) return false;
        const simdi = Date.now();
        const kayitYasi = simdi - (kaydiOku(kaynak)?.zaman ?? -Infinity);
        if (kayitYasi >= 0 && kayitYasi < YENILEME_SURESI) return false;
        const denemeYasi = simdi - (sonDeneme?.zaman ?? -Infinity);
        if (sonDeneme?.kaynak === kaynak && denemeYasi >= 0 && denemeYasi < DENEME_SURESI) return false;

        const istek = { kaynak };
        aktifIstek = istek;
        sonDeneme = { kaynak, zaman: simdi };
        const denetleyici = new AbortController();
        const zamanlayici = setTimeout(() => denetleyici.abort(), 30000);
        try {
            const cevap = await fetch('fetch-haberler.php', {
                method: 'POST',
                body: new URLSearchParams({ url: kaynak }),
                signal: denetleyici.signal
            });
            if (!cevap.ok) return false;
            const veri = await cevap.json();
            return veri?.durum === 'basarili' && aktifIstek === istek
                && guncelKaynak() === kaynak && kaydet(kaynak, veri.duyurular);
        } catch (_) {
            return false;
        } finally {
            clearTimeout(zamanlayici);
            if (aktifIstek === istek) aktifIstek = null;
        }
    }

    root.SeyirMebDuyurular = { STORAGE_KEY, kaynakAdresi, oku, kaydet, yenile };
})(window);
