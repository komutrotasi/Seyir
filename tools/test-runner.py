#!/usr/bin/env python3
"""Seyir'in PHP, Worker ve Chromium kontrolleri için tek giriş noktası."""
import importlib.util
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parent.parent
BROWSER_TESTS = (
    ('browser-regression.py', '3'),
    ('pano-runtime-test.py',),
    ('offline-freshness-test.py',),
    ('storage-backup-test.py',),
    ('auto-backup-test.py',),
    ('teacher-removal-test.py',),
    ('session-test.py',),
    ('resource-lifecycle-test.py',),
    ('api-freshness-test.py',),
    ('remediation-2026-10-04-test.py',),
    ('news-persistence-test.py',),
    ('meb-duyurular-test.py',),
    ('son-guncellemeler-test.py',),
)


def denetle(girdi, ortam=None):
    print('Kontrol:', ' '.join(map(str, girdi)), flush=True)
    subprocess.run(girdi, check=True, env=ortam)


def onkosullari_denetle():
    eksikler = [komut for komut in ('node', 'php', 'git') if not shutil.which(komut)]
    if not (shutil.which('google-chrome') or shutil.which('chromium')):
        eksikler.append('Chrome/Chromium')
    if importlib.util.find_spec('playwright') is None:
        eksikler.append('Playwright (python3 -m pip install -r requirements-dev.txt)')
    if shutil.which('php'):
        moduller = subprocess.check_output(['php', '-m'], text=True).splitlines()
        eksikler.extend('PHP ' + eklenti for eklenti in ('curl', 'dom', 'mbstring') if eklenti not in moduller)
    if eksikler:
        raise SystemExit('Eksik test bağımlılıkları: ' + ', '.join(eksikler))


def statik_testler():
    for dosya in ('encoding-kontrol.js', 'guvenlik-kontrol.js', 'surum-guncelle.js'):
        komut = ['node', 'tools/' + dosya]
        if dosya == 'surum-guncelle.js':
            komut.append('--kontrol')
        denetle(komut)
    for dizin in ('js', 'tools', 'cloudflare', 'tests'):
        for desen in ('*.js', '*.mjs'):
            for dosya in sorted(Path(dizin).glob(desen)):
                denetle(['node', '--check', str(dosya)])
    denetle(['node', '--check', 'sw.js'])
    for dosya in (Path('admin.php'), *Path('.').glob('fetch-*.php'), *Path('lib').glob('*.php'), *Path('tools').glob('*.php')):
        denetle(['php', '-l', str(dosya)])
    for dosya in ('data-policy-test.js', 'local-auth-test.js', 'cloudflare-worker-test.mjs'):
        denetle(['node', 'tests/' + dosya])
    denetle(['php', 'tests/meb-parser-test.php'])
    for dosya in ('service-worker-update-test.py', 'publication-boundary-test.py', 'release-reproducibility-test.py'):
        denetle([sys.executable, 'tests/' + dosya])


def durum_denetle(istek, beklenen):
    try:
        with urllib.request.urlopen(istek, timeout=5) as yanit:
            durum = yanit.status
    except urllib.error.HTTPError as hata:
        durum = hata.code
    assert durum == beklenen, (istek, durum, beklenen)


def meb_isteklerini_denetle(base):
    haber = base + '/fetch-haberler.php'
    gorsel = base + '/fetch-gorsel.php'
    form = 'application/x-www-form-urlencoded'
    port = urllib.parse.urlsplit(base).port
    sahte_koken = 'http://127.0.0.1:' + str(port - 1)
    for baslik, verilen, kod in (
        ({}, '', 403),
        ({'Origin': sahte_koken}, '', 403),
        ({'Origin': base.replace('http:', 'https:')}, '', 403),
        ({'Origin': base, 'Sec-Fetch-Site': 'cross-site'}, '', 403),
        ({'Origin': base, 'Content-Type': 'application/json'}, '{}', 415),
        ({'Origin': base}, 'a' * 8193, 413),
        ({'Origin': base}, urllib.parse.urlencode({'url': 'https://example.test/'}), 400),
    ):
        istek = urllib.request.Request(haber, data=verilen.encode(), headers={'Content-Type': form, **baslik})
        durum_denetle(istek, kod)
    durum_denetle(gorsel, 403)
    durum_denetle(urllib.request.Request(gorsel, headers={'Referer': sahte_koken + '/'}), 403)
    durum_denetle(urllib.request.Request(gorsel, headers={'Referer': base + '/index.html'}), 400)
    print('PHP MEB geçidi: kaynak şeması, port, tür ve boyut denetimleri geçti.', flush=True)


def tarayici_testleri():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        port = sock.getsockname()[1]
    base = f'http://127.0.0.1:{port}'
    with tempfile.TemporaryDirectory() as gecici, tempfile.TemporaryFile() as log:
        ortam = {
            **os.environ, 'SEYIR_TEST_URL': base,
            'SEYIR_RATE_LIMIT_DIR': os.environ.get('SEYIR_RATE_LIMIT_DIR', gecici),
        }
        komut = ['php', '-S', f'127.0.0.1:{port}', '-t', '.', 'tools/dev-router.php']
        server = subprocess.Popen(komut, stdout=log, stderr=log, env=ortam)
        try:
            for _ in range(50):
                try:
                    with urllib.request.urlopen(base + '/index.html', timeout=1):
                        break
                except OSError:
                    time.sleep(.1)
            else:
                log.seek(0)
                raise RuntimeError('Test sunucusu açılmadı: ' + log.read().decode(errors='replace'))
            for yol in ('/.git/HEAD', '/README.md', '/tests/data-policy-test.js',
                        '/data/test.private.json', '/data/test.pdf', '/data/test.XLSX',
                        '/data/unknown.json', '/img/test.pdf', '/%2e%2e/.git/HEAD', '/tools/dev-router.php',
                        '/lib/meb-request.php'):
                durum_denetle(base + yol, 404)
            durum_denetle(base + '/fetch-haberler.php', 405)
            meb_isteklerini_denetle(base)
            for dosya, *args in BROWSER_TESTS:
                denetle([sys.executable, 'tests/' + dosya, *args], ortam)
        finally:
            server.terminate()
            server.wait(timeout=5)


if __name__ == '__main__':
    os.chdir(ROOT)
    onkosullari_denetle()
    statik_testler()
    tarayici_testleri()
    print('Bütün otomatik kontroller geçti. Fiziksel cihaz ve okul günü sınaması ayrıca yapılır.')
