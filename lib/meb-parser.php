<?php
/**
 * MEB okul sayfaları için saf HTML ayrıştırıcı.
 * Ağ erişimi ve dosya yazımı yapmaz; böylece örnek HTML'lerle test edilebilir.
 * PHP 7.2+ uyumludur.
 */

function seyirHtmlOzellikDegeri($ozellikler, $ad) {
    $desen = '~(?:^|\s)' . preg_quote($ad, '~') . '\s*=\s*(["\'])(.*?)\1~isu';
    if (!preg_match($desen, (string) $ozellikler, $eslesme)) return '';
    return html_entity_decode(trim($eslesme[2]), ENT_QUOTES | ENT_HTML5, 'UTF-8');
}

function seyirMutlakMebUrl($url, $kaynakBase) {
    $url = html_entity_decode(trim((string) $url), ENT_QUOTES | ENT_HTML5, 'UTF-8');
    if ($url === '') return '';
    if (strpos($url, '//') === 0) return 'https:' . $url;
    if (preg_match('~^https?://~i', $url)) return preg_replace('~^http://~i', 'https://', $url);
    return rtrim($kaynakBase, '/') . '/' . ltrim($url, '/');
}

function seyirTemizHaberBasligi($deger) {
    $metin = html_entity_decode(strip_tags((string) $deger), ENT_QUOTES | ENT_HTML5, 'UTF-8');
    $metin = preg_replace('/\s+/u', ' ', $metin);
    return trim((string) $metin);
}

function seyirYeniTemaMebUrl($deger, $kaynakBase) {
    if (preg_match('~[\x00-\x20\x7f]|\\\\~', $deger)) return '';
    $adres = seyirMutlakMebUrl($deger, $kaynakBase);
    $parcalar = parse_url($adres);
    if (($parcalar['scheme'] ?? '') !== 'https' ||
        !preg_match('~(?:^|\.)meb\.(?:k12|gov)\.tr$~iD', $parcalar['host'] ?? '') ||
        isset($parcalar['user']) || isset($parcalar['pass']) ||
        (isset($parcalar['port']) && $parcalar['port'] !== 443)) return '';
    return explode('#', $adres, 2)[0];
}

function seyirDuyuruAlani($icerik, $sinif) {
    $desen = '~<([a-z][\w-]*)\b[^>]*\sclass\s*=\s*(["\'])(?:[^"\']*\s)?'
        . preg_quote($sinif, '~') . '(?:\s[^"\']*)?\2[^>]*>(.*?)</\1\s*>~is';
    if (!preg_match($desen, $icerik, $eslesme)) return '';
    $metin = seyirTemizHaberBasligi($eslesme[3]);
    preg_match('/^.{0,1000}/u', $metin, $kisaltma);
    return $kisaltma[0] ?? '';
}

