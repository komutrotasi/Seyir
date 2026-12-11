"""Seyir'deki yakın tarihli pano ve yönetim düzeltmelerinin tarayıcı sınaması."""
import base64
import datetime
import os
from pathlib import Path
import shutil
import sys

from playwright.sync_api import expect, sync_playwright

BASE = os.environ.get('SEYIR_TEST_URL', 'http://127.0.0.1:18765')
ZAMAN = datetime.datetime(2026, 10, 5, 7, tzinfo=datetime.timezone.utc)


def zil_senaryosu(browser):
    with browser.new_context(timezone_id='Europe/Istanbul', service_workers='block') as context:
        context.route('https://**/*', lambda route: route.abort())
        admin = context.new_page()
        admin.clock.set_fixed_time(ZAMAN)
        admin.goto(BASE + '/admin.html')
        admin.locator('#local-auth-password').fill('Zil-test-parolasi-123!')
        admin.locator('#local-auth-password-repeat').fill('Zil-test-parolasi-123!')
        admin.locator('#local-auth-submit').click()
        admin.wait_for_function('() => window.dataReady && !!window.editorRelease')
        assert admin.evaluate("""async () => {
            const GercekSes = window.Audio;
            window.Audio = class extends EventTarget {async play() {} pause() {}};
            await SeyirAudioStore.saveAudio('zil-testi', new Blob(['örnek'], {type:'audio/wav'}));
            const audio = await SeyirAudioStore.playAudio('zil-testi', 0);
            SeyirAudioStore.stopAll();
            window.Audio = GercekSes;
            return audio.volume;
        }""") == 0
        admin.evaluate("""() => {
            const zil = getZilVerisi();
            zil.aktif = true;
            zil.sesliAnons = true;
            zil.cizelge = [{saat:'10:01', tur:'ogrenci', anons:'Sentetik anons', sure:1}];
            zil.torenMuzikleri = [{id:'test', saat:'10:01', baslik:'Sentetik Tören', audioId:'test', sesSeviyesi:0}];
            syncZilFormUI();
            const input = document.getElementById('inp-zil-ses');
            input.value = '0';
            readZilFormUI();
            saveData();
            syncZilFormUI();
            window.zilCagri = [];
            window.torenCagri = [];
            window.anonsCagri = 0;
            speechSynthesis.speak = () => window.anonsCagri++;
            seyirZilEngine.playMelody = (...args) => window.zilCagri.push(args[2]);
            SeyirAudioStore.playAudio = async (_id, volume, bitir) => {
                window.torenCagri.push(volume);
                window.torenBitir = bitir;
                return {pause() {}};
            };
        }""")
        assert admin.locator('#inp-zil-ses').input_value() == '0'
        assert admin.evaluate("getZilVerisi().sesSeviyesi") == 0
        admin.evaluate("testSeciliMelodi('ogrenci')")
        assert admin.evaluate("window.zilCagri.splice(0)") == [0]
        admin.evaluate("duzenleTorenModal(0)")
        assert admin.locator('#inp-modal-toren-ses').input_value() == '0'
        assert admin.locator('#lbl-modal-toren-ses').text_content() == '%0'
        pano = context.new_page()
        pano.clock.set_fixed_time(ZAMAN)
        pano.goto(BASE + '/index.html')
        pano.wait_for_function('() => !!PanoTV.getData() && !!seyirPanoZilEngine')
        pano.evaluate("""() => {
            window.zilCagri = [];
            window.torenCagri = [];
            window.anonsCagri = 0;
            speechSynthesis.speak = () => window.anonsCagri++;
            seyirPanoZilEngine.playMelody = (...args) => window.zilCagri.push(args[2]);
            SeyirAudioStore.playAudio = async (_id, volume) => {
                window.torenCagri.push(volume);
                return {pause() {}};
            };
        }""")
        for page in (admin, pano):
            page.clock.set_fixed_time(ZAMAN + datetime.timedelta(minutes=1))
        pano.wait_for_function("() => ['zil', 'toren'].every(tur => localStorage.getItem('seyir_zamanli_ses_' + tur)?.endsWith('10:01'))")
        expect(pano.locator('#seyir-live-bell-banner')).to_be_visible()
        pano.wait_for_timeout(1250)
        for event in ('zilCagri', 'torenCagri'):
            assert admin.evaluate(event) + pano.evaluate(event) == [0], event
        assert admin.evaluate('anonsCagri') + pano.evaluate('anonsCagri') == 0

        admin.evaluate('window.onCalToren(0)')
        expect(pano.locator('#pano-ceremony-overlay.active')).to_be_visible()
        pano.wait_for_timeout(100)
        assert len(admin.evaluate('torenCagri') + pano.evaluate('torenCagri')) == 2
        admin.evaluate('window.torenBitir()')
        expect(pano.locator('#pano-ceremony-overlay.active')).to_have_count(0)
        assert admin.evaluate('SeyirAudioStore.sesSeviyesi(0)') == 0
        assert admin.evaluate('SeyirAudioStore.sesSeviyesi(125)') == 100


