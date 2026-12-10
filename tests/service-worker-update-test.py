"""Gerçek SW güncellemesi: taslak/yedek korunur, son sekme kapanınca yeni sürüm açılır."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
import re, shutil
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent


class Handler(SimpleHTTPRequestHandler):
    revision = 1

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, *args):
        pass

    def handle(self):
        try:
            super().handle()
        except (BrokenPipeError, ConnectionResetError):
            pass  # Kapanan sekme/iptal edilen kurulum HTTP aktarımını kesebilir.

    def do_GET(self):
        if self.path == '/sw.js':
            source = (ROOT / 'sw.js').read_text(encoding='utf-8')
            source = re.sub(r'const RELEASE = "[^"]+";',
                            f'const RELEASE = "update-test-{self.revision}";', source)
            if self.revision == 3:
                source = source.replace('const PRECACHE_ASSETS = [',
                                        'const PRECACHE_ASSETS = ["./missing-update-asset.js",')
            body = source.encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'application/javascript')
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()


server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
thread = Thread(target=server.serve_forever, daemon=True)
thread.start()
base = f'http://127.0.0.1:{server.server_port}'
try:
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=shutil.which('google-chrome') or shutil.which('chromium'),
            headless=True, args=['--no-sandbox'])
        context = browser.new_context(viewport={'width': 1920, 'height': 1080})
        context.route('https://**/*', lambda route: route.abort())
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(base + '/admin.html')
        page.evaluate('navigator.serviceWorker.ready')
        page.reload()
        page.locator('#local-auth-password').fill('Synthetic-Update-123!')
        page.locator('#local-auth-password-repeat').fill('Synthetic-Update-123!')
        page.locator('#local-auth-submit').click()
        page.wait_for_function('() => window.dataReady && !!window.editorRelease')
        pano = context.new_page()
        pano.on('pageerror', lambda e: errors.append(str(e)))
        pano.goto(base + '/index.html')
        pano.wait_for_function('() => window.PanoTV?.getData() && navigator.serviceWorker.controller')
        pano.evaluate('window.__updateSentinel = "pano-still-running"')
        page.evaluate("""async () => {
            await SeyirAudioStore.saveAudio('update-media', new Blob(['synthetic'], {type:'video/mp4'}));
            appData.karuselVideolar = [{id:'update-video', tur:'mp4-file', mediaId:'update-media'}];
            saveData();
            const read = Blob.prototype.arrayBuffer;
            const gate = new Promise(resolve => window.__releaseBackup = resolve);
            Blob.prototype.arrayBuffer = function () {
                window.__backupReading = true;
                return gate.then(() => read.call(this));
            };
            window.__pendingBackup = SeyirBackup.create(appData).then(result => {
                Blob.prototype.arrayBuffer = read;
                window.__backupResult = result;
            });
        }""")
        page.wait_for_function('() => window.__backupReading === true')
        page.locator('#inp-okulAdi').fill('SYNTHETIC_UNSAVED_DRAFT')
        old_private = page.evaluate('localStorage.getItem("seyir_admin_data")')
        old_public = page.evaluate('localStorage.getItem("seyir_public_data")')
        # Açık sayfalar controllerchange olayında kendiliğinden yenilenmemeli.
        page.evaluate("navigator.serviceWorker.dispatchEvent(new Event('controllerchange'))")
        pano.evaluate("navigator.serviceWorker.dispatchEvent(new Event('controllerchange'))")
        assert page.locator('#inp-okulAdi').input_value() == 'SYNTHETIC_UNSAVED_DRAFT'
        assert pano.evaluate('window.__updateSentinel') == 'pano-still-running'
        # Eski istemcilerin otomatik yenileme dinleyicisi de yeni SW beklediği için tetiklenmez.
        for client in [page, pano]:
            client.evaluate("navigator.serviceWorker.addEventListener('controllerchange', () => location.reload())")
        Handler.revision = 2
        page.evaluate('navigator.serviceWorker.getRegistration().then(r => r.update())')
        page.wait_for_function('async () => !!(await navigator.serviceWorker.getRegistration()).waiting', timeout=15000)
        # Eski zorla güncelleme mesajları da açık sekmelerin güvenliğini bozamaz.
        page.evaluate("navigator.serviceWorker.getRegistration().then(r => r.waiting.postMessage({type:'SKIP_WAITING'}))")
        page.wait_for_timeout(1000)
        assert page.locator('#inp-okulAdi').input_value() == 'SYNTHETIC_UNSAVED_DRAFT'
        assert page.evaluate('window.__backupReading === true && !window.__backupResult')
        assert pano.evaluate('window.__updateSentinel') == 'pano-still-running'
        assert page.evaluate('localStorage.getItem("seyir_admin_data")') == old_private
        assert page.evaluate('localStorage.getItem("seyir_public_data")') == old_public
        assert page.evaluate("caches.has('seyir-%2F-shell-update-test-1')")
        page.evaluate('window.__releaseBackup(); window.__pendingBackup')
        assert page.evaluate('window.__backupResult.medya[0].size') == 9
        assert page.locator('#inp-okulAdi').input_value() == 'SYNTHETIC_UNSAVED_DRAFT'
        print('Taslak, devam eden medyalı yedek, kayıtlar ve açık pano güncellemede korundu.', flush=True)
        page.close()
        assert pano.evaluate('navigator.serviceWorker.getRegistration().then(r => !!r.waiting)')
        assert pano.evaluate("caches.has('seyir-%2F-shell-update-test-1')")
        pano.close()
        page = context.new_page()
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(base + '/index.html')
        page.wait_for_function("""async () => {
            const keys = await caches.keys();
            return navigator.serviceWorker.controller && keys.includes('seyir-%2F-shell-update-test-2') &&
                !keys.includes('seyir-%2F-shell-update-test-1');
        }""")
        page.wait_for_function('async () => !(await navigator.serviceWorker.getRegistration()).waiting')
        print('Son sekme kapandıktan sonra yeni sürüm etkinleşti ve eski kabuk temizlendi.', flush=True)
        # Eksik zorunlu varlık, sağlam etkin sürümü değiştiremez.
        Handler.revision = 3
        page.evaluate('navigator.serviceWorker.getRegistration().then(r => r.update())')
        page.wait_for_function('async () => !(await navigator.serviceWorker.getRegistration()).installing')
        assert page.evaluate('navigator.serviceWorker.getRegistration().then(r => !r.waiting && r.active.state === "activated")')
        assert page.evaluate("caches.has('seyir-%2F-shell-update-test-2')")
        context.set_offline(True)
        page.reload()
        page.wait_for_function('() => window.PanoTV?.getData()')
        assert page.evaluate('localStorage.getItem("seyir_admin_data")') == old_private
        assert errors == [], errors
        print('Eksik varlıkta çalışan sürüm ve çevrimdışı açılış korundu.', flush=True)
        browser.close()
finally:
    server.shutdown()
    server.server_close()
    thread.join(timeout=5)