function seyirYeniTemaMebDuyurulari($html, $kaynakBase) {
    $kutuDeseni = '~<div\b[^>]*\sid\s*=\s*(["\'])duyuruKutusu\1[^>]*>~is';
    if (!preg_match($kutuDeseni, $html, $kutu, PREG_OFFSET_CAPTURE)) return null;
    $devam = substr($html, $kutu[0][1] + strlen($kutu[0][0]));
    $derinlik = 1;
    $bitis = null;
    preg_match_all('~</?div(?=[\s>])[^>]*>~i', $devam, $etiketler, PREG_OFFSET_CAPTURE);
    foreach ($etiketler[0] as $etiket) {
        $derinlik += $etiket[0][1] === '/' ? -1 : 1;
        if ($derinlik === 0) {
            $bitis = $etiket[1];
            break;
        }
    }
    if ($bitis === null) return null;
    $icerik = substr($devam, 0, $bitis);
    if (trim($icerik) === '') return array();

    $aylar = array('ocak', 'şubat', 'mart', 'nisan', 'mayıs', 'haziran',
        'temmuz', 'ağustos', 'eylül', 'ekim', 'kasım', 'aralık');
    $okul = strtolower(parse_url($kaynakBase, PHP_URL_HOST) ?? '');
    $duyurular = array();
    preg_match_all('~<a\b([^>]*)>(.*?)</a\s*>~is', $icerik, $baglantilar, PREG_SET_ORDER);
    foreach ($baglantilar as $baglanti) {
        $siniflar = preg_split('/\s+/', seyirHtmlOzellikDegeri($baglanti[1], 'class'));
        if (!in_array('duyuru-ogesi', $siniflar, true)) continue;

        $adres = parse_url(seyirYeniTemaMebUrl(seyirHtmlOzellikDegeri($baglanti[1], 'href'), $kaynakBase));
        $yol = $adres['path'] ?? '';
        if (strtolower($adres['host'] ?? '') !== $okul || !preg_match('~^/icerikler/[^/]+_\d+\.html$~iD', $yol)) continue;
        $yol = preg_replace_callback('/[^\x00-\x7f]+/', function ($parca) {
            return rawurlencode($parca[0]);
        }, $yol);
        $link = 'https://' . $okul . $yol;
        $baslik = seyirDuyuruAlani($baglanti[2], 'duyuru-baslik');
        if ($baslik === '' || isset($duyurular[$link])) continue;

        $gun = seyirDuyuruAlani($baglanti[2], 'gun');
        $ayMetni = seyirDuyuruAlani($baglanti[2], 'ay');
        $ay = array_search(strtolower(strtr($ayMetni, array('I' => 'ı', 'İ' => 'i', 'Ş' => 'ş',
            'Ğ' => 'ğ', 'Ü' => 'ü', 'Ö' => 'ö', 'Ç' => 'ç'))), $aylar, true);
        $yil = seyirDuyuruAlani($baglanti[2], 'yil');
        $tarih = $ay !== false && preg_match('/^\d{1,2}$/D', $gun) && preg_match('/^[1-9]\d{3}$/D', $yil)
            && checkdate($ay + 1, (int) $gun, (int) $yil)
            ? sprintf('%02d.%02d.%s', $gun, $ay + 1, $yil) : '';

        $duyurular[$link] = array('baslik' => $baslik, 'icerik' => seyirDuyuruAlani($baglanti[2], 'duyuru-metin'),
            'tarih' => $tarih, 'link' => $link);
        if (count($duyurular) >= 12) break;
    }
    return $duyurular ? array_values($duyurular) : null;
}

function seyirYeniTemaMebHaberleri($html, $kaynakBase) {
    $kartlar = array();
    $mansetler = array();
    preg_match_all('~<a\b([^>]*)>(.*?)</a\s*>~is', $html, $baglantilar, PREG_SET_ORDER);
    foreach ($baglantilar as $baglanti) {
        $siniflar = preg_split('/\s+/', seyirHtmlOzellikDegeri($baglanti[1], 'class'));
        $kart = in_array('haber-karti', $siniflar, true);
        if (!$kart && !in_array('manset-haber-link', $siniflar, true)) continue;

        $link = seyirYeniTemaMebUrl(seyirHtmlOzellikDegeri($baglanti[1], 'href'), $kaynakBase);
        if (!preg_match('~^/icerikler/[^/]+_\d+\.html$~iD', parse_url($link, PHP_URL_PATH) ?? '')) continue;

        preg_match('~<img\b([^>]*)>~is', $baglanti[2], $img);
        $ozellikler = $img[1] ?? '';
        $gorsel = seyirYeniTemaMebUrl(seyirHtmlOzellikDegeri($ozellikler, 'data-src'), $kaynakBase)
            ?: seyirYeniTemaMebUrl(seyirHtmlOzellikDegeri($ozellikler, 'src'), $kaynakBase);

        $baslik = $baglanti[2];
        if ($kart) {
            preg_match('~<h[1-6]\b[^>]*>(.*?)</h[1-6]\s*>~is', $baglanti[2], $baslikEslesmesi);
            $baslik = $baslikEslesmesi[1] ?? '';
        }
        $baslik = seyirTemizHaberBasligi($baslik)
            ?: seyirHtmlOzellikDegeri($ozellikler, 'alt');

        // Manşette başlık ve görsel aynı haberin ayrı bağlantılarında gelebilir.
        if ($kart) {
            if (!isset($kartlar[$link])) $kartlar[$link] = array('baslik' => $baslik, 'gorsel' => $gorsel);
        } else {
            $eski = $mansetler[$link] ?? array('baslik' => '', 'gorsel' => '');
            $mansetler[$link] = array('baslik' => $eski['baslik'] ?: $baslik, 'gorsel' => $eski['gorsel'] ?: $gorsel);
        }
    }

    $haberler = array();
    foreach (array($kartlar, $mansetler) as $kayitlar) {
        foreach ($kayitlar as $link => $kayit) {
            if ($kayit['baslik'] === '') continue;
            $gorsel = $kayit['gorsel'] ?: ($mansetler[$link]['gorsel'] ?? '');
            $haberler[] = array('tip' => $gorsel === '' ? 'metin' : 'slider',
                'baslik' => $kayit['baslik'], 'gorsel' => $gorsel, 'link' => $link);
            if (count($haberler) >= 12) break;
        }
        if ($haberler) break;
    }
    return $haberler;
}

