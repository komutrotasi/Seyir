'use strict';

const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { setTimeout: sleep } = require('node:timers/promises');

const manifest = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const base = new URL(process.argv[3] || 'https://seyir.komutrotasi.com/');
const assets = new Map(manifest.dosyalar.map(({ yol, sha256 }) => [yol, sha256]));
const routes = [
    ['/', 'site/index.html'],
    ['/admin', 'site/admin.html'],
    ['/sw.js', 'site/sw.js']
];

async function request(path) {
    const url = new URL(path, base);
    url.searchParams.set('seyir-yayin', manifest.commit);
    return fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
}

async function verify() {
    const errors = [];
    for (const [route, file] of routes) {
        const response = await request(route);
        const hash = createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex');
        if (!response.ok || hash !== assets.get(file)) errors.push(`${route}: HTTP ${response.status}, paket özeti uyuşmuyor`);
    }
    const proxy = await request('/fetch-haberler.php');
    await proxy.body?.cancel();
    if (proxy.status !== 405 || proxy.headers.get('allow') !== 'POST') {
        errors.push(`Haber servisinde GET için 405 / Allow: POST bekleniyor, HTTP ${proxy.status}`);
    }
    if (errors.length) throw new Error(errors.join('\n'));
}

async function main() {
    for (let attempt = 1; attempt <= 8; attempt++) {
        try {
            await verify();
            console.log(`Canlı pano, yönetim, Service Worker ve haber yolu doğrulandı (${manifest.commit}).`);
            return;
        } catch (error) {
            if (attempt === 8) throw error;
            await sleep(5000);
        }
    }
}

main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
