<?php
// PHP kurulumunda haber ve görsel geçitlerinin ortak istek sınırları.

function seyirHttpKokeni($adres) {
    if ($adres === '' || preg_match('~[\x00-\x20\x7f\\\\]~', $adres)) return '';
    $parca = parse_url($adres);
    $sema = strtolower($parca['scheme'] ?? '');
    $host = strtolower($parca['host'] ?? '');
    if (!in_array($sema, array('http', 'https'), true) || $host === '' || isset($parca['user']) || isset($parca['pass'])) return '';
    $standart = $sema === 'https' ? 443 : 80;
    $port = $parca['port'] ?? $standart;
    return $sema . '://' . $host . ($port === $standart ? '' : ':' . $port);
}

function seyirMebAyniKaynak($sunucu, $baslik) {
    $tls = !in_array(strtolower((string) ($sunucu['HTTPS'] ?? '')), array('', 'off', '0'), true);
    $sema = $tls || (int) ($sunucu['SERVER_PORT'] ?? 0) === 443 ? 'https' : 'http';
    $beklenen = seyirHttpKokeni($sema . '://' . ($sunucu['HTTP_HOST'] ?? ''));
    $gelen = seyirHttpKokeni($sunucu[$baslik] ?? '');
    $fetchSite = $sunucu['HTTP_SEC_FETCH_SITE'] ?? '';
    return $beklenen !== '' && $gelen === $beklenen && ($fetchSite === '' || $fetchSite === 'same-origin');
}

function seyirMebKaynakAdresi($adres, $tamamla = false) {
    if (!is_string($adres) || $adres === '' || strlen($adres) > 4096 || preg_match('~[\x00-\x20\x7f\\\\]~', $adres)) return '';
    if ($tamamla && !preg_match('~^https?://~i', $adres)) $adres = 'https://' . $adres;
    if ($tamamla) $adres = preg_replace('~^http://~i', 'https://', $adres);
    $parca = parse_url($adres);
    $host = strtolower($parca['host'] ?? '');
    if (strtolower($parca['scheme'] ?? '') !== 'https' || isset($parca['user']) || isset($parca['pass'])
        || ($parca['port'] ?? 443) !== 443 || !preg_match('~^(?:[a-z0-9-]+\.)*meb\.(?:k12|gov)\.tr$~D', $host)) return '';
    return 'https://' . $host . ($parca['path'] ?? '/') . (isset($parca['query']) ? '?' . $parca['query'] : '');
}

function seyirMebAcikIpMi($ip) {
    if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4)) {
        list($a, $b, $c) = array_map('intval', explode('.', $ip));
        return !($a === 0 || $a === 10 || $a === 127 || $a >= 224 ||
            ($a === 100 && $b >= 64 && $b <= 127) || ($a === 169 && $b === 254) ||
            ($a === 172 && $b >= 16 && $b <= 31) || ($a === 192 && ($b === 168 || $b === 0 || ($b === 88 && $c === 99))) ||
            ($a === 198 && ($b === 18 || $b === 19 || ($b === 51 && $c === 100))) || ($a === 203 && $b === 0 && $c === 113));
    }
    if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6)) return false;
    $ip = inet_ntop(inet_pton($ip));
    return preg_match('~^[23][a-f0-9]{3}:~i', $ip) && !preg_match('~^(?:2001:(?:0*:|db8:|[01][a-f0-9]{0,2}:)|2002:|3fff:)~i', $ip);
}

function seyirMebKaynakOku($url, $sinir, $kabul, $html = false) {
    if (!function_exists('curl_init')) throw new RuntimeException('Güvenli dış bağlantı için PHP cURL eklentisi zorunludur.', 503);
    $host = parse_url($url, PHP_URL_HOST);
    $adresler = @gethostbynamel($host) ?: array();
    foreach (@dns_get_record($host, DNS_AAAA) ?: array() as $kayit) {
        if (!empty($kayit['ipv6'])) $adresler[] = $kayit['ipv6'];
    }
    if (!$adresler) throw new RuntimeException('Kaynak DNS kaydı çözümlenemedi.', 502);
    foreach ($adresler as $ip) {
        if (!seyirMebAcikIpMi($ip)) throw new RuntimeException('Özel veya rezerve hedef adres engellendi.', 403);
    }
    $adres = strpos($adresler[0], ':') === false ? $adresler[0] : '[' . $adresler[0] . ']';
    $govde = '';
    $boyutAsildi = false;
    $baglanti = curl_init();
    curl_setopt_array($baglanti, array(
        CURLOPT_URL => $url,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
        CURLOPT_PROXY => '',
        CURLOPT_TIMEOUT => 25,
        CURLOPT_CONNECTTIMEOUT => 8,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_SSL_VERIFYHOST => 2,
        CURLOPT_USERAGENT => 'Seyir-Dijital-Pano/1.0',
        CURLOPT_REFERER => 'https://' . $host . '/',
        CURLOPT_HTTPHEADER => array('Accept: ' . $kabul, 'Accept-Language: tr-TR,tr;q=0.9'),
        CURLOPT_ENCODING => '',
        CURLOPT_RESOLVE => array($host . ':443:' . $adres),
        CURLOPT_HEADERFUNCTION => function ($curl, $satir) use ($sinir, &$boyutAsildi) {
            if (stripos($satir, 'Content-Length:') === 0 && (int) substr($satir, 15) > $sinir) {
                $boyutAsildi = true;
                return 0;
            }
            return strlen($satir);
        },
        CURLOPT_WRITEFUNCTION => function ($curl, $parca) use ($sinir, &$govde, &$boyutAsildi) {
            if (strlen($govde) + strlen($parca) > $sinir) {
                $boyutAsildi = true;
                return 0;
            }
            $govde .= $parca;
            return strlen($parca);
        }
    ));
    $sonuc = curl_exec($baglanti);
    $kod = (int) curl_getinfo($baglanti, CURLINFO_HTTP_CODE);
    $tur = (string) curl_getinfo($baglanti, CURLINFO_CONTENT_TYPE);
    $hata = curl_errno($baglanti);
    curl_close($baglanti);
    if ($boyutAsildi) throw new RuntimeException('Yanıt boyutu sınırı aşıldı.', 413);
    if ($hata === CURLE_OPERATION_TIMEDOUT) throw new RuntimeException('Kaynak yanıt süresi aşıldı.', 504);
    if ($sonuc === false || $kod < 200 || $kod >= 300) throw new RuntimeException('MEB kaynağı alınamadı; yönlendirmeler takip edilmez.', 502);
    if ($html && !preg_match('~^(?:text/html|application/xhtml\+xml)(?:;|$)~i', $tur)) {
        throw new RuntimeException('Kaynak HTML içerik türünde olmalıdır.', 415);
    }
    return $govde;
}
