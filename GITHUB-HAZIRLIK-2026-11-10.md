# Seyir — GitHub gönderim hazırlığı

Tarih: 10 Kasım 2026. Bu belge yerel hazırlığı kaydeder; GitHub'a gönderim veya canlı yayın değildir.

## Dal ve uzak depo

- Hazırlık dalı: `codex/github-hazirlik-2026-11-10`.
- Başlangıç commit'i: `6845a4514394e6d468550e1e9d20066ada0ad50c`.
- Kaynak dal: `feat/tarihli-nobet-kulup-kismi-ice-aktarma`.
- Uzak depo: `komutrotasi/Seyir`; varsayılan `main` ucu `a93f1ee73a0dfbc3e48fadc55a4e9cd37ba5a765`.
- Hazırlık başlangıcında PR #1 açık ve birleştirilmemişti; uzak dal uçları yerel commit'lerle eşleşiyordu. Bu PR değiştirilmedi.

Bu dal mevcut özellik commit'inin üzerine kuruldu. İleride `main` hedefli PR açılırsa tarihli nöbet/kulüp/kısmi içe aktarma commit'i de karşılaştırmaya dahil olur. Gönderimden önce PR #1'in o andaki durumuna göre hedef dal seçilmelidir.

## İnceleme grupları

| Grup | İçerik | Temel doğrulama |
|---|---|---|
| Güncellemede veri koruma | `sw.js`, `js/admin.js`, `js/seyir.js`, HTML sürüm etiketleri, `tests/service-worker-update-test.py` | Gerçek Worker geçişinde taslak, bekleyen yedek, açık pano ve son sekmede etkinleşme |
| Özel belge/yayın sınırı | Apache/Nginx kuralları, PHP yönlendiricisi, PHP paketleyici, `tests/publication-boundary-test.py` | Sentetik belgelerin HTTP ve paket sınırında reddi; açık şablonların erişilebilirliği |
| Cloudflare uyarlaması | `cloudflare/worker.mjs`, `cloudflare/wrangler.jsonc`, `cloudflare/README.md`, `tools/cloudflare-paketi.js`, `tests/cloudflare-worker-test.mjs` | Altı PHP ayrıştırıcısıyla eşlik dahil 56 kontrol; paket özeti ve varlık kontrolü |
| Ortak kontroller/belgeler | `.gitignore`, güvenlik/kodlama araçları, test çalıştırıcı, README, kurulum listesi ve analiz raporu | Sürüm, UTF-8, temiz başlangıç verisi ve test sonuçları |

Ortak dosyalar birden fazla gruba hizmet eder. Yukarıdaki gruplama inceleme içindir; ayrı commit'lerin oluşturulduğu anlamına gelmez. Yerel index yalnız açıkça incelenen dosyalarla hazırlanır.

## Dosya izinleri ve özel veriler

Proje NTFS/FUSE diskte bulunuyor; `chmod` denemesine rağmen dosyalar 0777 olarak görünüyor. Önceki 74 izin farkı uygulama kodu değişikliği değildi. Yalnız bu depoda `core.filemode=false` ayarlandı; global Git ayarı değiştirilmedi. Mevcut izlenen dosyaların index'teki çalıştırılabilir bitleri korunur; gerçek içerik değişiklikleri izlenmeye devam eder.

İlk iki işte taşınan iki PDF, iki özel JSON ve okul görseli web kökü/depo dışında kalır. `data/` yalnız üç açık JSON, erişim kuralı ve şema belgesini içerir. Yerel ortam/kimlik bilgisi dosyaları ve `.wrangler/` index'e alınmaz. Uygulama başlangıç verisi nötr şablon olarak korunur.

## Doğrulama kapsamı

Index'e alınan ağaç depo dışındaki geçici POSIX klasörüne dışa aktarılır. Gönderilecek dosyaların içerikleri çalışma ağacıyla karşılaştırılır; izinsiz belge, özel anahtar/token kalıbı, gereksiz dosya modu veya beklenmeyen dosya eklenmediği kontrol edilir. Tam test çalıştırıcısı ve Worker testleri bu dışa aktarılan ağaçta çalıştırılır.

PHP, Apache ve Nginx için önceki işte edinilen geçici ikililer kullanılır; kalıcı sistem kurulumu yapılmaz. Canlı MEB/Cloudflare kabulü bu yerel testlerin kapsamı dışındadır.

Yeni checkout dosya tarihlerini değiştirdiğinde aynı içerikteki sürüm etiketlerinin hatalı biçimde eskimiş sayılması ayrıca düzeltildi. `tests/release-reproducibility-test.py`, tüm dosya tarihlerini değiştirince HTML/SW'nin aynı kalmasını ve gerçek JS içeriği değişince yeni etiket/kabuk oluşmasını doğrular. Bu test de bütünleşik çalıştırıcıya eklendi.

## Sonuç — doğrulandı

Gönderime hazırlanan 27 dosya index'e alındı. Gereksiz dosya modu farkı, index dışında kalan içerik değişikliği veya izlenmeyen dosya kalmadı. Mevcut izlenen dosyaların index modları ve önceki çalışmalar korundu. Özel belge yolları, yerel ortam dosyaları ve kimlik bilgisi kalıpları ayrıca kontrol edildi.

Index'ten çıkarılan son kopya, kaynak dosyaların tarihleri taşınmadan `python3 tools/test-runner.py` komutunu eksiksiz geçti: 10 mevcut tarayıcı dosyası; güncelleme, yayın sınırı ve sürüm yeniden üretilebilirliği testleri; PHP sözdizimi/ayrıştırıcı, veri politikası, parola, UTF-8, güvenlik ve sürüm kontrolleri başarılı. Gerçek geçici PHP/Apache/Nginx erişim testlerinde 224 belge isteği engellendi. Ayrı çalıştırılan Worker testinde altı PHP eşlik karşılaştırması dahil 56 kontrol geçti. Kontrol atlanmadı.

Sonuç kaydı eklendikten sonra yalnız bu belge ve analiz raporu yeniden index'e alındı; uygulama/test kaynakları doğrulanan kopyayla aynı kaldı. `git diff --cached --check` ve son index/çalışma ağacı eşleşmesi tekrar doğrulandı.

## Sonraki işlem

Yerel hazırlık tamamlandığında değişiklikler index'te incelemeye hazırdır. Commit, push, PR açma ve canlı yayın ayrı işlemlerdir; bu hazırlıkta yapılmaz. Ana test komutunun Worker testini otomatik çağırması, öncelik listesindeki 4. iş kapsamında ele alınacaktır.