def video_senaryosu(browser):
    with browser.new_context(service_workers='block') as context:
        context.route('https://**/*', lambda route: route.abort())
        pano = context.new_page()
        pano.goto(BASE + '/index.html')
        pano.wait_for_function('() => !!PanoTV.getData()')
        fixture = Path(__file__).with_name('fixtures') / 'pano-ornek-video.mp4'
        pano.evaluate("""async encoded => {
            const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
            await SeyirAudioStore.saveAudio('gercek-video', new Blob([bytes], {type: 'video/mp4'}));
            await SeyirAudioStore.saveAudio('bozuk-video', new Blob(['örnek'], {type: 'video/mp4'}));
        }""", base64.b64encode(fixture.read_bytes()).decode())

        def videolari_ayarla(*media_ids, sesli=False):
            pano.evaluate("""([ids, sesli]) => {
                const veri = SeyirDataPolicy.emptyTemplate();
                veri.ayarlar.screensaver.aktif = false;
                veri.karuselVideolar = ids.map((mediaId, index) => ({
                    id: 'video-' + index, tur:'mp4-file', mediaId, sure:10, otomatikGec:true, sesli
                }));
                localStorage.setItem('seyir_public_data', JSON.stringify(veri));
                dispatchEvent(new StorageEvent('storage', {key:'seyir_public_data'}));
            }""", [media_ids, sesli])

        videolari_ayarla('gercek-video')
        pano.wait_for_function("""() => {
            const video = document.querySelector('.carousel-slide.active video');
            return video && video.videoWidth > 0 && video.currentTime > 0.05;
        }""")
        expect(pano.locator('#pano-carousel .carousel-slide')).to_have_count(1)
        pano.evaluate("window.ilkVideo = document.querySelector('#pano-carousel video')")
        with pano.expect_response(lambda response: response.url.endswith('/data/data.json')):
            videolari_ayarla('gercek-video')
        pano.wait_for_timeout(200)
        assert pano.evaluate("ilkVideo === document.querySelector('#pano-carousel video')")
        pano.evaluate("""() => dispatchEvent(new StorageEvent('storage', {key:'seyir_medya_degisti'}))""")
        pano.wait_for_function("() => ilkVideo !== document.querySelector('#pano-carousel video') && !!document.querySelector('#pano-carousel video')")

        videolari_ayarla('gercek-video', 'gercek-video')
        pano.wait_for_function("""() => {
            const slides = document.querySelectorAll('#pano-carousel .carousel-slide');
            return slides.length === 2 && slides[1].classList.contains('active') &&
                slides[1].querySelector('video').currentTime > 0.05;
        }""")
        pano.evaluate("""() => {
            const oyna = HTMLMediaElement.prototype.play;
            HTMLMediaElement.prototype.play = function () {
                return this.muted ? oyna.call(this) : Promise.reject(new DOMException('Ses izni', 'NotAllowedError'));
            };
        }""")
        videolari_ayarla('gercek-video', sesli=True)
        expect(pano.locator('#pano-carousel .carousel-slide.active video[controls]')).to_be_visible()

        videolari_ayarla('bozuk-video')
        expect(pano.locator('.video-playback-status')).to_have_text('Video oynatılamadı.')
        expect(pano.locator('.video-playback-status')).to_be_visible()

        videolari_ayarla('bozuk-video', 'gercek-video')
        pano.wait_for_function("""() => {
            const slides = document.querySelectorAll('#pano-carousel .carousel-slide');
            return slides.length === 2 && slides[1].classList.contains('active') &&
                slides[1].querySelector('video').currentTime > 0.05;
        }""")


