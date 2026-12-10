"""Yeni checkout dosya tarihlerini değiştirse de içerik sürümleri aynı kalmalıdır."""
from pathlib import Path
import os, shutil, subprocess, tempfile

ROOT = Path(__file__).resolve().parent.parent
with tempfile.TemporaryDirectory(prefix='seyir-release-test-') as temp:
    target = Path(temp) / 'source'
    shutil.copytree(ROOT, target, ignore=shutil.ignore_patterns('.git', '.wrangler', '__pycache__', 'node_modules'))
    before = {name: (target / name).read_bytes() for name in ['index.html', 'admin.html', 'sw.js']}
    for file in target.rglob('*'):
        if file.is_file():
            os.utime(file, (946684800, 946684800))
    def run(*args):
        return subprocess.run(['node', 'tools/surum-guncelle.js', *args], cwd=target, capture_output=True)
    checked = run('--kontrol')
    assert checked.returncode == 0, checked.stdout.decode() + checked.stderr.decode()
    assert run().returncode == 0
    assert all((target / name).read_bytes() == content for name, content in before.items())
    asset = target / 'js/seyir.js'
    asset.write_bytes(asset.read_bytes() + b'\n// synthetic release change\n')
    os.utime(asset, (946684800, 946684800))
    assert run('--kontrol').returncode != 0, 'Gerçek içerik değişimi fark edilmedi.'
    assert run().returncode == 0
    assert (target / 'index.html').read_bytes() != before['index.html']
    assert (target / 'sw.js').read_bytes() != before['sw.js']
    assert run('--kontrol').returncode == 0
print('Checkout tarihinden bağımsız sürüm kontrolü ve gerçek içerikte yeni kabuk üretimi geçti.')
