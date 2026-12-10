"""Kadrodan silme onayını, geri almayı ve açık panonun güncellenmesini sınar."""
from datetime import datetime, timezone
import os
import shutil

from playwright.sync_api import sync_playwright

BASE = os.environ.get('SEYIR_TEST_URL', 'http://127.0.0.1:18765')
REMOVED = 'Sentetik A'
REMAINING = 'Sentetik A Ek'
MONDAY = '2026-11-16'
now = datetime(2026, 11, 16, 9, 30, tzinfo=timezone.utc)

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path=shutil.which('google-chrome') or shutil.which('chromium'),
        args=['--no-sandbox'])
    context = browser.new_context(timezone_id='Europe/Istanbul')
    context.route('https://**/*', lambda route: route.abort())
    admin = context.new_page()
    admin.clock.set_fixed_time(now)
    errors = []
    admin.on('pageerror', lambda error: errors.append(str(error)))
    admin.goto(BASE + '/admin.html')
    admin.locator('#local-auth-password').fill('Sentetik-Kadro-123!')
    admin.locator('#local-auth-password-repeat').fill('Sentetik-Kadro-123!')
    admin.locator('#local-auth-submit').click()
    admin.wait_for_function("() => window.dataReady && !!window.editorRelease && localStorage.getItem('seyir_admin_data')")
    admin.evaluate("""([removed, remaining, monday]) => {
        Object.assign(appData, {
            tumOgretmenler: [removed, remaining],
            sinifListesi: ['9/A', '9/B'],
            sinifRehberlik: { '9/A': removed, '9/B': remaining },
            sinifDersOgretmen: { '9/A': { Matematik: removed } },
            nobetciGunluk: { Pazartesi: [removed + ' (Bahçe)', remaining + ' (Kapı)'] },
            nobetciTarihli: { [monday]: [removed + ' (Bahçe)'] },
            nobetciOgretmenler: [removed],
            dersProgramiLise: [{ ders:'1. Ders', saat:'12:00-13:00' }],
            dersProgramiDetay: {
                '9/A': { Pazartesi: [{ ders:'Matematik', hoca:removed, ogretmen:removed }] },
                '9/B': { Pazartesi: [{ ders:'Fizik', ogretmen:remaining }] }
            },
            tamamlamaAtamalari: { Pazartesi: [
                { saat:0, sinif:'9/A', dersAdi:'Matematik', nobetci:removed, izinli:remaining },
                { saat:0, sinif:'9/B', dersAdi:'Fizik', nobetci:remaining, izinli:removed }
            ] }
        });
        Object.assign(appData.gizlilik, {
            personelAdiGosterim:'tam', nobetciGoster:true, rehberOgretmenGoster:true, dersOgretmeniGoster:true
        });
        saveData();
    }""", [REMOVED, REMAINING, MONDAY])
    admin.locator('[data-target="tab-ogretmenler"]').click()
    delete = admin.get_by_role('button', name=REMOVED + ' kadrodan sil', exact=True)

    pano = context.new_page()
    pano.on('pageerror', lambda error: errors.append(str(error)))
    pano.clock.set_fixed_time(now)
    pano.goto(BASE + '/index.html')
    names = pano.locator('#pano-nobetciler-back .isim')
    pano.wait_for_function(
        "(name) => [...document.querySelectorAll('#pano-nobetciler-back .isim')].some(el => el.textContent === name)",
        arg=REMOVED)
    before = admin.evaluate("() => ['seyir_admin_data','seyir_public_data'].map(key => localStorage.getItem(key))")

    dialogs = []
    accept = False

    def confirm_deletion(dialog):
        dialogs.append(dialog.message)
        if accept:
            dialog.accept()
        else:
            dialog.dismiss()

    admin.on('dialog', confirm_deletion)
    delete.click()
    for label in ['Haftalık nöbet', 'Pazartesi', 'Tarihli nöbet', MONDAY, 'Sınıf rehberliği',
                  'Ders eşleştirmesi', 'Ders programı', 'Ders tamamlama', '9/A']:
        assert label in dialogs[-1], dialogs[-1]
    assert admin.evaluate("() => ['seyir_admin_data','seyir_public_data'].map(key => localStorage.getItem(key))") == before
    assert names.all_text_contents() == [REMOVED]

    # Açık kayıt yazılamazsa kadro ve pano önceki durumu korumalı.
    admin.evaluate("""() => {
        const original = Storage.prototype.setItem;
        Storage.prototype.setItem = function(key, value) {
            if (key === 'seyir_public_data') {
                Storage.prototype.setItem = original;
                throw new DOMException('sentetik kota', 'QuotaExceededError');
            }
            return original.call(this, key, value);
        };
    }""")
    accept = True
    delete.click()
    assert admin.evaluate("() => ['seyir_admin_data','seyir_public_data'].map(key => localStorage.getItem(key))") == before
    assert admin.evaluate('(name) => appData.tumOgretmenler.includes(name)', REMOVED)

    delete.click()
    delete.wait_for(state='detached')
    pano.wait_for_function("(day) => PanoTV.getData()?.nobetciTarihli?.[day]?.length === 0", arg=MONDAY)
    assert names.count() == 0
    assert 'Bugün Nöbetçi Bulunmuyor' in pano.locator('#pano-nobetciler-back').text_content()
    pano.wait_for_function("() => PanoTV.getData()?.aktifDersler?.some(item => item.ders === 'Matematik')")
    public = pano.evaluate('PanoTV.getData()')
    assert public['dersProgramiLise'] == [{'ders': '1. Ders', 'saat': '12:00-13:00'}]
    assert public['nobetciGunluk']['Pazartesi'] == [REMAINING + ' (Kapı)']
    assert public['sinifRehberlik'] == {'9/B': REMAINING}
    assert public['dersProgramiDetay']['9/A']['Pazartesi'] == [{'ders': 'Matematik'}]
    assert public['tamamlamaAtamalari']['Pazartesi'] == []
    assert admin.evaluate("() => JSON.parse(localStorage.getItem('seyir_admin_data')).tumOgretmenler") == [REMAINING]

    # Havuz metninden çıkarma da aynı atama temizliğini uygular.
    admin.locator('[data-target="tab-nobetci"]').click()
    admin.locator('#btn-edit-teachers').click()
    admin.locator('#inp-teachers-pool').fill('Sentetik yeni kayıt')
    admin.locator('#btn-save-teachers').click()
    assert REMAINING in dialogs[-1]
    pano.wait_for_function("() => PanoTV.getData()?.nobetciGunluk?.Pazartesi?.length === 0")
    assert admin.evaluate("() => JSON.parse(localStorage.getItem('seyir_admin_data')).tumOgretmenler") == ['Sentetik yeni kayıt']
    assert pano.evaluate("() => PanoTV.getData().dersProgramiDetay['9/B'].Pazartesi[0]") == {'ders': 'Fizik'}
    assert errors == [], errors
    browser.close()
print('Kadro ve havuz silme, iptal, kota geri alımı ve açık panoda atama temizliği geçti.')
