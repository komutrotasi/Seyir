# Seyir Kurulum ve Güvenlik Kontrol Listesi

Seyir tek bir merkezî adresten (`https://seyir.komutrotasi.com`) sunulur. Veritabanı
kullanmaz. Her okulun parolası, adı, logosu, programları ve haberleri yalnızca sistemi
açtığı bilgisayarın ilgili tarayıcı profilinde saklanır.

## 1. Sunucu gereksinimleri

- HTTPS zorunludur. Yerel parola özeti Web Crypto ile yalnızca güvenli bağlantıda çalışır.
- `index.html` ve `admin.html` normal statik dosya olarak sunulmalıdır.
- PHP 7.2+ yalnızca `fetch-haberler.php` ve `fetch-gorsel.php` haber aracıları için gereklidir.
- PHP sunucusunun dış HTTPS bağlantısı için cURL eklentisi gerekir. Güvenli IP sabitlemesi
  sağlanamadığından `allow_url_fopen` yedeği bilinçli olarak kullanılmaz.
- Haber servisi yalnızca resmî `meb.k12.tr` ve `meb.gov.tr` adreslerini kabul eder.
- `config/nginx-seyir.conf.example` veya kökteki `.htaccess` kuralları uygulanmalıdır.

## 2. Okulun ilk kullanımı

1. Okul bilgisayarında `https://seyir.komutrotasi.com` açılır.
2. Sağ alttaki “Designed & Developed by” imza kartına tıklanır.
3. İlk kullanım ekranında bu bilgisayara özel yönetici parolası iki kez yazılır.
4. İlk açılışta nötr Seyir adı ve boş şablon görünür; okul adı, logo, konum ve içerikler panelden girilir.
5. Sonraki kullanımlarda aynı kart doğrudan parola giriş ekranını açar.

Parola açık metin olarak kaydedilmez. Rastgele salt ve 210.000 turlu PBKDF2-SHA256
özeti yerel tarayıcı alanında tutulur. Parola “Genel Ayarlar → Sistem ve Veri Yönetimi”
bölümünden değiştirilebilir.

## 3. Cihaz ve tarayıcı sınırı

- Veriler alan adına değil, alan adını açan tarayıcı profiline özgüdür.
- Başka bilgisayar veya başka tarayıcı aynı okul verilerini otomatik göremez.
- Gizli/özel pencere kullanılmamalıdır; pencere kapanınca veriler kaybolabilir.
- Tarayıcı verileri temizlenirse okul yapılandırması ve parola da silinir.
- Bilgisayar değişmeden önce “Özel Yönetim Yedeği” indirilmelidir.
- Aynı bilgisayarda farklı okullar kullanılacaksa ayrı işletim sistemi/tarayıcı profilleri
  oluşturulmalıdır.

Yerel parola ekranı yanlışlıkla yapılan değişikliklere karşı cihaz kilididir. Bilgisayara
ve tarayıcı geliştirici araçlarına tam erişimi olan teknik bir kişiye karşı sunucu taraflı
hesap güvenliği sağlamaz. Bu model, verinin bilinçli olarak yalnızca okul bilgisayarında
tutulması tercihine dayanır.

## 4. Haberlerin ayrılması

`fetch-haberler.php` seçilen MEB sitesini anlık olarak okur ve sonucu tarayıcıya döndürür.
`fetch-gorsel.php` yalnızca doğrulanmış resmî MEB görsellerini aynı alan adı üzerinden
tarayıcıya iletir. Okul URL'si, haber listesi veya haber görselleri sunucudaki ortak bir
JSON/cache dosyasına yazılmaz. Sonuç `seyir_admin_data` ve gizlilik uygulanmış
`seyir_public_data` içinde yalnızca ilgili bilgisayarda saklanır.

## 5. KVKK ve veri yönetimi

- `seyir_admin_data`: yalnızca yönetim panelinin kullandığı özel yerel veri.
- `seyir_public_data`: panonun okuduğu, görünürlük kuralları uygulanmış yerel kopya.
- Varsayılan personel görünümü görev adıdır; rehber ve ders öğretmeni kapalıdır.
- “Bu Cihazdaki Tüm Yerel Veriyi Sil” okul verileri, parola, yerel ses/video ve Seyir önbelleğini siler. Dışarı indirilmiş yedekleri silmez.
- Özel yönetim yedeği kişisel veri içerebilir; web sunucusuna yüklenmemelidir.

