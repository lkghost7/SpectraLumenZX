# -*- coding: utf-8 -*-
"""Сборка SpectraLumenZX-<значок>.exe.   build_exe.py N   — N-й по алфавиту PNG из папки icons (1..);   build_exe.py all — все.
Каждый exe — тот же эмулятор, отличается только значком (в проводнике, на панели задач и в заголовке окна)."""
import pathlib, shutil, subprocess, sys, tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
ICONS = sorted((ROOT / 'icons').glob('*.png'))


def pip(*pk):
    subprocess.check_call([sys.executable, '-m', 'pip', 'install', '--user', '--disable-pip-version-check', '-q', *pk])


def build(png, multi=False):
    from PIL import Image
    name = ('SpectraLumenZX-' + png.stem) if multi else 'SpectraLumenZX'
    tmp = pathlib.Path(tempfile.mkdtemp(prefix='slzx_'))
    ico = tmp / 'ZX.ico'
    im = Image.open(png).convert('RGBA')
    side = max(im.size); sq = Image.new('RGBA', (side, side), (0, 0, 0, 0)); sq.paste(im, ((side - im.width) // 2, (side - im.height) // 2))
    sq.resize((256, 256), Image.LANCZOS).save(ico, sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    shutil.copy2(ico, ROOT / 'ZX.ico')   # тот же значок кладём рядом с программой:
                                          # его берут заголовок окна, панель задач и связи файлов
    print('\n=== ' + name + '.exe  (значок: ' + png.name + ') ===')
    extra = []
    if (ROOT / 'EOSSDK-Win64-Shipping.dll').is_file():
        extra += ['--add-binary', str(ROOT / 'EOSSDK-Win64-Shipping.dll') + ';.']
    if (ROOT / 'eos_creds.json').is_file():
        extra += ['--add-data', str(ROOT / 'eos_creds.json') + ';.']
    subprocess.check_call([sys.executable, '-m', 'PyInstaller', '--noconfirm', '--clean', '--onefile', '--noconsole', '--name', name,
                           '--icon', str(ico), '--add-data', str(ROOT / 'ZX.html') + ';.', '--add-data', str(ico) + ';.',
                           '--add-data', str(ROOT / 'catindex.json.gz') + ';.',
                           '--add-data', str(ROOT / 'updates' / 'catall.json.gz') + ';.',
                           '--add-data', str(ROOT / 'VERSION') + ';.',
                           *extra,
                           '--distpath', str(ROOT), '--workpath', str(tmp / 'work'), '--specpath', str(tmp), str(ROOT / 'run.py')])
    shutil.rmtree(tmp, ignore_errors=True)
    print('Готово: ' + name + '.exe')


def main():
    arg = sys.argv[1] if len(sys.argv) > 1 else 'all'
    if not ICONS:
        print('В папке icons нет PNG-файлов.'); return 1
    if arg == 'all':
        todo = ICONS
    else:
        n = int(arg)
        if n < 1 or n > len(ICONS):
            print('В папке icons только %d значк(а/ов): %s. Положите туда PNG № %d и запустите снова.' % (len(ICONS), ', '.join(p.name for p in ICONS), n)); return 1
        todo = [ICONS[n - 1]]
    missing = []
    for mod, pkg in (('webview', 'pywebview'), ('PyInstaller', 'pyinstaller'), ('PIL', 'pillow')):
        try:
            __import__(mod)
        except ImportError:
            missing.append(pkg)
    if missing:
        print('Ставлю %s (нужен интернет)...' % ', '.join(missing))
        pip(*missing)
    multi = len(todo) > 1
    for p in todo:
        build(p, multi=multi)
    return 0


if __name__ == '__main__':
    sys.exit(main())
