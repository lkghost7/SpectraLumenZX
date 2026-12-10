# -*- coding: utf-8 -*-
import base64, datetime, gzip, hashlib, json, pathlib, shutil, sys

S = pathlib.Path(__file__).resolve().parent
ROOT = S.parent if (S.parent / 'run.py').exists() else S / 'dist'
ROOT.mkdir(exist_ok=True)


def read_ver():
    vf = ROOT / 'VERSION'
    if vf.is_file():
        v = vf.read_text(encoding='utf-8').strip()
        if v:
            return v
    return '0.63'


def read_cfg():
    cfg = {
        'repo': 'lkghost7/SpectraLumenZX',
        'branch': 'main',
        'min_exe': '0.63',
        'feedback_url': '',
        'exe_url': 'https://github.com/lkghost7/SpectraLumenZX/releases/latest/download/SpectraLumenZX.exe',
    }
    cf = ROOT / 'updates' / 'config.json'
    if cf.is_file():
        try:
            cfg.update(json.loads(cf.read_text(encoding='utf-8')))
        except Exception:
            pass
    return cfg


def build(notes=None):
    ver = read_ver()
    cfg = read_cfg()
    repo = cfg.get('repo', 'lkghost7/SpectraLumenZX')
    branch = cfg.get('branch', 'main')
    raw_base = f'https://raw.githubusercontent.com/{repo}/{branch}'

    core = ''.join(
        (S / 'src' / f).read_text(encoding='utf8').replace('"use strict";', '', 1)
        for f in ['z80.js', 'machine.js', 'tape.js', 'beta.js', 'formats.js', 'filters.js', 'smooth.js', 'plus.js']
    )
    core = core.replace("if (typeof module !== 'undefined')", "if (false)")

    b = lambda f: base64.b64encode((S / 'rom' / f).read_bytes()).decode()
    # Новые компактные Plus-игры кладём в core (плюс в bundle.json.gz), чтобы старые .exe получали их без пересборки
    HOT_PLUS = {'lode'}
    plusd = {}
    plus_hot = {}
    for f in sorted((S / 'plus').glob('*')):
        dst = plus_hot if f.stem in HOT_PLUS else plusd
        if f.suffix.lower() == '.png':
            dst[f.stem + '_pic'] = base64.b64encode(f.read_bytes()).decode()
        elif f.suffix.lower() in ('.scl', '.trd', '.tap', '.tzx', '.z80', '.sna', '.fdi', '.fdz'):
            dst[f.stem] = base64.b64encode(f.read_bytes()).decode()
    if plus_hot:
        core = 'if (typeof PLUS_DATA !== "undefined") Object.assign(PLUS_DATA, ' + json.dumps(plus_hot) + ');\n' + core

    roms = (
        'const PLUS_DATA=' + json.dumps(plusd) + ';\n'
        'const ROM48_B64="%s";\nconst ROM128_B64="%s";\nconst ROMDOS_B64="%s";\n'
        % (b('zx48.rom'), b('zx128.rom'), b('trdos.rom'))
    )
    fav = '<link rel="icon" type="image/png" href="data:image/png;base64,%s">' % b('icon.png')
    th = json.loads((S / 'rom' / 'themes.json').read_text(encoding='utf-8'))
    tv = ':root{' + ''.join(
        '--bg%s:url(data:image/webp;base64,%s);--ic%s:url(data:image/webp;base64,%s);'
        % (k, v['bg'], k, v['ic'])
        for k, v in th.items()
    ) + '}'

    tpl = (S / 'src' / 'index.html').read_text(encoding='utf8')
    i18n_js = (S / 'src' / 'i18n.js').read_text(encoding='utf8')
    app_js = i18n_js + '\n' + (S / 'src' / 'app.js').read_text(encoding='utf8')
    cat_extra = []
    ex_dir = S / 'extra'
    if (ex_dir / 'DizzyVIII_RUS.tap').is_file():
        tap_b = (ex_dir / 'DizzyVIII_RUS.tap').read_bytes()
        pic_b = (ex_dir / 'dizzy8.png').read_bytes() if (ex_dir / 'dizzy8.png').is_file() else b''
        cat_extra.append({
            'sec': 'Translate',
            't': 'Dizzy 8 - Wonderful Dizzy',
            'fy': "The Oliver Twins, Codemasters'20",
            'ver': 'RUS',
            'f': 'DizzyVIII_RUS.tap',
            's': len(tap_b),
            'ic': base64.b64encode(pic_b).decode() if pic_b else '',
            'd': base64.b64encode(tap_b).decode(),
        })
    cat_js = 'const CAT_EXTRA=' + json.dumps(cat_extra, ensure_ascii=False) + ';\n' + (S / 'src' / 'cat.js').read_text(encoding='utf8')
    net_code = (
        (S / 'src' / 'photon.js').read_text(encoding='utf8') + '\n'
        + (S / 'src' / 'transport.js').read_text(encoding='utf8') + '\n'
        + (S / 'src' / 'netcheats.js').read_text(encoding='utf8') + '\n'
        + (S / 'src' / 'net.js').read_text(encoding='utf8')
    )
    net_data = (
        (S / 'src' / 'netgames.js').read_text(encoding='utf8') + '\n'
        + (S / 'src' / 'netready.js').read_text(encoding='utf8')
    )

    # Inject build-time version & update/feedback config
    build_meta = json.dumps({
        'ver': ver,
        'repo': repo,
        'branch': branch,
        'versionUrl': f'{raw_base}/updates/version.json',
        'feedbackUrl': cfg.get('feedback_url') or '',
    }, ensure_ascii=False)
    tpl_ver = tpl.replace('__APP_VER__', ver)
    app_ver = app_js.replace('/*__BUILD_META__*/', build_meta).replace('__APP_VER__', ver)

    # Wrap heavy static blocks with unambiguous markers so run.py can hot-patch ZX.html in <1s
    fav_blk = '<!--__SLZX_FAV_START__-->' + fav + '<!--__SLZX_FAV_END__-->'
    tv_blk = '/*__SLZX_THEMES_START__*/' + tv + '/*__SLZX_THEMES_END__*/'
    roms_blk = '/*__SLZX_ROMS_START__*/\n' + roms + '/*__SLZX_ROMS_END__*/\n'
    netdata_blk = '/*__SLZX_NETDATA_START__*/\n' + net_data + '\n/*__SLZX_NETDATA_END__*/\n'

    html = (
        tpl_ver
        .replace('<!--FAVICON-->', fav_blk, 1)
        .replace('/*__THEMEVARS__*/', tv_blk, 1)
        .replace('/*__CORE__*/', '"use strict";\n' + roms_blk + core, 1)
        .replace('/*__APP__*/', app_ver, 1)
        .replace('/*__CAT__*/', cat_js, 1)
        .replace('/*__NET__*/', netdata_blk + net_code, 1)
    )
    (ROOT / 'ZX.html').write_text(html, encoding='utf8')

    # Write lightweight hot-update bundle (~200 KB gzipped) + updates/version.json
    upd_dir = ROOT / 'updates'
    upd_dir.mkdir(exist_ok=True)
    bundle_obj = {
        'format': 1,
        'version': ver,
        'template': tpl_ver,
        'core': core,
        'app': app_ver,
        'cat': cat_js,
        'net': net_code,
    }
    bundle_raw = json.dumps(bundle_obj, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    bundle_gz = gzip.compress(bundle_raw, compresslevel=9, mtime=0)
    bundle_path = upd_dir / 'bundle.json.gz'
    bundle_path.write_bytes(bundle_gz)
    sha256 = hashlib.sha256(bundle_gz).hexdigest()

    ver_json_path = upd_dir / 'version.json'
    prev_notes = ''
    prev_exe_sha = ''
    if ver_json_path.is_file():
        try:
            prev_j = json.loads(ver_json_path.read_text(encoding='utf-8'))
            prev_notes = prev_j.get('notes', '')
            prev_exe_sha = str(prev_j.get('exe_sha256') or '').strip()
        except Exception:
            pass

    # Синхронизируем копии Python-модулей в dev/ и dev/src/ из корня, чтобы тесты не расходились с релизом
    if ROOT != S / 'dist':
        for src_name, dst_rel in (
            ('run.py', S / 'run.py'),
            ('catalog.py', S / 'src' / 'catalog.py'),
            ('eosnet.py', S / 'src' / 'eosnet.py'),
            ('netrelay.py', S / 'src' / 'netrelay.py'),
        ):
            sp = ROOT / src_name
            if sp.is_file():
                try:
                    if not dst_rel.is_file() or sp.read_bytes() != dst_rel.read_bytes():
                        shutil.copy2(sp, dst_rel)
                except OSError:
                    pass

    manifest = {
        'version': ver,
        'min_exe': cfg.get('min_exe', '0.63'),
        'bundle_url': f'https://raw.githubusercontent.com/{repo}/v{ver}/updates/bundle.json.gz',
        'bundle_fallback_url': f'{raw_base}/updates/bundle.json.gz',
        'sha256': sha256,
        'size': len(bundle_gz),
        'notes': prev_notes if notes is None else notes,
        'feedback_url': cfg.get('feedback_url') or '',
        'exe_url': cfg.get('exe_url') or '',
        'updated_at': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
    }
    if prev_exe_sha:
        manifest['exe_sha256'] = prev_exe_sha
    ver_json_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

    print(f'ZX.html v{ver}: {len(html) // 1024} KB | updates/bundle.json.gz: {len(bundle_gz) // 1024} KB (sha256: {sha256[:12]})')


if __name__ == '__main__':
    notes_arg = None
    if '--notes' in sys.argv:
        i = sys.argv.index('--notes')
        if i + 1 < len(sys.argv):
            notes_arg = sys.argv[i + 1]
    build(notes_arg)