Okul; aydınlatma metni, hukuki sebep, yetkiler ve saklama süresini ayrıca belirlemelidir.
Teknik seçenekler tek başına hukuki uyum garantisi değildir.

## 6. Yayın öncesi kontroller

```bash
node tools/encoding-kontrol.js
node tools/guvenlik-kontrol.js
node tools/surum-guncelle.js --kontrol
python3 tests/publication-boundary-test.py
node --check js/local-auth.js
node --check js/seyir.js
node --check js/admin.js
node tests/local-auth-test.js
php -l admin.php
php -l fetch-haberler.php
php -l fetch-gorsel.php
php -l lib/meb-parser.php
php tests/meb-parser-test.php
```

Kullanıcı tarafından ayrıca ilk parola oluşturma, giriş/çıkış, parola değiştirme, yedek
alma, veri silme ve farklı MEB temalarından haber çekme işlemleri gerçek tarayıcıda manuel
olarak denenmelidir.

Yayın sınırı testi geçici kaynak kopyasına sentetik belgeler ekler; Git ignore,
güvenlik kontrolü ve iki yayın paketini doğrular. PHP, Apache ve Nginx kuruluysa
gerçek HTTP erişim testlerini de çalıştırır; bulunmayan sunucu kontrollerini
`ATLANDI` olarak bildirir. `SEYIR_TEST_PHP`, `SEYIR_TEST_APACHE`,
`SEYIR_APACHE_MODULES` ve `SEYIR_TEST_NGINX` ile geçici ikili yolları verilebilir.


## 7. Dağıtım sınırı

Geliştirme sunucusunu `./baslat-seyir.sh` / `BASLAT-SEYIR.bat` ile yalnızca `127.0.0.1` üzerinde çalıştırın. Bu betikler `tools/dev-router.php` izin listesini uygular. PHP dahili sunucusu `.htaccess` okumaz.

Genel ağda HTTPS, Apache/Nginx erişim kuralları ve yanıt başlıkları ayrıca doğrulanmalıdır. `.git`, `tests`, `tools`, özel yedekler ve eski okul görsellerini dağıtmayın. Kaynak deposunun tamamını web köküne kopyalamayın. `node tools/dagitim-hazirla.js /tmp/seyir-yayin` temiz izin listeli paket oluşturur; bu bir yayınlama işlemi değildir.

Personel çizelgelerini (PDF/Excel), özel JSON dosyalarını ve yerel yedekleri web kökü
dışında, erişimi sınırlandırılmış bir klasörde saklayın. Dosyalar yönetim panelinde
buradan seçilebilir; sunucuya kopyalanmaz. `data/` üzerinden yalnız `data.json`,
`dini_icerik.json` ve `meb_haberler.json` sunulur. Git ignore kuralı web erişimini
engellemez; sunucu kuralları ve izin listeli paket birlikte kullanılmalıdır.

Toplu doğrulama için `python3 tools/test-runner.py` çalıştırın.

## Akıllı tahta ve TV saha kabulü

Test edilen sürümü, cihaz modelini, tarayıcı sürümünü ve test tarihini işletim kaydına yazın. Panoyu bir okul günü boyunca aynı tarayıcı profiliyle açık tutun.

- [ ] Mesai başlangıcında pano tam ekrana döner. Tarihli nöbet ve ilk ders doğru görünür.
- [ ] Bir giriş ve bir çıkış zili hoparlörden birer kez duyulur. Paneli ikinci sekmede açarak doğrulayın. Ses sıfırda sessiz kalır.
- [ ] Tek yerel MP4 oynar. İkinci video eklendiğinde slaytlar ilerler. Sesli video için cihazın verdiği izinle oynatma sınanır.
- [ ] Ağ kesildiğinde çevrimdışı rozeti görünür. Yerel içerik kalır ve bağlantı dönünce uzak veriler yenilenir.
- [ ] Mesai dışında bir tuş veya dokunuş panoyu uyandırır. Üç dakika sonra ekran koruyucu geri gelir. Cihazı yeniden başlatınca pano açılır.
