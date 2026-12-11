<?php
/**
 * Doğrulanmış MEB haber görsellerini aynı alan adı üzerinden iletir.
 * Dosya veya okul verisi sunucuya kaydedilmez; görsel tarayıcı önbelleğinde tutulur.
 * PHP 7.2+ uyumludur.
 */

error_reporting(0);
ini_set('display_errors', 0);

require_once __DIR__ . '/lib/rate-limit.php';
require_once __DIR__ . '/lib/meb-request.php';

header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');

function seyirGorselHata($mesaj, $kod) {
    http_response_code((int) $kod);
    header('Content-Type: text/plain; charset=utf-8');
    header('Cache-Control: no-store');
    echo $mesaj;
    exit;
}

function seyirGorselHizSiniri($limit = 180, $pencere = 60) {
    return !seyirHizSiniriniAsiyorMu('gorsel', $limit, $pencere);
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    header('Allow: GET');
    seyirGorselHata('Yalnızca GET isteğine izin verilir.', 405);
}

if (!seyirMebAyniKaynak($_SERVER, 'HTTP_REFERER')) {
    seyirGorselHata('İstek kaynağına izin verilmedi.', 403);
}
if (!seyirGorselHizSiniri()) {
    header('Retry-After: 60');
    seyirGorselHata('Çok fazla görsel isteği gönderildi.', 429);
}
$url = seyirMebKaynakAdresi($_GET['url'] ?? '');
if ($url === '') seyirGorselHata('Yalnızca resmî HTTPS MEB görsellerine izin verilir.', 400);
try {
    $govde = seyirMebKaynakOku($url, 8 * 1024 * 1024, 'image/jpeg,image/png,image/webp,image/gif');
} catch (RuntimeException $hata) {
    seyirGorselHata($hata->getMessage(), $hata->getCode());
}

$bilgi = @getimagesizefromstring($govde);
$mime = is_array($bilgi) && !empty($bilgi['mime']) ? strtolower((string) $bilgi['mime']) : '';
$izinliTurler = array('image/jpeg', 'image/png', 'image/webp', 'image/gif');
if (!in_array($mime, $izinliTurler, true)) seyirGorselHata('Kaynak geçerli bir haber görseli değil.', 415);

header('Content-Type: ' . $mime);
header('Content-Length: ' . strlen($govde));
header('Cache-Control: private, max-age=21600');
echo $govde;
