const assert = require('node:assert/strict');
const policy = require('../js/data-policy.js');
const marker = 'SENTETIK_OZEL_KAYIT';
const output = policy.projectPublic({
    okulAdi: 'Sentetik Okul', tumOgretmenler: [marker],
    yedekGecmisi: [{ veri: { tumOgretmenler: [marker] } }],
    ayarlar: { karuselSuresi: 5000, ozel: marker },
    dersProgramiDetay: { '9/A': { Pazartesi: [{ ders: 'Matematik', ozel: marker }] } },
    mebHaberler: [{ baslik: 'Haber', yedek: marker }],
    zilYonetimi: { cizelge: [{ saat: '08:30', ozel: marker }], gecmis: [marker] }
});
assert.equal(JSON.stringify(output).includes(marker), false);
assert.equal(output.okulAdi, 'Sentetik Okul');
assert.equal(output.dersProgramiDetay['9/A'].Pazartesi[0].ders, 'Matematik');
assert.equal(output.zilYonetimi.cizelge[0].saat, '08:30');
console.log('Açık veri izin listesi: iç içe özel alanlar ve geçmiş temiz.');
assert.throws(() => policy.validate({ duyurular: 42 }), /liste/);
assert.throws(() => policy.validate([]), /nesne/);
assert.throws(() => policy.validate({ otomatikYedek: { saat: '<img>' } }), /saat/);
assert.throws(() => policy.validate({ dersProgramiLise: [{ ders: 'Test', saat: '09:00-08:00' }] }), /aralığı/);
assert.throws(() => policy.validate({ dersProgramiDetay: { '9/A': { Pazartesi: 'bozuk' } } }), /liste/);
assert.throws(() => policy.validate({ _meta: { surum: 999 } }), /sürümü/);
assert.deepEqual(policy.validate({ dersProgramiLise: {} }).dersProgramiLise, []);
assert.equal(policy.validate({ tumOgretmenler: [] }).tumOgretmenler.length, 0);
console.log('JSON tipi, iç içe alanlar, saat aralıkları, sürüm ve boş şablon testleri geçti.');

assert.throws(() => policy.validate({ zilYonetimi: { gecmis: 42 } }), /liste/);
assert.throws(() => policy.validate({ ayarlar: { tickerBaslik: null } }), /metin/);
assert.throws(() => policy.validate({ karuselVideolar: [{youtubeId:'" onload=alert(1)'}] }), /YouTube/);

assert.equal(policy.validate({zilYonetimi:{customAudioOgrenci:null}}).zilYonetimi.customAudioOgrenci,null);

const tarihli = { '2026-10-19': ['Sentetik Öğretmen (Bahçe)'], '2026-11-16': [] };
assert.deepEqual(policy.projectPublic({ nobetciTarihli: tarihli }).nobetciTarihli, tarihli);
assert.deepEqual(policy.validate({ nobetciTarihli: tarihli }).nobetciTarihli, tarihli);
assert.throws(() => policy.validate({ nobetciTarihli: { '2026-02-30': [] } }), /tarih/);
assert.throws(() => policy.validate({ nobetciTarihli: { 'Pazartesi': [] } }), /tarih/);
assert.throws(() => policy.validate({ nobetciTarihli: { '2026-10-19': [42] } }), /geçersiz değer/);
assert.deepEqual(policy.clearPersonnel({ nobetciTarihli: tarihli }).nobetciTarihli, {});
console.log('Tarihli nöbet çizelgesi: açık kopya, tarih doğrulaması ve saklama temizliği testleri geçti.');

const kulupler = ['Sentetik Öğretmen : Spor Kulübü'];
assert.equal('ogretmenKulupleri' in policy.projectPublic({ ogretmenKulupleri: kulupler }), false);
assert.deepEqual(policy.validate({ ogretmenKulupleri: kulupler }).ogretmenKulupleri, kulupler);
assert.throws(() => policy.validate({ ogretmenKulupleri: [{ ad: 'x' }] }), /liste/);
assert.deepEqual(policy.clearPersonnel({ ogretmenKulupleri: kulupler }).ogretmenKulupleri, []);
console.log('Öğretmen kulüpleri: yalnızca yönetimde kalma, doğrulama ve saklama temizliği testleri geçti.');

const cikarilan = 'Sentetik A';
const kalan = 'Sentetik A Ek';
const tamamlama = { saat: 2, sinif: '9/A', dersAdi: 'Test', nobetci: kalan, izinli: 'Sentetik B' };
const kadro = policy.validate({
    tumOgretmenler: [cikarilan, kalan], ogretmenler: [cikarilan, kalan],
    ogretmenBranslar: [cikarilan + ': Test', kalan + ' : Test'],
    ogretmenKulupleri: [cikarilan + ' : Test', kalan + ' : Test'],
    nobetciOgretmenler: [cikarilan, kalan],
    nobetciGunluk: { Pazartesi: [cikarilan + '(Bahçe)', kalan + ' (Bahçe)'] },
    nobetciTarihli: { '2026-11-16': [cikarilan + ' (Bahçe)'], '2026-11-17': [kalan] },
    sinifRehberlik: { '9/A': cikarilan, '9/B': kalan },
    sinifDersOgretmen: { '9/A': { Test: cikarilan, Korunan: kalan } },
    dersProgramiDetay: { '9/A': { Pazartesi: { 1: { ders: 'Korunan', hoca: cikarilan, ogretmen: kalan },
        2: { ders: 'Test', hoca: cikarilan, ogretmen: cikarilan } } } },
    tamamlamaAtamalari: { Pazartesi: [tamamlama, { ...tamamlama, nobetci: cikarilan }, { ...tamamlama, izinli: cikarilan }] }
});
const etki = policy.removeTeacherAssignments(kadro, [cikarilan]);
assert.deepEqual(kadro.tumOgretmenler, [kalan]);
assert.deepEqual(kadro.ogretmenler, [kalan]);
assert.deepEqual(kadro.ogretmenBranslar, [kalan + ' : Test']);
assert.deepEqual(kadro.ogretmenKulupleri, [kalan + ' : Test']);
assert.deepEqual(kadro.nobetciOgretmenler, [kalan]);
assert.deepEqual(kadro.nobetciGunluk, { Pazartesi: [kalan + ' (Bahçe)'] });
assert.deepEqual(kadro.nobetciTarihli, { '2026-11-16': [], '2026-11-17': [kalan] });
assert.deepEqual(kadro.sinifRehberlik, { '9/B': kalan });
assert.deepEqual(kadro.sinifDersOgretmen, { '9/A': { Korunan: kalan } });
assert.deepEqual(kadro.dersProgramiDetay['9/A'].Pazartesi, [{}, { ders: 'Korunan', ogretmen: kalan }, { ders: 'Test' }]);
assert.deepEqual(kadro.tamamlamaAtamalari.Pazartesi, [tamamlama]);
assert.equal(etki.get('Ders tamamlama').count, 2);
assert.deepEqual([...etki.get('Tarihli nöbet').locations], ['2026-11-16']);
assert.equal(policy.removeTeacherAssignments(kadro, [cikarilan]).size, 0);
console.log('Kadrodan silinen öğretmenin atamaları temizlendi, dersler ve diğer personelin atamaları korundu.');