def tarih_senaryosu(browser):
    gece = datetime.datetime(2026, 10, 5, 20, 50, tzinfo=datetime.timezone.utc)
    with browser.new_context(timezone_id='Europe/Istanbul', service_workers='block') as context:
        context.route('https://**/*', lambda route: route.abort())
        context.route('https://api.open-meteo.com/**', lambda route: route.fulfill(json={
            'current_weather': {'temperature': 21, 'weathercode': 0}
        }))

        def vakit_yaniti(route):
            gun = route.request.url.split('/timings/')[1].split('?')[0]
            imsak = '05:41' if gun == '06-10-2026' else '05:15'
            route.fulfill(json={'data': {'date': {'gregorian': {'date': gun}}, 'timings': {
                'Imsak': imsak, 'Sunrise': '06:55', 'Dhuhr': '12:44',
                'Asr': '15:10', 'Maghrib': '18:15', 'Isha': '19:44'
            }}})

        context.route('https://api.aladhan.com/**', vakit_yaniti)
        pano = context.new_page()
        pano.clock.set_fixed_time(gece)
        pano.goto(BASE + '/index.html')
        pano.wait_for_function('() => !!PanoTV.getData()')
        pano.evaluate("""() => {
            const veri = SeyirDataPolicy.emptyTemplate();
            veri.konum = {sehir:'Test', ilce:'Test', enlem:40, boylam:30};
            veri.ayarlar.screensaver.aktif = false;
            veri._meta = {personelSonKullanim:Date.now() + 7 * 86400000};
            veri.nobetciTarihli = {'2026-10-05':['Sentetik (Bahçe)'], '2026-10-06':[]};
            veri.nobetciGunluk = {Salı:['Sentetik (Haftalık)'], Cumartesi:['Sentetik (Hafta Sonu)']};
            localStorage.setItem('seyir_public_data', JSON.stringify(veri));
            dispatchEvent(new StorageEvent('storage', {key:'seyir_public_data'}));
        }""")
        nobet = pano.locator('#pano-nobetciler-back')
        sayac = pano.locator('#namaz-kalan-sure')
        expect(nobet).to_contain_text('Bahçe')
        expect(sayac).to_have_text('05:51:00')
        expect(pano.locator('#header-weather-temp')).to_contain_text('21°C')
        context.unroute('https://api.aladhan.com/**')
        context.unroute('https://api.open-meteo.com/**')

        pano.evaluate("""() => {
            const getir = window.fetch;
            window.gövdeIptalleri = 0;
            window.fetch = (yol, ayarlar) => {
                if (!String(yol).startsWith('https://api.')) return getir(yol, ayarlar);
                return Promise.resolve({ok:true, json:() => new Promise((_, reject) => {
                    ayarlar.signal.addEventListener('abort', () => {
                        window.gövdeIptalleri++;
                        reject(ayarlar.signal.reason);
                    }, {once:true});
                })});
            };
            dispatchEvent(new StorageEvent('storage', {key:'seyir_public_data'}));
        }""")
        expect(sayac).to_have_text('05:51:00')
        expect(pano.locator('#header-weather-temp')).to_contain_text('21°C')
        pano.wait_for_function('() => window.gövdeIptalleri >= 3', timeout=12000)
        expect(sayac).to_have_text('05:51:00')

        # Açık panoda gecenin ve takip eden hafta sonunun değişimini bekletmeden çiz.
        pano.clock.set_fixed_time(gece + datetime.timedelta(minutes=10))
        expect(nobet).to_contain_text('Bugün Nöbetçi Bulunmuyor')
        expect(nobet).not_to_contain_text('Haftalık')
        expect(sayac).to_have_text('05:41:00')
        pano.clock.set_fixed_time(gece + datetime.timedelta(days=4, minutes=10))
        expect(nobet).to_contain_text('Hafta Sonu')
        expect(pano.locator('#namaz-vakit-adi')).to_have_text('Güncel vakit yok')


