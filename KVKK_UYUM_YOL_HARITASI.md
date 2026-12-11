# Seyir — KVKK Uyum Yol Haritası

**Hazırlanma ve yerel kaynak kontrol tarihi:** 19 Kasım 2026  
**Durum:** Teknik uygulama ve hukuki değerlendirme planı; uyum sertifikası değildir.  
**Kapsam:** Yalnız Seyir; okul panosu ve yönetimi, tarayıcı kayıtları, medya, dosya yedekleri, MEB aracıları, Open-Meteo, Aladhan, YouTube ve barındırma.  
**Bu çalışmada yapılan:** Mikat yol haritasının bölüm yapısı Seyir'e uyarlandı; yerel kaynaklar ve mevcut iş kayıtlarıyla eşleştirildi. Uygulama kodu, hesap ayarları ve canlı yayın değiştirilmedi. Bu belge hazırlanırken uygulamanın tarayıcı/ağ testleri yeniden çalıştırılmadı.

## 1. Amaç ve temel karar

Seyir, okulun yapılandırmasını ve yönetim kayıtlarını okulun cihazında tutan, üyelik ve merkezî okul veritabanı gerektirmeyen Vanilla JS uygulaması olarak kalacaktır. Gerçek personel ve öğrenci verileri kaynak koda, GitHub'a, başlangıç şablonuna veya yayın paketine eklenmeyecektir. `data/data.json` nötr sıfır-preset olarak korunacaktır.

**Hedef yayın yaklaşımı:** Önce yerel veri, görünürlük, yedek ve silme güvenliği doğrulansın. Dış servisler için veri akışları ve uygun kullanım koşulları belirlensin; gerekmeyen bağlantılar başlatılmasın. Dış içerik kapalıyken temel pano, çizelge, yerel duyuru ve yerel medya çalışabilsin. Bu bir geliştirme hedefidir; mevcut sürümün tüm bu koşulları sağladığı beyanı değildir.

| İşlem | Mevcut/öngörülen akış | Sınır |
| --- | --- | --- |
| Okul ve personel kaydı | Yönetim → aynı tarayıcıdaki özel kayıt | Normal akışta merkezî okul kaydı yok; kod ve ağ testiyle korunacak |
| Panoda gösterim | Özel kayıt → gizlilik uygulanmış yerel açık kopya → ekran | Ekranı gören kişiler de görünürlük değerlendirmesine dahil |
| Dosya yedeği | Tarayıcı → indirilen dosya veya seçilen yerel klasör | Mevcut tam yedek şifreli değildir; yetkili ve korunan yerde tutulmalı |
| Geri yükleme | Seçilen dosya → tarayıcıda doğrulama → yerel kayıt | Hatalı/iptal edilen işlem eski kayıt ve medyayı korumalı |
| Hava/vakit | Tarayıcı → Open-Meteo/Aladhan | Yapılandırılmış koordinatlar ve teknik istek bilgileri değerlendirilir |
| Haber ve görsel | Tarayıcı → Seyir PHP/Worker aracısı → resmî MEB kaynağı | Aracıya okul URL'si/görsel URL'si gider; okul kayıtları ortak dosyaya yazılmaz |
| YouTube/uzak medya | Tarayıcı → ilgili içerik sağlayıcısı | Küçük resim, önizleme ve otomatik oynatma da akışa dahil |
| Siteye erişim | Tarayıcı → barındırma altyapısı | İçerik kaydı ile hosting trafik verileri ayrı incelenir |

Veritabanı bulunmaması veya projenin ücretsiz olması tek başına KVKK kapsamı hakkında sonuç vermez. Okulun personel işlemleri ile geliştirici/site işletmecisinin hosting ve destek süreçlerinin rolleri ayrı değerlendirilecektir. Bu belge bütün tarafların aynı veri sorumlusu olduğunu varsaymaz.

## 2. Mevcut durum: doğrulananlar ve belirsizlikler

Aşağıdaki teknik tespitler 19 Kasım'daki yerel dosya incelemesine dayanır. Önceki test sonuçları kendi tarihleriyle belirtilmiştir; canlı sürümle eşleşme doğrulanmamıştır.

