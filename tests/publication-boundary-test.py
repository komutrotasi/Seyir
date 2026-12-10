"""Sentetik belgelerle yayın paketi, Git ignore ve gerçek HTTP erişim sınırı testleri."""
from pathlib import Path
from contextlib import contextmanager
import os, shutil, socket, subprocess, tempfile, time, urllib.request, urllib.error

ROOT = Path(__file__).resolve().parent.parent
MARKER = b'SYNTHETIC_PRIVATE_DOCUMENT_DO_NOT_PUBLISH'
DATA = ['data/data.json', 'data/dini_icerik.json', 'data/meb_haberler.json']
DOCUMENTS = ['data/synthetic.' + ext for ext in
             ['pdf', 'PDF', 'xlsx', 'XLSX', 'xls', 'xlsm', 'csv', 'tsv', 'doc', 'docx',
              'ods', 'odt', 'zip', '7z', 'rar', 'txt', 'jpg', 'log', 'tmp', 'bak', 'orig']]
DOCUMENTS += ['data/unknown.json', 'data/synthetic.private.json', 'data/SYNTHETIC.PRIVATE.JSON',
              'data/nested/data.json', 'img/synthetic.pdf', 'img/synthetic.private.json',
              'js/synthetic.txt', 'css/synthetic.xlsx']


def run(args, **kwargs):
    return subprocess.run(args, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, **kwargs)


def response(base, route):
    try:
        with urllib.request.urlopen(base + route, timeout=5) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()


@contextmanager
def serving(args, log_path, port):
    with log_path.open('wb') as log:
        proc = subprocess.Popen(args, stdout=log, stderr=log)
        try:
            for _ in range(100):
                if proc.poll() is not None:
                    raise AssertionError(log_path.read_text(errors='replace'))
                try:
                    with socket.create_connection(('127.0.0.1', port), timeout=.2):
                        break
                except OSError:
                    time.sleep(.05)
            else:
                raise AssertionError('Test sunucusu başlamadı.')
            yield f'http://127.0.0.1:{port}'
        finally:
            proc.terminate()
            proc.wait(timeout=10)


def free_port():
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        return s.getsockname()[1]


def check_http(base, name, documents=DOCUMENTS):
    for filename in DATA + ['index.html', 'admin.html', 'sw.js', 'js/admin.js',
                            'css/seyir.css', 'img/seyir-icon.svg', 'webfonts/fa-solid-900.woff2']:
        status, body = response(base, '/' + filename)
        assert status == 200 and MARKER not in body, (name, filename, status)
    for filename in documents:
        for method in ['plain', 'query']:
            route = '/' + filename + ('?download=1' if method == 'query' else '')
            status, body = response(base, route)
            assert status in [403, 404] and MARKER not in body, (name, route, status)
    print(f'{name}: açık varlıklar erişilebilir, {len(documents) * 2} belge isteği engellendi.', flush=True)