function seyirGenelMebSliderHaberleri($html, $kaynakBase) {
    $sonuclar = array();
    $baslangicDesenleri = array(
        '~<(?:div|section)\b[^>]*class\s*=\s*(["\'])[^"\']*\bmain-carousel\b[^"\']*\1[^>]*>~isu',
        '~<(?:div|section)\b[^>]*class\s*=\s*(["\'])[^"\']*\bmain-slider\b[^"\']*\1[^>]*>~isu',
        '~<(?:div|section)\b[^>]*class\s*=\s*(["\'])[^"\']*\bokul-haberler-slider\b[^"\']*\1[^>]*>~isu'
    );

    $baslangic = null;
    $acilisUzunlugu = 0;
    foreach ($baslangicDesenleri as $desen) {
        if (preg_match($desen, $html, $eslesme, PREG_OFFSET_CAPTURE)) {
            $aday = $eslesme[0][1];
            if ($baslangic === null || $aday < $baslangic) {
                $baslangic = $aday;
                $acilisUzunlugu = strlen($eslesme[0][0]);
            }
        }
    }
    if ($baslangic === null) return $sonuclar;

    $kalan = substr($html, $baslangic + $acilisUzunlugu);
    $bitisDeseni = '~<(?:div|section)\b[^>]*class\s*=\s*(["\'])[^"\']*(?:\bbaglantilar\b|\bduyurular\b|\bcol-xl-4\s+haberler\b|\bduyurular-slider\b)[^"\']*\1[^>]*>~isu';
    $bitis = strlen($kalan);
    if (preg_match($bitisDeseni, $kalan, $bitisEslesme, PREG_OFFSET_CAPTURE)) {
        $bitis = $bitisEslesme[0][1];
    }
    $sliderHtml = substr($kalan, 0, $bitis);

    if (!preg_match_all('~<a\b([^>]*)>(.*?)</a>~isu', $sliderHtml, $baglantilar, PREG_SET_ORDER)) {
        return $sonuclar;
    }

    $gorulenLinkler = array();
    foreach ($baglantilar as $baglanti) {
        $href = seyirHtmlOzellikDegeri($baglanti[1], 'href');
        if (!preg_match('~/icerikler/(?!icerikler/listele)[^?#]+_\d+\.html(?:$|[?#])~iu', $href)) continue;
        if (!preg_match('~<img\b([^>]*)>~isu', $baglanti[2], $gorselEslesme)) continue;

        $link = seyirMutlakMebUrl($href, $kaynakBase);
        if ($link === '' || isset($gorulenLinkler[$link])) continue;
        $gorsel = seyirMutlakMebUrl(seyirHtmlOzellikDegeri($gorselEslesme[1], 'src'), $kaynakBase);
        if ($gorsel === '') continue;

        $baslik = seyirHtmlOzellikDegeri($baglanti[1], 'title');
        if ($baslik === '') $baslik = seyirHtmlOzellikDegeri($gorselEslesme[1], 'alt');
        if ($baslik === '' && preg_match('~<[^>]+class\s*=\s*(["\'])[^"\']*\btitle\b[^"\']*\1[^>]*>(.*?)</[^>]+>~isu', $baglanti[2], $baslikEslesme)) {
            $baslik = $baslikEslesme[2];
        }
        $baslik = seyirTemizHaberBasligi($baslik);
        if ($baslik === '') continue;

        $gorulenLinkler[$link] = true;
        $sonuclar[] = array('tip' => 'slider', 'baslik' => $baslik, 'gorsel' => $gorsel, 'link' => $link);
        if (count($sonuclar) >= 12) break;
    }
    return $sonuclar;
}

