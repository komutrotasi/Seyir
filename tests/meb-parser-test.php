<?php
require_once dirname(__DIR__) . '/lib/meb-parser.php';

$senaryolar = array(
    array('tema4-haberbant.html', 'tema4-haberbant', 'Bilim Şenliği Başladı'),
    array('tema5-pgwslider.html', 'tema5-pgwSlider', 'Mezuniyet Törenimiz'),
    array('tema-main-carousel.html', 'genel-meb-slider', 'TEKNOFEST Başarısı'),
    array('tema6-kutlugun.html', 'genel-meb-slider', 'Öğrenciler Sümela Manastırı’nı Ziyaret Etti'),
    array('tema-main-slider.html', 'genel-meb-slider', 'Kitap Okuma Etkinliği'),
    array('tema-okul-haberler.html', 'genel-meb-slider', 'Okullar Arası Spor Turnuvası'),
    array('tema-yeni-haber-seridi.html', 'meb-yeni-tema', 'Bilim & Sanat Etkinliği'),
    array('tema-yeni-manset.html', 'meb-yeni-tema', 'Kütüphane Gezisi')
);

$hata = 0;
foreach ($senaryolar as $senaryo) {
    $yol = __DIR__ . '/fixtures/' . $senaryo[0];
    $html = file_get_contents($yol);
    $sonuc = seyirMebHaberleriniAyristir($html, 'https://ornek.meb.k12.tr');
    $ilk = isset($sonuc['haberler'][0]) ? $sonuc['haberler'][0] : array();
    $basarili = $sonuc['ayristirici'] === $senaryo[1]
        && ($ilk['baslik'] ?? '') === $senaryo[2]
        && strpos((string) ($ilk['link'] ?? ''), 'https://ornek.meb.k12.tr/') === 0
        && strpos((string) ($ilk['gorsel'] ?? ''), 'https://ornek.meb.k12.tr/') === 0;
    if ($senaryo[0] === 'tema-yeni-haber-seridi.html') {
        $basarili = $basarili
            && array_column($sonuc['haberler'], 'baslik') === array('Bilim & Sanat Etkinliği', 'İkinci haber', 'Görselsiz haber')
            && array_column($sonuc['haberler'], 'gorsel') === array(
                'https://ornek.meb.k12.tr/meb_iys_dosyalar/deneme.jpg', 'https://ornek.meb.k12.tr/ikinci.jpg', ''
            )
            && array_column($sonuc['haberler'], 'tip') === array('slider', 'slider', 'metin')
            && $sonuc['duyurular'] === array(
                array('baslik' => 'Toplantı & Bilgilendirme', 'icerik' => 'Toplantı salonda yapılacaktır.',
                    'tarih' => '07.12.2026', 'link' => 'https://ornek.meb.k12.tr/icerikler/duyuru_201.html'),
                array('baslik' => 'İkinci duyuru', 'icerik' => '', 'tarih' => '',
                    'link' => 'https://ornek.meb.k12.tr/icerikler/%C5%9Fablon_202.html')
            );
    }
    if (!$basarili) {
        $hata++;
        fwrite(STDERR, 'BAŞARISIZ: ' . $senaryo[0] . PHP_EOL);
    } else {
        fwrite(STDOUT, 'BAŞARILI: ' . $senaryo[0] . PHP_EOL);
    }
}

$okul = 'https://ornek.meb.k12.tr';
if (seyirMebHaberleriniAyristir('<div id="duyuruKutusu"></div>', $okul)['duyurular'] !== array()
    || seyirMebHaberleriniAyristir('<div id="duyuruKutusu"><p>Belirsiz içerik</p></div>', $okul)['duyurular'] !== null
    || seyirMebHaberleriniAyristir('<main>Eski tema</main>', $okul)['duyurular'] !== null) {
    $hata++;
    fwrite(STDERR, 'BAŞARISIZ: boş ve tanınmayan duyuru alanları' . PHP_EOL);
}

if ($hata > 0) exit(1);
fwrite(STDOUT, "Tüm MEB ayrıştırıcı senaryoları başarılı.\n");