def okul_gunu_senaryosu(browser):
    baslangic = datetime.datetime(2026, 10, 5, 4, 29, tzinfo=datetime.timezone.utc)
    with browser.new_context(timezone_id='Europe/Istanbul', service_workers='block',
                             viewport={'width': 1920, 'height': 1080}) as context:
        context.route('https://**/*', lambda route: route.abort())
        pano = context.new_page()
        pano.clock.set_fixed_time(baslangic)
        pano.goto(BASE + '/index.html')
        pano.wait_for_function('() => !!PanoTV.getData() && !!seyirPanoZilEngine')
        pano.evaluate("""() => {
            const veri = SeyirDataPolicy.emptyTemplate();
            veri.zilYonetimi.aktif = true;
            veri.zilYonetimi.cizelge = [{saat:'07:30', baslik:'Sentetik açılış zili', sure:1}];
            veri.ayarlar.screensaver = {aktif:true, mesaiBaslangic:'07:30', mesaiBitis:'16:30', boslukDakika:5, haftasonuUyku:true};
            veri.duyurular = [{baslik:'Okul günü kontrolü', icerik:'Sentetik duyuru'}];
            seyirPanoZilEngine.playMelody = () => {};
            localStorage.setItem('seyir_public_data', JSON.stringify(veri));
            dispatchEvent(new StorageEvent('storage', {key:'seyir_public_data'}));
        }""")
        ekran = pano.locator('#screensaver-overlay')
        expect(ekran).to_have_attribute('aria-hidden', 'false')
        pano.clock.set_fixed_time(baslangic + datetime.timedelta(minutes=1))
        expect(ekran).to_have_attribute('aria-hidden', 'true')
        expect(pano.locator('#seyir-live-bell-banner')).to_contain_text('Sentetik açılış zili')

        pano.clock.set_fixed_time(baslangic + datetime.timedelta(minutes=7))
        expect(ekran).to_have_attribute('aria-hidden', 'false')
        pano.keyboard.press('Enter')
        expect(ekran).to_have_attribute('aria-hidden', 'true')
        context.set_offline(True)
        expect(pano.locator('#header-offline-pill')).to_contain_text('Çevrimdışı')
        expect(pano.locator('#pano-duyuru-grid')).to_contain_text('Okul günü kontrolü')
        context.set_offline(False)
        expect(pano.locator('#header-offline-pill')).to_contain_text('Bağlantı Sağlandı')

        mesai_bitis = baslangic + datetime.timedelta(hours=9, minutes=1)
        pano.clock.set_fixed_time(mesai_bitis)
        expect(ekran).to_have_attribute('aria-hidden', 'false')
        pano.keyboard.press('Enter')
        expect(ekran).to_have_attribute('aria-hidden', 'true')
        pano.clock.set_fixed_time(mesai_bitis + datetime.timedelta(minutes=4))
        expect(ekran).to_have_attribute('aria-hidden', 'false')
        pano.clock.set_fixed_time(baslangic + datetime.timedelta(days=1, minutes=1))
        expect(ekran).to_have_attribute('aria-hidden', 'true')


