# Seyir — Cloudflare yayını

6 Kasım 2026: Seyir, statik varlıkları ve haber/görsel köprüsüyle
`seyir-komutrotasi` adlı Cloudflare Worker üzerinde çalışır.
Alan adı `https://seyir.komutrotasi.com` olarak korunur.

## Yeni yayın

GitHub Actions, `main` dalı güncellendiğinde Worker ve tarayıcı testlerini
çalıştırır. Testler geçince aynı commit'ten izin listeli paketi üretir,
`seyir-komutrotasi` Worker'ını dağıtır ve sunulan pano, panel ve Service
Worker dosyalarının SHA-256 özetlerini paketle karşılaştırır. Pull request
koşuları testleri çalıştırır. GitHub Actions'taki **Seyir Cloudflare yayını**
iş akışı, güncel `main` için elle de çalıştırılabilir.

Bir defalık yetkilendirmede GitHub `production` ortamına
`CLOUDFLARE_ACCOUNT_ID` ve `CLOUDFLARE_API_TOKEN` secret'ları eklenir.
Cloudflare'da mevcut Seyir Worker'ını dağıtabilen, mümkün olan en dar
kapsamlı bir API token kullanılır. [Cloudflare GitHub Actions kurulumu](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/)

### Yerel yayın

Depo dışında, daha önce bulunmayan bir hedef kullanılır:

```bash
node tools/encoding-kontrol.js
node tests/cloudflare-worker-test.mjs
node tools/cloudflare-paketi.js /var/tmp/seyir-yeni-yayin
npx --yes --package=node@22 --package=wrangler@4.158.0 -- wrangler deploy --config /var/tmp/seyir-yeni-yayin/wrangler.jsonc
```

Doğrulama testi Node.js ve PHP CLI kullanır. PHP yalnız mevcut
ayrıştırıcıyla sonuç eşliğini karşılaştırmak içindir; Cloudflare'da PHP
çalışmaz. Wrangler en az Node 22 gerektirir; yukarıdaki komut sistemdeki
Node kurulumunu değiştirmez.

Paketleyici boş veri şablonunu, dosya boyutlarını, yerel varlık
başvurularını ve SHA-256 özetlerini denetler. `site/` yalnız çalışma zamanı
dosyaları içerir. Yerel PDF'ler, özel veri dosyaları, kaynak PHP, testler,
belgeler, `.git`, `config/` ve `lib/` yayımlanmaz. Manifest web kökü
dışındadır. Kaynak ağacının tamamı web köküne yüklenmez.

## Haber ve görsel servisleri

- `/fetch-haberler.php`: aynı şema, alan adı ve porttan POST, URL kodlu
  form, en fazla 8 KiB istek ve 3 MiB HTML kaynak yanıtı. Yeni MEB haber şeridi ve manşet
  yapıları dahil sekiz HTML örneğinde PHP sonuç eşliği test edilir.
  Yeni temanın duyuru şeridi aynı yanıtta `duyurular` alanına eklenir.
  Tanınmayan şerit `null`, doğrulanmış boş şerit `[]` döner.
  Haber ve duyuru yapısının ikisi de tanınmazsa yanıt 422 olur.
- `/fetch-gorsel.php`: aynı köken Referer ve GET; en fazla 8 MiB JPEG,
  PNG, GIF veya WebP. SVG/HTML iletilmez. Görsel yalnız tarayıcıda
  önbelleklenir; Worker görsel dosyası oluşturmaz.
- `/admin.php`: eski bağlantıları `/admin.html` adresine yönlendirir.
- Eski `.php` URL'leri uyumluluk için korunur; bu yolları JavaScript
  Worker yanıtlar. Diğer statik yollar Workers Assets tarafından sunulur.

Kaynak adresi yalnız HTTPS `meb.k12.tr`/`meb.gov.tr` ve alt alanları
olabilir. Kimlik bilgili adresler, standart dışı portlar, özel/rezerve
DNS hedefleri ve uzak yönlendirmeler reddedilir. Bağlantı ve gövde okuma
süresi sınırlandırılır; çağıranın cookie/Authorization bilgileri MEB'e
aktarılmaz. PHP cURL doğrulanan IP'ye bağlanır. Worker A/AAAA kayıtlarını
denetler ve ağ çağrıları için Cloudflare'ın genel internet yönlendirme
ayarını kullanır. [Workers uyumluluk ayarı](https://developers.cloudflare.com/workers/configuration/compatibility-flags/#global-fetch-strictly-public)

İstek sınırları Cloudflare'ın yerleşik Rate Limiting bağlarıyla uygulanır:
haber için 12/dakika, görsel için 180/dakika. Anahtar IP'nin SHA-256
özetidir. Sayaçlar konuma göre yaklaşık çalışır; küresel kesin sayaç
veya uygulama veritabanı değildir. Bağ eksikse servis 503 ile reddeder.
Bu davranış [Cloudflare Rate Limiting belgesinde](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)
açıklanır. Ham IP için uygulama günlüğü eklenmez; Worker gözlemlenebilirlik
günlükleri kapalıdır.

Okul ayarları, personel, yerel medya ve kullanıcı yedekleri tarayıcıda
kalmaya devam eder. Site origin'i değişmediği için mevcut tarayıcı
verisinin anahtarları değiştirilmez.

## Geri dönüş

Önce Cloudflare'daki mevcut Worker sürümünü ve dağıtım kimliğini kaydedin.
Bir önceki doğrulanmış Worker sürümüne dönüş yapılabilir. İlk Worker
sürümünden önceki PHP barındırmaya dönüş, eski sağlayıcıdaki dosyalar ve
doğrulanmış DNS hedefiyle ayrı bir işlem gerektirir. Eski hostingde
dosya, hizmet veya posta kaydı silinmedi. Ana alanın Pages yayını ve
e-posta kayıtları bu geçişin kapsamı dışındadır.

Canlı kabulde HTTPS sertifika doğrulaması kapatılmaz. Statik dosya
özetleri paketle karşılaştırılır; negatif kaynak yolları 404, yanlış
yöntemler 405 vermelidir. Haber yenileme ve görsel aracısı gerçek bir MEB
kaynağıyla denetlenir. HTTP kabulü, kullanıcının TV/masaüstü/mobil
tarayıcısındaki etkileşimli kabulün yerine geçmez.