| Bulgu | Kaynak/işaret | Sonuç ve yapılacak iş |
| --- | --- | --- |
| Özel yönetim ve açık pano kaydı ayrılmış | `js/admin.js`, `js/backup.js`, `js/seyir.js`; `seyir_admin_data`, `seyir_public_data` | İzinli alan projeksiyonu, serbest metin ve tüm içe aktarma yolları birlikte sınanacak |
| Başlangıç verisi nötr; konum boş | `data/data.json`, `js/data-policy.js` | Gerçek veri eklenmeyecek; paketleme temiz şablon eşitliğini denetliyor |
| Yerel parola özeti ve süreli oturum var | `js/local-auth.js` | Yerel kilit, veri şifrelemesi veya merkezî hesap güvenliği sayılmayacak |
| Medya ve klasör izni cihazda tutuluyor | `js/audio-store.js`, `js/backup-handle-store.js` | Mevcut tarayıcı depoları silme/yedek envanterine dahil; sunucu veritabanı eklenmeyecek |
| Font ve ikon dosyaları yerel | `index.html`, `admin.html`, `webfonts/`, `css/` | Mikat'taki font taşıma işi burada yeniden açılmayacak; lisans ve ağ kanıtı tamamlanacak (B4) |
| Konum ayarlanırsa hava/vakit istekleri var | `js/seyir.js`: `fetchSchoolWeather`, `fetchNamazVakitleri` | URL'lerde enlem/boylam var; boş konumda çağrı engeli var. Konum seçimi tek başına hukuki incelemenin yerine geçmez |
| YouTube küçük resmi ve iframe kullanılıyor | `js/admin.js`, `js/seyir.js` | `youtube-nocookie.com` kullanımı bütün üçüncü taraf akışlarını kaldırmaz; önizleme de incelenecek |
| MEB aracılarının PHP ve Worker sürümleri var | `fetch-haberler.php`, `fetch-gorsel.php`, `cloudflare/worker.mjs` | İstek, yönlendirme, hata ve günlük davranışı birlikte envantere alınacak (A7) |
| Tam özel yedek ve cihaz içi geçmiş var | `js/backup.js`, `README.md` | SHA-256 bütünlük özeti şifreleme değildir; geçmiş medya kopyalamaz ve cihaz kaybını karşılamaz |
| Saklama ve cihaz temizliği uygulanmış | `js/data-policy.js`, `js/local-auth.js`, `js/admin.js` | Serbest metin, medya, eski sekmeler ve dış yedekler için kapsam ayrıca doğrulanacak |
| A1 ve A2 için önceki yerel doğrulama kaydı var | 15 Kasım test kaydı ve [proje analizindeki test kanıtı](ANALIZ-2026-12-11.md#4-önceki-raporların-yeniden-teyidi) | 19 Kasım belge çalışmasında yeniden test edilmedi. 10 Aralık yerel testleri geçti |
| A3 değişiklikleri ve testi yerel ağaçta mevcut | `removeTeacherAssignments`, `tests/teacher-removal-test.py` | Uygulama başlanmış; tarayıcı testi ve son regresyon sonucu kesinleşmeden tamamlandı işaretlenmeyecek |
| Cloudflare yapılandırmasında observability kapalı | `cloudflare/wrangler.jsonc` | Dosyadaki ayar, hesapta ve canlıda tüm günlüklerin kapalı olduğunun kanıtı değildir |
| Yayın paketleri izin listesi kullanıyor | `tools/dagitim-hazirla.js`, `tools/cloudflare-paketi.js` | Bu iç yol haritası yayın listesinde yok; kamu aydınlatması ayrıca hazırlanmalı |

GitHub erişimi ve Cloudflare hesap/aktif sürüm durumu bu çalışmada yeniden kontrol edilmedi. Önceki taramada GitHub yeniden kimlik doğrulaması istiyordu. Uzak dal, otomatik yayın, sağlayıcı sözleşmeleri, etkin günlükler, saklama süreleri ve gerçek ağ trafiği için güncel kanıt gereklidir (B1).

## 3. Font, ikon ve üçüncü taraf dosyalar

### 3.1. Mevcut durum

Mikat'ın Google Fonts/CDN taşıma planının karşılığı Seyir'de yerel sunumu korumak ve kaynak/lisans kaydını tamamlamaktır. CSP'deki bir izin tek başına o adrese istek yapıldığını kanıtlamaz. Kaynakta yerel başvuru bulunması da tek başına bütün çalışma zamanını doğrulamaz.

### 3.2. Kabul ölçütleri

- [ ] Temiz profil ve eski kurulu PWA ile pano/yönetimde font veya ikon için dış CDN isteği oluşmadığı ölçülsün.
- [ ] SheetJS, Font Awesome, Uthmanic Hafs ve dağıtılan diğer dosyaların kaynak, sürüm, lisans ve özet kayıtları tamamlansın (B4).
- [ ] Paket, CSP ve Service Worker listeleri yerel varlıklarla tutarlı olsun.
- [ ] 1920×1080/16:9 vizör ve Türkçe karakterler korunsun. Arapça yalnız Vaktin Ayeti kartında; `line-height: 2.2` ve `padding-bottom: 8px` korunsun.

## 4. Hava durumu, namaz vakitleri ve MEB akışları

### 4.1. Veri minimizasyonu

Open-Meteo ve Aladhan çağrıları yapılandırılmış enlem/boylamı taşır. Bu incelemede bu fonksiyonların cihaz GPS'ini aldığı gösterilmemiştir; seçilen şehir/ilçe koordinatı ile hassas cihaz konumu aynı kabul edilmeyecektir. Doğrudan bağlantı, sağlayıcıya teknik istek bilgilerini de ulaştırabilir. Personel adları veya çizelgelerin bu API URL'lerine eklendiğine ilişkin bulgu yoktur; bu sınır sentetik ağ testiyle korunacaktır.

MEB aracısı seçilen okul/görsel URL'sini görür. Haber ve fotoğrafın resmî sitede yayımlanmış olması yeniden gösterimin amacını, süresini ve kişisel veri içeriğini değerlendirme ihtiyacını kaldırmaz. Worker'ın DNS sorguları gibi yardımcı ağ çıkışları da envantere dahil edilecektir.

### 4.2. Hedef seçenekler

| Akış | Hedef | Kabul kanıtı |
| --- | --- | --- |
| Hava durumu | Gerekli en düşük konum hassasiyeti; ayrı aç/kapat tercihi | Kapalıyken ilk açılış, yenileme ve hata dönüşünde istek yok |
| Namaz vakti | Yerel hesap veya lisansı uygun takvim seçeneğini değerlendir; harici servis kalırsa ayrı tercih | Şehir/tarih/yöntem doğruluğu, lisans ve ağ kontrolü; `method=13` tek başına resmî takvim kanıtı sayılmaz |
| MEB haberleri | Yönetici tarafından seçilen resmî kaynak; açık yenileme ve görünürlük kuralı | Seçim öncesi istek yok; özel yönetim içeriği istek/günlüğe girmiyor |
| MEB görselleri | İzinli kaynaklar, yazmasız aracı ve sınırlı önbellek | Kaynak, boyut, içerik türü, yönlendirme ve hata testleri |

- [ ] İlk istek, zamanlayıcı, konum değişimi, gece yarısı, eski PWA ve hata tekrar yolları çıkarılsın (K1, K2).
- [ ] Özellik kapatılınca yeni çağrılar ve otomatik tekrarlar dursun; gereksiz konum/önbellek kayıtları temizlensin.
- [ ] Önbellek kullanılması dış servisin veri işlemediği anlamında sunulmasın. Güncellik ve gövde okumasını kapsayan zaman aşımı düzeltmeleri tamamlansın (C3).
- [ ] Yeni proxy veya veritabanı sırf mahremiyet gerekçesiyle eklenmesin; mevcut aracılar sınırları içinde kalsın.

## 5. Pano görünürlüğü, YouTube ve yedek sınırları

Mikat'taki Google/Drive bölümünün Seyir'deki karşılığı mevcut dış medya ve dosya paylaşım riskleridir. Bu yol haritası Drive eşitlemesi, Google oturumu veya üyelik eklemeyi önermemektedir.

- [ ] Görev, baş harf, gizli ve yerel tam ad seçeneklerinin hangi alanlara uygulandığı açıklansın. Baş harf gösterimi otomatik anonimlik sayılmasın; kişi bağlamdan tanınabilir.
- [ ] Koridor/ziyaretçi ekranı ile yetkili yönetim ekranı ayrı değerlendirilsin. Öğrenci adı, fotoğrafı, sağlık bilgisi veya gereksiz kişisel bilgiler duyuru/görsele eklenmesin.
- [ ] Serbest metin, görsel, dosya adı ve medya içeriği yapılandırılmış personel alanları kadar kontrol edilsin. Açık dosya dışa aktarımı kişisel verisiz kabul edilmesin.
- [ ] YouTube küçük resmi, yönetim önizlemesi ve pano iframe'i için sağlayıcı/veri/amaç açıklansın; etkinleştirme öncesi istek oluşmaması hedeflensin. Yerel medya alternatifi korunsun.
- [ ] Uzak MP4 ve diğer medya adreslerinin bağlandığı sağlayıcılar envantere girsin; yalnız YouTube alan adlarıyla sınırlı ağ analizi yapılmasın.
- [ ] Özel yedeğin şifresiz olduğu açıkça anlatılsın. Kurumun korunan dosya alanı, erişim ve saklama kuralı belirlensin. İsteğe bağlı dosya şifrelemesi ayrı bir geliştirme kararıdır; mevcut özellikmiş gibi yazılmasın.
- [ ] Dosya seçme, klasör izni ve tarayıcı konum izni; aydınlatma, hukuki sebep veya aktarım şartlarının yerine geçmiş sayılmasın.

## 6. Hukuki çalışma başlıkları

### 6.1. Roller ve hukuki sebepler

Her akış için veri kategorisi, amaç, karar veren taraf, erişebilenler/alıcılar, hukuki sebep, süre ve silme yöntemi yazılsın. Okulun personel işlemleri, site işletmecisinin hosting/destek işlemleri ve sağlayıcıların işlemleri ayrı değerlendirilsin. Tüm işlemler tek bir açık rıza kutusuna bağlanmasın; her faaliyet için uygun dayanak incelensin. VERBİS durumu gerçek işletmeci/kurum statüsü ve güncel düzenlemelerle ayrıca değerlendirilsin.

### 6.2. Çocuklar ve özel nitelikli veri

Seyir bir ibadet takip uygulaması değildir; ayet/hadis/dua veya vakit kartı bulunmasından belirli bir kişinin inanç kaydı tutulduğu sonucu çıkarılmasın. Bununla birlikte serbest metin/fotoğraf üzerinden çocuklara, sağlığa veya inanca ilişkin bilgi girilebilme riski vardır. Kurum için içerik kabul kuralı yazılsın; gerekli olmayan veri sisteme alınmasın.

### 6.3. Yurt dışına aktarım

Hosting, hava/vakit, video, uzak medya ve yardımcı DNS hizmetleri akış bazında incelensin. Alıcı, fiilî işleme konumu, roller, sözleşmeler ve uygulanabilir aktarım mekanizması güncel resmî kaynaklarla değerlendirilsin. Genel GDPR sözleşmesi veya isteğe bağlı özellik onayı Türkiye bakımından otomatik yeterli sayılmasın. Çözülemeyen isteğe bağlı akış için yerel pano çalışmasını koruyan kapalı seçenek tasarlansın.

### 6.4. Aydınlatma, tercihler ve başvurular

`KVKK-AYDINLATMA-SABLONU.md` okul için doldurulacak bir taslaktır. Hosting, dış medya ve destek süreçleri bakımından yeterliliği ayrıca incelensin. Gerçek sorumlu/iletişim, amaç, veri kategorileri, alıcılar, yöntem, hukuki sebep ve hak başvuru yolu tamamlanmadan bitmiş metin sayılmasın. Kuruma ait kişisel/iletişim bilgileri temiz başlangıç verisine yazılmasın.

Gerekli yerel kayıt ile isteğe bağlı dış servis tercihleri ayrı ele alınsın. Her yerel kayıt için otomatik rıza penceresi eklenmesin. İşletmecinin erişemediği yerel dosyayı kurtarabileceği veya sağlayıcının tüm kopyalarını anında silebileceği vaat edilmesin.

### 6.5. Yerel kilit ve şifreleme

PBKDF2 parola özeti, açık yerel içeriği şifrelemez. Cihaza veya aynı origin'de çalışan zararlı JavaScript'e erişim riski devam eder. Cihaz hesabı, tarayıcı profili, disk koruması, XSS önleme ve güvenli yayın birlikte değerlendirilmelidir. Gelecekte şifreleme eklenirse bunun kendiliğinden anonimleştirme olmadığı açıklansın.

## 7. Önceliklendirilmiş uygulama sırası

Durumlar: **Yerelde doğrulandı** önceki tarihli test kaydını, **Doğrulama bekliyor** tamamlanmamış kabulü, **Açık** uygulanacak işi belirtir. Aşağıdaki A/B/C kodları 14 Kasım teknik taramasındaki 18 işi gösterir. [11 Aralık proje analizi](ANALIZ-2026-12-11.md#4-önceki-raporların-yeniden-teyidi) bu işlerin güncel kaynak ve test karşılığını içerir.

| Aşama / iş | İşlem | Sorumlu | Kabul kanıtı | Bağımlılık / durum |
| --- | --- | --- | --- | --- |
| P0 / K1 | Yerel kayıt, dış istek, görünürlük ve alıcı envanterini tamamla | Geliştirici + kurum/işletmeci | Dosya/fonksiyon, veri alanı, amaç, alıcı, süre ve ağ kaydı | İlk iş; açık |
| P0 / A1 | Kısmi içe aktarmada veri kaybını önle | Geliştirici | Geçersiz dosya, iptal, seçili alan ve medya geri alma testleri | 15 Kasım: yerelde doğrulandı |
| P0 / A2 | Yazılmayan otomatik yedeği başarılı sayma | Geliştirici | İzin kaybı, yazma hatası, yeniden deneme, taslağı yayımlamama | 15 Kasım: yerelde doğrulandı |
| P0 / A3 | Öğretmen silme ve tüm atamaların temizlenmesi | Geliştirici | İptal/kota hatasında koruma; açık pano ve benzer isim regresyonları | Kod/test mevcut; doğrulama bekliyor |
| P0 / A4 | Tek MP4 ve medya geçişi | Geliştirici | Tek/çoklu video, ses izni, bozuk dosya, çevrimdışı kontrol | Açık |
| P0 / A5 | Ses seviyesi ve çoklu sekme zil çakışması | Geliştirici | %0 sessiz; UI/JSON aynı aralık; bir olay bir kez çalar | Açık |
| P0 / A6 | Tek doğrulama komutu ve CI | Geliştirici | Eksik önkoşul görünür; Node/PHP/Worker/tarayıcı/paket sonuçları | Açık; yayın için gerekli |
| P0 / A7 | PHP/Worker aracı doğrulamalarını hizala | Geliştirici | Origin, yöntem, boyut, içerik türü, kaynak ve yönlendirme matrisi | K1; açık |
| P0 / A8 | Metin/HTML güven sınırı | Geliştirici | Panel, şablon ve eski kayıt yollarında güvenilmeyen HTML çalışmaz | Açık |
| P0 / K2 | Dış servis tercihleri ve yerel çalışma seçeneği | Geliştirici + işletmeci | Kapalı özellik için başlangıç/zamanlayıcı/önizlemede istek yok | K1, bölüm 4–5; açık |
| P0 / K3 | Okul ve site işletmecisi rollerini, hukuki sebepleri ve aktarımı değerlendir | Kurum/işletmeci + hukuk incelemesi | Her akış için yazılı karar ve açık kalan konular | K1; açık |
| P0 / K4 | Hosting günlükleri, erişimler ve sözleşmeler | İşletmeci + hukuk incelemesi | Tarihli hesap ayarı, hizmet/alt sağlayıcı, gerçek saklama ve aktarım kaydı | K1; açık |
| P0 / K5 | Silme, yedek kapsamı ve eski sürümden geçiş | Geliştirici + kurum | Çoklu sekme, depo/cache/medya temizliği; dış dosya açıklaması | A3, C4; açık |
| P0 / K6 | Okul aydınlatması ve site/dış servis açıklamaları | Kurum/işletmeci + hukuk incelemesi | Gerçek akışlarla eşleşen metinler ve başvuru yolu | K2–K5; açık |
| P1 / B1 | GitHub → Cloudflare sürüm ve yayın hattı | Geliştirici + işletmeci | Test geçen commit → izinli paket → aktif sürüm; geri dönüş kanıtı | A6, yayın kapsamındaki açık P0 işleri; açık |
| P1 / B2 | Gerçek ETAP/TV cihaz kabulü | Kurum + geliştirici | Tam okul günü, ses, ağ kesintisi, gece yarısı, ölçek ve yedekten dönüş | Yayın adayı; açık |
| P1 / B3 | Kurulum ve belgeleri düzelt | Geliştirici | Güvenli önizleme; tarihsel/yerel/canlı sonuçlar ayrı | A6, K6; açık |
| P0 / B4 | UTF-8 kapsamı ve üçüncü taraf kaynak/lisans kayıtları | Geliştirici | Birinci taraf araçlar dahil kodlama taraması; varlık kayıtları | Bölüm 3; açık |
| P2 / C1 | Tarihli nöbet ve gün değişimi | Geliştirici | Boş gün, tatil, haftalık/tarihli öncelik ve gece yarısı testleri | A3; açık |
| P2 / C2 | Tarihli nöbet/kulüp/Excel ve duyuru görünürlüğü | Geliştirici | Sentetik içe/dışa dönüş; yanlış sütun/yinelenen satır; aktif/tarih kuralları | A1, A3; açık |
| P0 / C3 | Dış veri güncelliği ve zaman aşımı | Geliştirici | Konum/gün değişimi, kesinti, gövde zaman aşımı, doğrulanmış ertesi gün vakti | K1; açık |
| P0 / C4 | Çevrimdışı cache, kaynak sınırı ve kurtarma | Geliştirici | Bayt/yaş sınırı, medya devamlılığı, kota ve bozuk kayıt kurtarma | K5 ile birlikte; açık |
| P2 / C5 | Erişilebilirlik | Geliştirici | Klavye, odak, hareket azaltma, telefon/kiosk kontrolü | Açık |
| P2 / C6 | Yönetim kodunu Vanilla JS modüllerine ayır | Geliştirici | Mevcut testler korunur; olaylar sadeleşir; CSP adım adım sıkılaşır | A6, A8; açık |
| P1 / K7 | İhlal ve başvuru süreci | Kurum/işletmeci + hukuk incelemesi | Sorumlu, iletişim, kapsam analizi, güncel bildirim yükümlülüğü ve tatbikat | K3–K6; açık |

**Uygulama sırası:** K1 envanteri ve A3'ün kalan doğrulamasıyla devam et; A4–A8 ile veri/medya ve doğrulama temelini tamamla. K2–K6, B4, C3 ve C4 ilgili teknik işlerle birlikte yürüsün. B1/B2'de yayın kapsamındaki açık riskler karara bağlanıp doğrulansın. Bu yeniden önceliklendirme eski 18 işi silmez; yeni KVKK işleri K1–K7 kodlarıyla izlenir.

## 8. Saklama, silme ve eski sürüm geçişi

| Veri grubu | Mevcut sınır / hedef yaklaşım |
| --- | --- |
| Yapılandırılmış personel ve atamalar | Ayarlanabilir saklama politikası var; 365 günlük varsayılan hukuki uygunluk kararı değildir. A3 ve süre dolumu bütün ilgili alanlarda doğrulansın |
| Serbest metin, görseller ve haber içeriği | Personel alanlarını temizlemek bunları otomatik arındırmaz; ayrı süre ve gözden geçirme kuralı konulsun |
| Cihaz içi geçmiş | En fazla 5 yapılandırma görüntüsü; medya yok. Eski personeli geri getirme ve saklama süresi testleri yapılsın |
| Ses/video ve klasör tutamacı | `seyir_audio_db`, `seyir_settings_db` mevcut tarayıcı depoları; cihaz silme ve devir kontrolüne dahil edilsin |
| Hava/vakit kayıtları ve cache | Yerel anahtarlar, koordinat içeren istek adresleri ve Service Worker cache'leri birlikte envantere alınsın |
| İndirilen/klasöre yazılan özel yedekler | Cihaz temizliği bunları silmez; kurumun erişim/süre/imha işlemi ayrı tanımlansın |
| Parola ve oturum | `seyir_` kapsamındaki kimlik/oturum kayıtları, süre sonu ve cihaz devrinde doğrulansın |
| Hosting günlükleri ve destek | Gerçek hesap olanaklarına göre gerekçeli süre; gereksiz personel dosyası destek kanallarında istenmesin |

"Öğretmeni sil", "personel saklama süresi doldu", "tüm cihaz verilerini sil" ve "yedek dosyalarını imha et" ayrı işlemlerdir. A3'ün aktif atama temizliği bütün tarihsel yedeklerin silindiği anlamına gelmez. Yedekten geri dönüşte eski kişisel verinin yeniden etkinleşmesi ve süresi geçmiş kayıtların yüklenmesi ayrıca sınansın.

Silme yalnız Seyir'e ait kayıt/depo/cache kapsamıyla çalışmalı; aynı origin'deki başka uygulamalar korunmalıdır. Açık eski sekmeler, zamanlayıcılar ve Service Worker temizlenen veriyi yeniden yazmamalıdır. Geçişte kullanıcının tek sağlam kopyası habersiz silinmesin; önce dönüştürülen yedek okunarak doğrulansın.

## 9. Güvenlik ve barındırma kontrolleri

- [ ] Cloudflare Analytics, Zaraz, Workers Logs/Observability, Logpush, güvenlik olayları ve etkin diğer hizmetler hesap üzerinden tek tek incelensin. Yapılandırmadaki `observability.enabled=false` tüm altyapı işlemlerini durdurmuş kabul edilmesin.
- [ ] GitHub/Cloudflare erişimleri, yayın yetkileri ve gereksiz entegrasyonlar gözden geçirilsin; gizli anahtarlar kaynak, paket ve loglara girmesin.
- [ ] Yayın izin listesi ve gerçek HTTP erişim deneyi `.git`, belgeler, testler, araçlar, özel JSON/PDF/Excel ve eski okul görsellerini dışarıda tutsun. Git ignore tek başına web erişim engeli değildir.
- [ ] Kullanıcı metni `escapeHtml` veya güvenli metin API'siyle gösterilsin; JSON, Excel, medya URL'si ve dosya adı güvenilmeyen girdi sayılsın (A1, A8, C2).
- [ ] PHP ve Worker güvenlik davranışları aynı matrisle ölçülsün; CSP ve diğer başlıklar gerçek yanıt üzerinde kontrol edilsin (A7).
- [ ] Testlerde sentetik veri kullanılsın. Ağ kayıtları, ekran görüntüleri, hata raporları ve CI çıktıları paylaşılmadan önce hassas içerik ayıklansın.
- [ ] İhlal şüphesinde etkilenen yayını/erişimi sınırlandırma, delili koruma, kapsam değerlendirmesi ve sorumluya ulaşma adımları yazılsın. Bildirim koşulları ve süreleri güncel resmî kaynaklarla teyit edilsin (K7).

## 10. Doğrulama ve yayına kabul matrisi

Mikat'ın manuel test sorumluluğu Seyir'e kopyalanmamıştır. Seyir'de mevcut otomasyon sentetik verilerle çalıştırılacak; gerçek TV/ETAP kabulü ayrıca yapılacaktır. Bu tablo beklenen kanıttır, gerçekleşmiş test raporu değildir.

| Senaryo | Beklenen sonuç | Kanıt/yöntem |
| --- | --- | --- |
| Temiz başlangıç | Nötr veri, boş konum, gereksiz dış istek yok | Şablon eşitliği + temiz profil ağ kaydı |
| Personel/çizelge kaydı | İçerik sunucuya ve üçüncü taraflara gitmez | Sentetik benzersiz metinle URL/gövde ve diğer ağ kanallarını izle |
| Pano görünürlüğü | Görev/baş harf/gizli ayarları uygulanır; serbest içerik ayrıca kontrol edilir | Özel/açık kopya ve gerçek ekran karşılaştırması |
| Kısmi içe aktarma | Yanlış dosya/iptal/kota hatasında eski veri ve medya korunur | `tests/storage-backup-test.py` |
| Otomatik yedek | Yazılamayan dosya başarı sayılmaz; taslak kendiliğinden yayımlanmaz | `tests/auto-backup-test.py` |
| Öğretmen silme | İptal/hata geri alınır; tüm aktif atamalar temizlenir; benzer adlı kişi korunur | `tests/data-policy-test.js`, `tests/teacher-removal-test.py`; A3 henüz tamamlanmış sayılmaz |
| Tam yedek ve geri yükleme | Medya dahil dönüş; bozuk/eksik dosyada veri korunur | Sentetik tam yedek, farklı profil ve hata senaryoları |
| Dış servis kapalı | İlk açılış, önizleme, zamanlayıcı ve hata dönüşünde ilgili sağlayıcıya istek yok | Beklenen origin listesi + ağ kaydı; hedef davranış |
| Güncellik ve kesinti | Eski kayıt açıkça belirtilir; yanlış gün/konum verisi kullanılmaz | C3 tarih/konum/ağ kesintisi testleri |
| Cihaz silme ve devir | Seyir kayıt/depo/cache temizlenir; diğer uygulamalar korunur; eski sekme geri yazmaz | İki sekme + depolama envanteri; dış dosyalar ayrıca kontrol |
| Eski PWA'dan güncelleme | Açık taslak/yedek korunur; tüm sekmeler kapanınca yeni sürüm açılır | `tests/service-worker-update-test.py` + geçiş testi |
| Yayın sınırı | Yalnız izinli dosyalar erişilebilir; özel belgeler ve bu plan pakete girmez | `tests/publication-boundary-test.py`, paket/HTTP kontrolü |
| Canlı sürüm ve cihaz | Doğrulanan commit canlı sürümle eşleşir; tam okul günü davranışı kabul edilir | B1 sürüm kaydı + B2 ETAP/TV raporu |

Belge değişikliklerinde UTF-8/BOM, bağlantı ve iş kapsamı kontrol edilir. Kod değişikliğinde ilgili testler, `node tools/guvenlik-kontrol.js`, `node tools/encoding-kontrol.js`, `node tools/surum-guncelle.js --kontrol` ve değişikliğe uygun toplu doğrulama (`python3 tools/test-runner.py`) kullanılır. Eksik PHP/tarayıcı/diğer araç nedeniyle atlanan kontrol başarılı sayılmaz. Çalışma zamanı varlığı değişirse sürüm etiketleri ayrıca güncellenir; yalnız bu Markdown belgesi için uygulama sürümü değiştirilmez.

## 11. Yayına çıkış için sonuç belgeleri

- [ ] Akış bazlı veri/yerel kayıt/dış servis envanteri ve karar sahipleri.
- [ ] Okulun personel görünürlüğü, saklama, yetki ve yedek dosyası politikası.
- [ ] Gerçek hosting ayarlarına, sürelere ve sözleşmelere dayanan değerlendirme.
- [ ] Roller, hukuki sebepler ve aktif dış akışlar için aktarım değerlendirmesi.
- [ ] Okul için tamamlanmış aydınlatma; site işletmecisi ve dış servisler için gerekli açıklamalar.
- [ ] Dosya yedeği, yerel parola, cihaz kaybı, silme ve destek sınırlarının açıklaması.
- [ ] Font/ikon/kütüphane ve varsa yerel takvim/hesaplama verisinin kaynak-lisans kayıtları.
- [ ] Tarihli test/kabul raporu, açık bulgular, yayın commit'i ve geri dönüş kaydı.
- [ ] Başvuru ve ihlal durumunda görev/iletişim akışı.

Hedefler doğrulandıktan sonra, gerçek akışlarla karşılaştırılarak kullanılabilecek açıklama:

> Okul yapılandırması ve yönetim kayıtları kullandığınız cihazın tarayıcı profilinde tutulur. Panoya yansıyan bilgiler kurumun görünürlük tercihlerine bağlıdır. Özel dosya yedekleri kişisel veri içerebilir ve korunmalıdır. Siteye erişimdeki teknik bilgiler ile etkinleştirilen dış servislerin veri akışları ilgili açıklamalarda belirtilir.

Bu örnek tamamlanmış aydınlatma metni değildir. "Hiçbir kişisel veri işlenmez", "KVKK'dan tamamen muafız", "yerel parola tüm veriyi şifreler" veya "cihaz temizliği bütün yedekleri siler" ifadeleri kullanılmamalıdır.

## 12. Kaynaklar ve çalışmanın sınırı

**Yapı referansı:** Mikat projesindeki `KVKK_UYUM_YOL_HARITASI.md` (19 Kasım 2026). Bölüm düzeni uyarlanmıştır; Mikat'a ait Google Drive akışları, test sorumlulukları ve uygulama varsayımları Seyir'e taşınmamıştır. Mikat dosyası değiştirilmemiştir.

**Bu çalışmada okunan yerel kaynaklar:** 14 Kasım teknik iş taraması ([11 Aralık güncellemesi](ANALIZ-2026-12-11.md)), [README](README.md), [veri şeması](data/VERI-SEMASI.md), [aydınlatma taslağı](KVKK-AYDINLATMA-SABLONU.md), [kurulum kontrol listesi](KURULUM-GUVENLIK-KONTROL-LISTESI.md); bölüm 2'de belirtilen kaynak kod ve paketleme dosyaları.

Aşağıdaki bağlantılar Mikat belgesindeki birincil kaynaklardan ve Seyir'in API belgelerinden seçilmiş **yeniden inceleme listesidir**. Bu uyarlamada web sayfaları ve güncel sağlayıcı şartları yeniden okunmamış; hesap sözleşmesi, güncel saklama süresi, ülke veya hukuki uygunluk teyidi verilmemiştir.

| Kaynak | Seyir için incelenecek başlık |
| --- | --- |
| [KVKK — Kişisel verilerin işlenmesi](https://www.kvkk.gov.tr/Icerik/2048/Kisisel-Verilerin-Islenmesi) | İşleme kapsamı ve temel ilkeler |
| [KVKK — Veri sorumlusu/işleyen, 2020/71](https://www.kvkk.gov.tr/Icerik/6874/2020-71) | Okul, site işletmecisi ve sağlayıcı rolleri |
| [KVKK — Özel nitelikli veriler](https://www.kvkk.gov.tr/Icerik/2051/Ozel-Nitelikli-Kisisel-Veriler) | Gereksiz hassas içerikten kaçınma |
| [KVKK — Yurt dışına aktarım](https://www.kvkk.gov.tr/Icerik/2053/Yurtdisina-Aktarim) | Aktif dış akışların güncel şartları |
| [KVKK — Aydınlatma](https://www.kvkk.gov.tr/Icerik/2033/Aydinlatma-Yukumlulugu-) | Kurum ve site süreçlerine uygun metinler |
| [KVKK — Silme/yok etme/anonimleştirme](https://www.kvkk.gov.tr/Icerik/2038/kisisel-verilerin-silinmesi-yok-edilmesi-veya-anonim-hale-getirilmesi) | Yerel kayıt ve dosya imhası |
| [KVKK — İhlal bildirimi](https://www.kvkk.gov.tr/Icerik/8595/kamuoyu-duyurusu) | Bildirim koşulları ve süreleri |
| [Cloudflare — Privacy Policy](https://www.cloudflare.com/privacypolicy/) | Hosting trafik bilgileri; hesap ayarları ayrıca kanıtlanmalı |
| [Aladhan — API](https://aladhan.com/prayer-times-api) ve [şartlar](https://aladhan.com/credits-and-terms) | Koordinat, yöntem, günlükler ve doğruluk |
| [Open-Meteo — Belgeler](https://open-meteo.com/en/docs) ve [şartlar](https://open-meteo.com/en/terms) | Koordinatlı istekler, kullanım ve sağlayıcı koşulları |
| [YouTube — Geliştirici politikaları](https://developers.google.com/youtube/terms/developer-policies) | Yerleştirme, önizleme ve veri akışları |

**Açık kalanlar:** Gerçek sorumlu/işletmeci rolleri, kurum kararları, sağlayıcı sözleşmeleri, hesap/günlük ayarları, güncel ağ kanıtı, A3 son doğrulaması ve diğer açık işlerin uygulanması. Bu konular sonuçlanmadan tam hukuki uyum veya kesin muafiyet beyan edilmemelidir.
