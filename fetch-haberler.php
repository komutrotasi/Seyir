<?php
/**
 * fetch-haberler.php
 * MEB okul sitesinden haberleri anlık olarak çeker ve JSON yanıtı döndürür.
 * Okula özgü içerik sunucuya yazılmaz; çağıran tarayıcı kendi yerel alanına kaydeder.
 * PHP 7.2+ uyumlu.
 *
 * ─── Madde 1.1: cPanel cURL/haber çekme düzeltmesi ───
 *   - DNS/IP sabitlemeli cURL bağlantısı ve kesin yanıt boyutu sınırı
 *   - User-Agent, Referer, Accept header'ları
 *   - Yapılandırılmış JSON hata yanıtı
 *   - haberbant, pgwSlider ve Owl Carousel tabanlı farklı MEB temaları
 *
 * Görseller sunucuya kaydedilmez; doğrulanmış MEB adresleri aynı alan adındaki
 * geçici görsel aracısı üzerinden tarayıcıya iletilir.
 */

require_once __DIR__ . '/lib/meb-parser.php';
require_once __DIR__ . '/lib/rate-limit.php';
require_once __DIR__ . '/lib/meb-request.php';

error_reporting(0);
ini_set('display_errors', 0);

// JSON yanıt header'ı (seyir.js fetch ile çağırdığında temiz parse edilsin)
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function seyirHaberHizSiniri($limit = 12, $pencere = 60) {
    return !seyirHizSiniriniAsiyorMu('haber', $limit, $pencere);
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    http_response_code(405);
    header('Allow: POST');
    echo json_encode(array('durum' => 'hata', 'kod' => 405, 'mesaj' => 'Bu servis yalnızca paneldeki yenileme butonuyla kullanılabilir.'), JSON_UNESCAPED_UNICODE);
    exit;
}

if (!seyirMebAyniKaynak($_SERVER, 'HTTP_ORIGIN')) {
    jsonHataYaniti('İstek kaynağına izin verilmedi.', 403);
}
if (!seyirHaberHizSiniri()) {
    header('Retry-After: 60');
    jsonHataYaniti('Çok fazla haber yenileme isteği gönderildi.', 429);
}
if (!preg_match('~^application/x-www-form-urlencoded(?:;|$)~i', $_SERVER['CONTENT_TYPE'] ?? '')) {
    jsonHataYaniti('İstek içerik türü desteklenmiyor.', 415);
}
$govde = file_get_contents('php://input', false, null, 0, 8193);
if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 8192 || strlen($govde) > 8192) {
    jsonHataYaniti('İstek gövdesi sınırı aşıldı.', 413);
}
parse_str($govde, $form);
$istenenUrl = $form['url'] ?? '';
$kaynakUrl = seyirMebKaynakAdresi(is_string($istenenUrl) ? trim($istenenUrl) : '', true);
if ($kaynakUrl === '') jsonHataYaniti('Yalnızca resmî HTTPS MEB adreslerine izin verilir.', 400);
$kaynakBase = seyirHttpKokeni($kaynakUrl);

/**
 * Yapılandırılmış JSON hata yanıtı döndür ve çık (Madde 4.3)
 */
function jsonHataYaniti($mesaj, $kod = 500, $ekBilgi = array()) {
    $httpKod = (int) $kod;
    if ($httpKod < 400 || $httpKod > 599) $httpKod = 500;
    http_response_code($httpKod);
    $yanit = array(
        'durum'       => 'hata',
        'mesaj'       => $mesaj,
        'kod'         => $kod,
        'zaman'       => date('Y-m-d H:i:s')
    );
    if (!empty($ekBilgi)) {
        $yanit['detay'] = $ekBilgi;
    }
    echo json_encode($yanit, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    exit;
}

function seyirGorselProxyAdresi($url) {
    $url = seyirMebKaynakAdresi($url);
    return $url === '' ? '' : 'fetch-gorsel.php?url=' . rawurlencode($url);
}

try {
    $html = seyirMebKaynakOku($kaynakUrl, 3 * 1024 * 1024, 'text/html,application/xhtml+xml', true);
} catch (RuntimeException $hata) {
    jsonHataYaniti($hata->getMessage(), $hata->getCode());
}

if (function_exists('mb_detect_encoding') && function_exists('mb_convert_encoding')) {
    if (mb_detect_encoding($html, 'UTF-8', true) === false) {
        $html = mb_convert_encoding($html, 'UTF-8', 'ISO-8859-9');
    }
}

$ayristirma = seyirMebHaberleriniAyristir($html, $kaynakBase);
$haberler = $ayristirma['haberler'];
$duyurular = $ayristirma['duyurular'];
$ayristirici = $ayristirma['ayristirici'];

// Uzak görselleri doğrudan tarayıcıya bırakmak bazı MEB sunucularında kırık
// görsele neden oluyor. Aynı alan adındaki salt-okunur aracı CORS/hotlink
// farklarını giderir; sunucuda okul verisi veya görsel dosyası oluşturmaz.
foreach ($haberler as &$haber) {
    if (!empty($haber['gorsel'])) $haber['gorsel'] = seyirGorselProxyAdresi($haber['gorsel']);
}
unset($haber);

// Parser MEB şablonunu tanıyamazsa tarayıcıdaki mevcut okul haberleri korunur.
if (count($haberler) === 0 && $duyurular === null) {
    jsonHataYaniti(
        'Kaynak sayfada desteklenen yapıda haber bulunamadı; bu cihazdaki mevcut haberler korundu.',
        422,
        array('kaynak_url' => $kaynakUrl)
    );
}

// ── 3. JSON kaydet ────────────────────────────────────────────────────────
$veri = array(
    'durum'      => 'basarili',
    'guncelleme' => date('Y-m-d H:i:s'),
    'kaynak'     => $kaynakUrl,
    'haberler'   => $haberler,
    'duyurular'  => $duyurular,
    'istatistik' => array(
        'toplam'        => count($haberler),
        'gorselli'      => count(array_filter($haberler, function($h) { return !empty($h['gorsel']); })),
        'base64_embed'  => count(array_filter($haberler, function($h) { return strpos($h['gorsel'] ?? '', 'data:') === 0; })),
        'metin_only'    => count(array_filter($haberler, function($h) { return $h['tip'] === 'metin'; })),
        'ayristirici'   => $ayristirici
    )
);

// Sonuç yalnızca çağıran tarayıcıya gönderilir; sunucuda okul verisi oluşturulmaz.
echo json_encode($veri, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