with tempfile.TemporaryDirectory(prefix='seyir-publication-test-') as temp:
    temp = Path(temp)
    source = temp / 'source'
    shutil.copytree(ROOT, source, ignore=shutil.ignore_patterns('.git', '.wrangler', '__pycache__', 'node_modules'))
    run(['git', 'init', '-q', str(source)])
    run(['git', '-C', str(source), '-c', 'user.name=Synthetic Test', '-c',
         'user.email=synthetic@example.invalid', 'commit', '--allow-empty', '-qm', 'synthetic fixture'])
    for name in DOCUMENTS:
        target = source / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(MARKER)
    for name in [name for name in DOCUMENTS if name.startswith('data/')]:
        assert subprocess.run(['git', '-C', str(source), 'check-ignore', '-q', name]).returncode == 0, name
    for name in DATA:
        assert subprocess.run(['git', '-C', str(source), 'check-ignore', '-q', name]).returncode == 1, name
    guard = subprocess.run(['node', str(source / 'tools/guvenlik-kontrol.js')], capture_output=True)
    assert guard.returncode != 0 and b'data/' in guard.stderr
    print('Git ignore ve güvenlik kontrolü yanlışlıkla eklenen belgeleri yakaladı.', flush=True)
    for tool, folder in [('dagitim-hazirla.js', 'php-package'), ('cloudflare-paketi.js', 'cf-package')]:
        output = temp / folder
        run(['node', str(source / 'tools' / tool), str(output)])
        site = output / 'site' if folder == 'cf-package' else output
        for name in DOCUMENTS:
            assert not (site / name).exists(), (tool, name)
        for name in DATA + ['index.html', 'admin.html', 'sw.js']:
            assert (site / name).is_file(), (tool, name)
        for file in output.rglob('*'):
            if file.is_file():
                assert MARKER not in file.read_bytes(), (tool, file.relative_to(output))
        if folder == 'php-package':
            assert (site / 'data/.htaccess').is_file()
        link = source / 'js/synthetic-link.js'
        link.symlink_to(source / 'data/synthetic.pdf')
        try:
            rejected = subprocess.run(['node', str(source / 'tools' / tool), str(temp / (folder + '-link'))], capture_output=True)
            assert rejected.returncode != 0, tool + ': sembolik bağlantı kabul edildi'
        finally:
            link.unlink()
        print(tool + ': belgeler paket dışında; sembolik bağlantı reddedildi.', flush=True)

    php = os.environ.get('SEYIR_TEST_PHP') or shutil.which('php')
    apache = os.environ.get('SEYIR_TEST_APACHE') or shutil.which('apache2')
    nginx = os.environ.get('SEYIR_TEST_NGINX') or shutil.which('nginx')
    if php:
        port = free_port()
        with serving([php, '-n', '-S', f'127.0.0.1:{port}', '-t', str(source),
                      str(source / 'tools/dev-router.php')], temp / 'php.log', port) as base:
            check_http(base, 'PHP yönlendirici')
    else:
        print('ATLANDI: PHP HTTP testi (PHP bulunamadı).', flush=True)
    if apache:
        modules = Path(os.environ.get('SEYIR_APACHE_MODULES', '/usr/lib/apache2/modules'))
        port = free_port()
        config = temp / 'apache.conf'
        loads = '\n'.join(f'LoadModule {m}_module "{modules}/mod_{m}.so"' for m in
                          ['mpm_event', 'authz_core', 'authz_host', 'access_compat', 'dir', 'mime', 'rewrite', 'headers'])
        config.write_text(f'''ServerRoot "{temp}"
DefaultRuntimeDir "{temp}"
PidFile "{temp}/apache.pid"
Listen 127.0.0.1:{port}
ServerName localhost
{loads}
TypesConfig /etc/mime.types
DirectoryIndex index.html
ErrorLog "{temp}/apache-error.log"
DocumentRoot "{source}"
<Directory "{source}">
Options FollowSymLinks
AllowOverride All
Require all granted
</Directory>
''', encoding='utf-8')
        run([apache, '-t', '-f', str(config)])
        with serving([apache, '-f', str(config), '-DFOREGROUND'], temp / 'apache.log', port) as base:
            check_http(base, 'Apache .htaccess')
            # data/.htaccess, kök kural yanlışlıkla eksik olsa da sınırı korur.
            root_rules = source / '.htaccess'
            root_rules.rename(source / '.htaccess.test-disabled')
            try:
                check_http(base, 'Apache data/.htaccess tek başına',
                           [name for name in DOCUMENTS if name.startswith('data/')])
            finally:
                (source / '.htaccess.test-disabled').rename(root_rules)
    else:
        print('ATLANDI: Apache HTTP testi (Apache bulunamadı).', flush=True)
    if nginx:
        port = free_port()
        config = temp / 'nginx.conf'
        fastcgi = temp / 'fastcgi_params'
        fastcgi.write_text('', encoding='utf-8')
        snippet = (source / 'config/nginx-seyir.conf.example').read_text(encoding='utf-8')
        snippet = snippet.replace('include fastcgi_params;', f'include {fastcgi};')
        paths = '\n'.join(f'{name}_temp_path "{temp}/{name}";' for name in
                          ['client_body', 'proxy', 'fastcgi', 'uwsgi', 'scgi'])
        config.write_text(f'''daemon off;
master_process off;
pid "{temp}/nginx.pid";
error_log "{temp}/nginx-error.log";
events {{}}
http {{
access_log off;
{paths}
server {{
listen 127.0.0.1:{port};
root "{source}";
index index.html;
{snippet}
}}
}}
''', encoding='utf-8')
        run([nginx, '-t', '-p', str(temp), '-c', str(config)])
        with serving([nginx, '-p', str(temp), '-c', str(config)], temp / 'nginx.log', port) as base:
            check_http(base, 'Nginx örnek yapılandırma')
    else:
        print('ATLANDI: Nginx HTTP testi (Nginx bulunamadı).', flush=True)