def bakim_senaryosu(browser):
    with browser.new_context(service_workers='block', reduced_motion='reduce') as context:
        context.route('https://**/*', lambda route: route.abort())
        admin = context.new_page()
        admin.goto(BASE + '/admin.html')
        admin.locator('#local-auth-password').fill('Bakim-test-12345!')
        admin.locator('#local-auth-password-repeat').fill('Bakim-test-12345!')
        admin.locator('#local-auth-submit').click()
        admin.wait_for_function('() => window.dataReady && !!window.editorRelease')
        admin.evaluate("""() => {
            appData.tumOgretmenler = ['Sentetik Öğretmen'];
            appData.duyurular = [{baslik:'Klavye duyurusu', icerik:'Sentetik içerik'}];
            appData.ayarlar.screensaver.aktif = false;
            saveData();
        }""")
        admin.get_by_role('link', name='Nöbetçi Öğretmenler').click()
        ata = admin.get_by_role('button', name='Sentetik Öğretmen için nöbet yeri ata')
        ata.focus()
        admin.keyboard.press('Enter')
        dialog = admin.locator('#modal-quick-assign')
        expect(dialog).to_be_visible()
        assert admin.evaluate("document.activeElement.closest('[role=dialog]').id") == 'modal-quick-assign'
        admin.keyboard.press('Shift+Tab')
        assert admin.evaluate("document.activeElement.closest('[role=dialog]').id") == 'modal-quick-assign'
        admin.keyboard.press('Escape')
        expect(dialog).to_be_hidden()
        expect(ata).to_be_focused()
        ata.press('Space')
        dialog.get_by_role('button', name='Bahçe').press('Enter')
        tasi = admin.get_by_role('button', name='Sentetik Öğretmen için nöbet yerini değiştir')
        expect(tasi).to_be_focused()

        pano = context.new_page()
        pano.goto(BASE + '/index.html')
        duyuru = pano.get_by_role('button', name='Klavye duyurusu', exact=False)
        expect(duyuru).to_be_visible()
        assert pano.locator('.acc-arrow').evaluate("el => getComputedStyle(el).transitionDuration") == '0s'
        icerik_id = duyuru.get_attribute('aria-controls')
        duyuru.press('Enter')
        expect(duyuru).to_have_attribute('aria-expanded', 'false')
        expect(pano.locator('#' + icerik_id)).to_be_hidden()
        duyuru.press('Space')
        expect(duyuru).to_have_attribute('aria-expanded', 'true')
        expect(pano.locator('#' + icerik_id)).to_be_visible()

        assert admin.evaluate("""async () => {
            const veri = SeyirDataPolicy.emptyTemplate();
            veri.karuselVideolar = [{tur:'mp4-file', mediaId:'bakim-test'}];
            const kaynak = new Uint8Array(12 * 1024 * 1024 + 1).fill(37);
            await SeyirAudioStore.saveAudio('bakim-test', new Blob([kaynak], {type:'video/mp4'}));
            const yedek = await SeyirBackup.create(veri);
            const dosya = SeyirBackup.toBlob(yedek);
            const geri = await SeyirBackup.prepare(JSON.parse(await dosya.text()));
            const parca = new Uint8Array(await geri.records[0].blob.slice(-2).arrayBuffer());
            return geri.records[0].size === kaynak.length && parca.every(byte => byte === 37);
        }""")


if __name__ == '__main__':
    with sync_playwright() as playwright:
        chrome = shutil.which('google-chrome') or shutil.which('chromium')
        browser = playwright.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
        if not sys.argv[1:] or 'zil' in sys.argv[1:]:
            zil_senaryosu(browser)
            print('Zil ve tören: sessiz ayar, panel ön dinleme, tek ses ve pano görünümü doğrulandı.')
        if not sys.argv[1:] or 'video' in sys.argv[1:]:
            video_senaryosu(browser)
            print('MP4: tek dosyada otomatik oynatma, videolar arası geçiş ve bozuk medya doğrulandı.')
        if not sys.argv[1:] or 'tarih' in sys.argv[1:]:
            tarih_senaryosu(browser)
            print('Tarih ve dış veri: gece yarısı, tatil, hafta sonu, doğrulanmış imsak ve gövde zaman aşımı geçti.')
        if not sys.argv[1:] or 'okul-gunu' in sys.argv[1:]:
            okul_gunu_senaryosu(browser)
            print('Hızlandırılmış okul günü: açılış zili, mesai, boşta kalma, uyanma ve bağlantı dönüşü geçti.')
        if not sys.argv[1:] or 'bakim' in sys.argv[1:]:
            bakim_senaryosu(browser)
            print('Bakım: klavyeyle nöbet atama, pencere odağı, duyuru erişimi ve 12 MB medyalı yedek geçti.')
        browser.close()
