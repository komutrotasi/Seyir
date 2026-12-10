'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const kok = path.resolve(__dirname, '..');
const hedef = process.argv[2] && path.resolve(process.argv[2]);
if (!hedef || hedef === kok || hedef.startsWith(kok + path.sep) || fs.existsSync(hedef)) {
    throw new Error('Kullanım: node tools/cloudflare-paketi.js /depo/disinda/yeni/hedef');
}
const politika = require('../js/data-policy.js');
const sablon = JSON.parse(fs.readFileSync(path.join(kok, 'data/data.json'), 'utf8'));
if (JSON.stringify(sablon) !== JSON.stringify(politika.emptyTemplate())) throw new Error('Dağıtım verisi temiz şablon değil.');
const dosyalar = ['index.html', 'admin.html', 'sw.js', 'manifest.json', 'LICENSE',
    'img/seyir-icon.svg', 'img/seyir-icon-192.png', 'img/seyir-icon-512.png',
    'data/data.json', 'data/dini_icerik.json', 'data/meb_haberler.json'];
function tara(dizin) {
    for (const ad of fs.readdirSync(path.join(kok, dizin))) {
        if (ad.startsWith('.') || /\.private\.json$/i.test(ad)) continue;
        const yol = path.join(dizin, ad), bilgi = fs.lstatSync(path.join(kok, yol));
        if (bilgi.isSymbolicLink()) throw new Error('Sembolik bağlantı: ' + yol);
        if (bilgi.isDirectory()) tara(yol);
        else if (/\.(?:js|css|woff2?|ttf|otf)$/i.test(ad)) dosyalar.push(yol);
    }
}
['css', 'js', 'webfonts'].forEach(tara);
const site = path.join(hedef, 'site'), kayitlar = [];
function yaz(ad, icerik) {
    const ham = Buffer.isBuffer(icerik) ? icerik : Buffer.from(icerik, 'utf8');
    if (ham.length > 25 * 1024 * 1024) throw new Error('Tek dosya boyutu sınırı: ' + ad);
    const yol = path.join(hedef, ad);
    fs.mkdirSync(path.dirname(yol), { recursive: true }); fs.writeFileSync(yol, ham);
    kayitlar.push({ yol: ad, bayt: ham.length, sha256: crypto.createHash('sha256').update(ham).digest('hex') });
}
for (const ad of dosyalar.sort()) {
    if (!fs.lstatSync(path.join(kok, ad)).isFile()) throw new Error('Normal dosya bekleniyor: ' + ad);
    yaz('site/' + ad, fs.readFileSync(path.join(kok, ad)));
}
const apache = fs.readFileSync(path.join(kok, '.htaccess'), 'utf8');
const basliklar = [...apache.matchAll(/^\s*Header always set ([\w-]+) "([^"]*)"/gm)]
    .filter(eslesme => eslesme[1] !== 'Cache-Control')
    .map(eslesme => '  ' + eslesme[1] + ': ' + eslesme[2]);
yaz('site/_headers', '/*\n' + basliklar.join('\n') + '\n\n/sw.js\n  Cache-Control: no-cache, no-store, must-revalidate\n\n/data/*\n  X-Robots-Tag: noindex\n  Cache-Control: no-cache\n');
yaz('site/404.html', '<!doctype html><html lang="tr"><meta charset="UTF-8"><title>Sayfa bulunamadı</title><h1>Sayfa bulunamadı</h1><p><a href="/">Ana sayfaya dön</a></p></html>\n');
yaz('worker.mjs', fs.readFileSync(path.join(kok, 'cloudflare/worker.mjs')));
yaz('wrangler.jsonc', fs.readFileSync(path.join(kok, 'cloudflare/wrangler.jsonc')));
// Manifest web kökü dışındadır; yalnız doğrulanan çalışma zamanı yayımlanır.
const rapor = { kaynak: kok, commit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: kok, encoding: 'utf8' }).trim(),
    fark: execFileSync('git', ['status', '--short'], { cwd: kok, encoding: 'utf8' }), dosyalar: kayitlar };
for (const kayit of kayitlar) {
    const ham = fs.readFileSync(path.join(hedef, kayit.yol));
    if (crypto.createHash('sha256').update(ham).digest('hex') !== kayit.sha256) throw new Error('Paket özeti tutmuyor.');
}
for (const ad of dosyalar.filter(ad => ad.endsWith('.html'))) {
    for (const eslesme of fs.readFileSync(path.join(site, ad), 'utf8').matchAll(/(?:src|href)=["']([^"']+)["']/g)) {
        const deger = eslesme[1].split(/[?#]/)[0];
        if (!deger || /^(?:[a-z]+:|\/\/)/i.test(deger) || !/\.(?:js|css|png|svg|ico|json)$/i.test(deger)) continue;
        const yerel = path.resolve(path.dirname(path.join(site, ad)), deger);
        if (!yerel.startsWith(site + path.sep) || !fs.existsSync(yerel)) throw new Error('Paket varlığı eksik: ' + ad + ': ' + deger);
    }
}
fs.writeFileSync(path.join(hedef, 'manifest.json'), JSON.stringify(rapor, null, 2) + '\n', 'utf8');
console.log(`${dosyalar.length + 2} statik dosya ve Worker hazır: ${hedef}`);
