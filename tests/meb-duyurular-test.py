"""MEB duyuruları pano açıkken yenilenir ve manuel kayıtlar korunur."""
from datetime import datetime, timedelta, timezone
import os
import shutil
from urllib.parse import parse_qs

from playwright.sync_api import expect, sync_playwright

BASE = os.environ.get('SEYIR_TEST_URL', 'http://127.0.0.1:18765')
OKUL = 'https://ornek.meb.k12.tr/'
BASKA_OKUL = 'https://baska.meb.k12.tr/'
BASLIK = 'Okul sitesinden duyuru'
MANUEL = 'Pano için manuel duyuru'

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('google-chrome') or shutil.which('chromium'),
                                args=['--no-sandbox'])
    context = browser.new_context(service_workers='block', viewport={'width': 1920, 'height': 1080})
    context.route('https://**/*', lambda route: route.abort())
    istekler = []
    yanit_turu = 'liste'

    def meb_yaniti(route):
        okul = parse_qs(route.request.post_data)['url'][0]
        istekler.append(okul)
        if yanit_turu == 'hata':
            route.fulfill(status=503, json={'durum': 'hata'})
            return
        liste = [{'baslik': BASLIK, 'tarih': '10.12.2026', 'icerik': 'Sentetik <ornek> özeti.',
                  'link': okul + 'icerikler/duyuru_501.html'}]
        route.fulfill(json={'durum': 'basarili', 'haberler': [],
                            'duyurular': liste if yanit_turu == 'liste' else None if yanit_turu == 'belirsiz' else []})

    context.route('**/fetch-haberler.php', meb_yaniti)
    admin = context.new_page()
    admin.goto(BASE + '/admin.html')
    admin.locator('#local-auth-password').fill('Sentetik-Duyuru-123!')
    admin.locator('#local-auth-password-repeat').fill('Sentetik-Duyuru-123!')
    admin.locator('#local-auth-submit').click()
    admin.wait_for_function('() => window.dataReady && !!window.editorRelease')
    expect(admin.locator('#inp-meb-duyurular-aktif')).not_to_be_checked()
    admin.evaluate("""baslik => {
        appData.duyurular = [{baslik, icerik:'Yönetim kaydı', aktif:true},
            {baslik:'Gizli duyuru', icerik:'Ekrana çıkmamalı', aktif:false}];
        appData.ayarlar.screensaver.aktif = false;
        saveData();
    }""", MANUEL)
    admin.locator('#inp-screensaver-aktif').evaluate("(input) => input.value = 'false'")
    admin.locator('#inp-meb-duyurular-aktif').check()
    admin.locator('#inp-webUrl').fill(OKUL)
    with admin.expect_response(lambda response: response.url.endswith('/fetch-haberler.php')):
        admin.locator('#btn-save-json').click()
    assert admin.evaluate("JSON.parse(localStorage.getItem('seyir_public_data')).ayarlar.mebDuyurularAktif")
    expect(admin.locator('#btn-fetch-meb-news')).to_be_enabled()
    with admin.expect_response(lambda response: response.url.endswith('/fetch-haberler.php')):
        admin.locator('#btn-fetch-meb-news').click()
    expect(admin.locator('#meb-fetch-status')).to_contain_text('1 MEB duyurusu güncellendi.')
    admin.evaluate('localStorage.removeItem(SeyirMebDuyurular.STORAGE_KEY)')
    admin.close()
    istekler.clear()

    pano = context.new_page()
    hatalar = []
    pano.on('pageerror', lambda error: hatalar.append(str(error)))
    pano_saati = datetime(2026, 12, 10, 9, tzinfo=timezone.utc)
    pano.clock.set_fixed_time(pano_saati)
    pano.add_init_script("""(() => {
        const interval = window.setInterval.bind(window);
        window.setInterval = (callback, gecikme, ...args) => {
            if (gecikme === 600000) window.panoVerisiniYenile = () => callback(...args);
            return interval(callback, gecikme, ...args);
        };
    })();""")
    pano.goto(BASE + '/index.html')
    duyurular = pano.locator('#pano-duyuru-grid')
    expect(duyurular.get_by_text(BASLIK, exact=True)).to_be_visible()
    expect(duyurular.get_by_text(MANUEL, exact=True)).to_be_visible()
    expect(duyurular.get_by_text('Gizli duyuru', exact=True)).to_have_count(0)
    expect(duyurular.get_by_text('Sentetik <ornek> özeti.', exact=True)).to_be_visible()
    expect(duyurular.locator('ornek')).to_have_count(0)
    expect(duyurular.get_by_role('link', name='MEB sitesinde aç')).to_have_attribute('href', OKUL + 'icerikler/duyuru_501.html')
    assert istekler == [OKUL], istekler

    pano.reload()
    expect(duyurular.get_by_text(BASLIK, exact=True)).to_be_visible()
    assert istekler == [OKUL], istekler
    for sonraki_yanit, ilerleme in [('hata', 4200000), ('belirsiz', 660000)]:
        yanit_turu = sonraki_yanit
        pano_saati += timedelta(milliseconds=ilerleme)
        pano.clock.set_fixed_time(pano_saati)
        with pano.expect_request_finished(lambda istek: istek.url.endswith('/fetch-haberler.php')) as yenileme:
            pano.evaluate("() => { window.panoVerisiniYenile(); }")
        assert yenileme.value.response().status == (503 if sonraki_yanit == 'hata' else 200)
        expect(duyurular.get_by_text(BASLIK, exact=True)).to_be_visible()

    def pano_okulunu_degistir(adres):
        pano.evaluate("""adres => {
            const key = 'seyir_public_data';
            const data = JSON.parse(localStorage.getItem(key));
            data.okulWebSiteUrl = adres;
            localStorage.setItem(key, JSON.stringify(data));
            dispatchEvent(new StorageEvent('storage', {key}));
        }""", adres)

    with pano.expect_response(lambda response: response.url.endswith('/fetch-haberler.php')):
        pano_okulunu_degistir(BASKA_OKUL)
    expect(duyurular.get_by_text(BASLIK, exact=True)).to_have_count(0)
    expect(duyurular.get_by_text(MANUEL, exact=True)).to_be_visible()
    assert istekler[-1] == BASKA_OKUL

    yanit_turu = 'bos'
    with pano.expect_response(lambda response: response.url.endswith('/fetch-haberler.php')):
        pano_okulunu_degistir(OKUL)
    expect(duyurular.get_by_text(BASLIK, exact=True)).to_have_count(0)
    expect(duyurular.get_by_text(MANUEL, exact=True)).to_be_visible()
    pano.wait_for_function("""() => {
        const kayit = JSON.parse(localStorage.getItem(SeyirMebDuyurular.STORAGE_KEY));
        return kayit?.liste.length === 0;
    }""")
    assert istekler == [OKUL, OKUL, OKUL, BASKA_OKUL, OKUL], istekler
    assert hatalar == [], hatalar
    browser.close()

print('Otomatik duyuru, manuel pano kaydı, saatlik yenileme, hata, okul değişimi ve boş liste doğrulandı.')