function seyirMebHaberleriniAyristir($html, $kaynakBase) {
    $haberler = array();
    $ayristirici = 'yok';

    if (preg_match('/<div[^>]+id=["\']haberbant["\'][^>]*>(.*?)<\/div>\s*<div\s+id=["\']bbb["\']/si', $html, $haberbantMatch)) {
        $resimler = array();
        $yazilar = array();
        if (preg_match('/<ol[^>]+id=["\']resim["\'][^>]*>(.*?)<\/ol>/si', $haberbantMatch[1], $resimOl)) {
            preg_match_all('/<li>\s*<a\s+href="([^"]+)"[^>]*>\s*<img\s+src="([^"]+)"/si', $resimOl[1], $items, PREG_SET_ORDER);
            foreach ($items as $item) $resimler[] = array('link' => $item[1], 'gorsel' => $item[2]);
        }
        if (preg_match('/<ol[^>]+id=["\']yazi["\'][^>]*>(.*?)<\/ol>/si', $haberbantMatch[1], $yaziOl)) {
            preg_match_all('/<a\s+href="([^"]+)"[^>]*>\s*<li>(.*?)<\/li>\s*<\/a>/si', $yaziOl[1], $items, PREG_SET_ORDER);
            foreach ($items as $item) $yazilar[] = array('link' => $item[1], 'baslik' => seyirTemizHaberBasligi($item[2]));
        }
        $adet = max(count($resimler), count($yazilar));
        for ($i = 0; $i < $adet; $i++) {
            $gorsel = isset($resimler[$i]) ? seyirMutlakMebUrl($resimler[$i]['gorsel'], $kaynakBase) : '';
            $linkHam = isset($resimler[$i]) ? $resimler[$i]['link'] : (isset($yazilar[$i]) ? $yazilar[$i]['link'] : '');
            $haberler[] = array(
                'tip' => 'slider',
                'baslik' => isset($yazilar[$i]) ? $yazilar[$i]['baslik'] : 'Haber ' . ($i + 1),
                'gorsel' => $gorsel,
                'link' => seyirMutlakMebUrl($linkHam, $kaynakBase)
            );
        }
        if (count($haberler) > 0) $ayristirici = 'tema4-haberbant';
    }

    if (count($haberler) === 0 && preg_match('/<ul[^>]*class=["\'][^"\']*\bpgwSlider\b[^"\']*["\'][^>]*>(.*?)<\/ul>/si', $html, $m)) {
        preg_match_all('/<li>.*?<img\s+src="([^"]+)".*?<a\s+href="([^"]+)"[^>]*>\s*<span>(.*?)<\/span>/si', $m[1], $items, PREG_SET_ORDER);
        foreach ($items as $item) {
            $haberler[] = array(
                'tip' => 'slider',
                'baslik' => seyirTemizHaberBasligi($item[3]),
                'gorsel' => seyirMutlakMebUrl($item[1], $kaynakBase),
                'link' => seyirMutlakMebUrl($item[2], $kaynakBase)
            );
        }
        if (count($haberler) > 0) $ayristirici = 'tema5-pgwSlider';
    }

    if (count($haberler) === 0) {
        $haberler = seyirGenelMebSliderHaberleri($html, $kaynakBase);
        if (count($haberler) > 0) $ayristirici = 'genel-meb-slider';
    }

    if (count($haberler) === 0) {
        $haberler = seyirYeniTemaMebHaberleri($html, $kaynakBase);
        if (count($haberler) > 0) $ayristirici = 'meb-yeni-tema';
    }

    if (preg_match('/<div[^>]+id="haber_blok"[^>]*>(.*?)<div\s+class="row">/si', $html, $m)) {
        preg_match_all('/<p[^>]*><a\s+href="([^"]+)"[^>]*>(.*?)<\/a><\/p>/si', $m[1], $items, PREG_SET_ORDER);
        foreach ($items as $item) {
            $link = seyirMutlakMebUrl($item[1], $kaynakBase);
            $var = false;
            foreach ($haberler as $haber) {
                if ($haber['link'] === $link) { $var = true; break; }
            }
            if (!$var) $haberler[] = array('tip' => 'metin', 'baslik' => seyirTemizHaberBasligi($item[2]), 'gorsel' => '', 'link' => $link);
        }
    }

    return array('haberler' => $haberler, 'ayristirici' => $ayristirici,
        'duyurular' => seyirYeniTemaMebDuyurulari($html, $kaynakBase));
}

