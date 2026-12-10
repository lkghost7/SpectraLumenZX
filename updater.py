# -*- coding: utf-8 -*-
"""Автообновление Spectra Lumen ZX без перезапуска + отправка баг-репортов и пожеланий."""
import gzip, hashlib, json, os, pathlib, platform, re, ssl, subprocess, sys, tempfile, time, urllib.error, urllib.request

REPO = 'lkghost7/SpectraLumenZX'
BRANCH = 'main'
DEFAULT_MANIFEST_URL = f'https://raw.githubusercontent.com/{REPO}/{BRANCH}/updates/version.json'
DEFAULT_FEEDBACK_URL = 'https://slzx-feedback.lkghost7.workers.dev'

_LAST_MANIFEST = {}

MARKERS = (
    ('fav', '<!--__SLZX_FAV_START__-->', '<!--__SLZX_FAV_END__-->'),
    ('themes', '/*__SLZX_THEMES_START__*/', '/*__SLZX_THEMES_END__*/'),
    ('roms', '/*__SLZX_ROMS_START__*/', '/*__SLZX_ROMS_END__*/'),
    ('netdata', '/*__SLZX_NETDATA_START__*/', '/*__SLZX_NETDATA_END__*/'),
)


def parse_ver(s):
    nums = [int(x) for x in re.findall(r'\d+', str(s or ''))]
    return tuple(nums) if nums else (0,)


def ver_gt(a, b):
    pa, pb = parse_ver(a), parse_ver(b)
    n = max(len(pa), len(pb))
    return pa + (0,) * (n - len(pa)) > pb + (0,) * (n - len(pb))


def read_base_ver(base_dir):
    for d in (base_dir, pathlib.Path(base_dir).parent):
        vf = pathlib.Path(d) / 'VERSION'
        if vf.is_file():
            try:
                v = vf.read_text(encoding='utf-8').strip()
                if v:
                    return v
            except OSError:
                pass
    return '0.63'


def _manifest_url(appdir):
    env = (os.environ.get('SLZX_UPDATE_URL') or '').strip()
    if env:
        return env
    ov = pathlib.Path(appdir) / 'update_url.txt'
    if ov.is_file():
        try:
            u = ov.read_text(encoding='utf-8').strip()
            if u:
                return u
        except OSError:
            pass
    return DEFAULT_MANIFEST_URL


def resolve_page(base_page, base_ver, appdir):
    """Если в %LOCALAPPDATA% уже скачана более новая версия ZX.html — открываем её."""
    upd = pathlib.Path(appdir) / 'updates'
    act = upd / 'active.json'
    if act.is_file():
        try:
            d = json.loads(act.read_text(encoding='utf-8'))
            ver = str(d.get('version') or '').strip()
            fn = os.path.basename(str(d.get('file') or '').strip())
            if not ver or not fn or fn in ('.', '..'):
                return pathlib.Path(base_page), base_ver
            p = upd / fn
            if p.is_file() and p.stat().st_size > 200_000 and ver_gt(ver, base_ver):
                return p, ver
        except Exception:
            pass
    return pathlib.Path(base_page), base_ver


def _is_cert_error(e):
    cur = e
    for _ in range(5):
        if isinstance(cur, ssl.SSLCertVerificationError):
            return True
        if isinstance(cur, ssl.SSLError) and 'CERTIFICATE_VERIFY_FAILED' in str(cur):
            return True
        nxt = getattr(cur, 'reason', None) or getattr(cur, '__cause__', None) or getattr(cur, '__context__', None)
        if nxt is None or nxt is cur:
            break
        cur = nxt
    return False


def _http_get(url, timeout=15):
    sep = '&' if '?' in url else '?'
    full = f'{url}{sep}_t={int(time.time())}'
    req = urllib.request.Request(full, headers={
        'User-Agent': 'SpectraLumenZX-Updater/1.0',
        'Cache-Control': 'no-cache',
        'Pragma': 'no-cache',
    })
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=ssl.create_default_context()) as resp:
            return resp.read()
    except Exception as e:
        if not _is_cert_error(e):
            raise
        with urllib.request.urlopen(req, timeout=timeout, context=ssl._create_unverified_context()) as resp:
            return resp.read()


def check(current_ver, exe_ver, appdir):
    """Проверить обновления на GitHub. Возвращает словарь со статусом."""
    global _LAST_MANIFEST
    url = _manifest_url(appdir)
    try:
        raw = _http_get(url, timeout=10)
        m = json.loads(raw.decode('utf-8'))
        if not isinstance(m, dict) or not m.get('version'):
            return {'ok': False, 'text': 'Некорректный файл version.json'}
        _LAST_MANIFEST = m
        remote = str(m.get('version')).strip()
        min_exe = str(m.get('min_exe') or '0.63').strip()
        return {
            'ok': True,
            'current': current_ver,
            'latest': remote,
            'has_update': ver_gt(remote, current_ver),
            'needs_exe': ver_gt(min_exe, exe_ver),
            'notes': str(m.get('notes') or ''),
            'size': int(m.get('size') or 0),
            'feedback_url': str(m.get('feedback_url') or DEFAULT_FEEDBACK_URL),
            'exe_url': str(m.get('exe_url') or ''),
        }
    except Exception as e:
        return {'ok': False, 'text': str(e) or e.__class__.__name__}


def _extract_block(html, start_m, end_m):
    i = html.find(start_m)
    if i < 0:
        return None
    j = html.find(end_m, i + len(start_m))
    if j < 0:
        return None
    return html[i:j + len(end_m)]


def apply_hot(base_page, active_page, appdir, exe_ver, frozen=False, exe_path=None):
    """Скачать лёгкий бандл (~200 КБ), склеить с локальными ресурсами и вернуть URI новой страницы."""
    global _LAST_MANIFEST
    url = _manifest_url(appdir)
    # Всегда пробуем получить свежий version.json, чтобы не поймать рассинхрон кэша после 2–4 релизов подряд
    m = None
    try:
        raw = _http_get(url, timeout=12)
        parsed = json.loads(raw.decode('utf-8'))
        if isinstance(parsed, dict) and parsed.get('version'):
            m = parsed
            _LAST_MANIFEST = m
    except Exception:
        m = _LAST_MANIFEST
    if not m or not m.get('bundle_url'):
        return {'ok': False, 'text': 'Не удалось загрузить манифест обновления.'}

    remote = str(m.get('version') or '').strip()
    min_exe = str(m.get('min_exe') or '0.63').strip()
    if not remote:
        return {'ok': False, 'text': 'Не указана версия в манифесте обновления.'}

    # Если требуется обновление самого .exe (редкий случай изменения run.py)
    if ver_gt(min_exe, exe_ver):
        if frozen and exe_path and m.get('exe_url'):
            return apply_exe(pathlib.Path(exe_path), m)
        return {'ok': False, 'text': f'Для версии {remote} требуется обновление SpectraLumenZX.exe (минимум {min_exe}). Скачайте новый exe вручную.'}

    # Формируем список кандидатов: сначала неизменяемый URL конкретного тега v<ver> (без рассинхрона CDN),
    # затем запасной URL ветки main.
    cands = []
    for u in (
        f'https://raw.githubusercontent.com/{REPO}/v{remote}/updates/bundle.json.gz',
        str(m.get('bundle_url') or '').strip(),
        str(m.get('bundle_fallback_url') or '').strip(),
        f'https://raw.githubusercontent.com/{REPO}/{BRANCH}/updates/bundle.json.gz',
    ):
        if u and u not in cands:
            cands.append(u)

    want_sha = str(m.get('sha256') or '').strip().lower()
    req_keys = ('template', 'core', 'app', 'cat', 'net')
    bundle = None
    last_err = ''
    for bu in cands:
        try:
            gz = _http_get(bu, timeout=25)
        except Exception as e:
            last_err = str(e)
            continue
        got_sha = hashlib.sha256(gz).hexdigest().lower()
        if want_sha and got_sha != want_sha:
            last_err = 'несовпадение SHA-256'
            continue
        try:
            b = json.loads(gzip.decompress(gz).decode('utf-8'))
        except Exception as e:
            last_err = str(e)
            continue
        if not isinstance(b, dict) or not all(isinstance(b.get(k), str) and b.get(k) for k in req_keys):
            last_err = 'некорректный состав пакета'
            continue
        bundle = b
        break

    if bundle is None:
        return {'ok': False, 'text': 'Не удалось получить актуальный пакет обновления' + (f' ({last_err})' if last_err else '.') + ' Попробуйте через минуту.'}

    # Извлекаем тяжёлые статические блоки (ROM, темы, базы сетевых игр) из локального ZX.html
    src_html = None
    blocks = {}
    for cand in (pathlib.Path(base_page), pathlib.Path(active_page)):
        if not cand.is_file():
            continue
        txt = cand.read_text(encoding='utf-8')
        tmp = {}
        ok = True
        for name, sm, em in MARKERS:
            blk = _extract_block(txt, sm, em)
            if blk is None:
                ok = False
                break
            tmp[name] = blk
        if ok:
            src_html = cand
            blocks = tmp
            break

    if not src_html:
        return {'ok': False, 'text': 'Текущая сборка не поддерживает горячее обновление — скачайте новый SpectraLumenZX.exe.'}

    html = (
        bundle['template']
        .replace('<!--FAVICON-->', blocks['fav'], 1)
        .replace('/*__THEMEVARS__*/', blocks['themes'], 1)
        .replace('/*__CORE__*/', '"use strict";\n' + blocks['roms'] + '\n' + bundle['core'], 1)
        .replace('/*__APP__*/', bundle['app'], 1)
        .replace('/*__CAT__*/', bundle['cat'], 1)
        .replace('/*__NET__*/', blocks['netdata'] + '\n' + bundle['net'], 1)
    )
    if len(html) <= 200_000:
        return {'ok': False, 'text': 'Собранный файл обновления повреждён (слишком малый размер).'}

    upd_dir = pathlib.Path(appdir) / 'updates'
    upd_dir.mkdir(parents=True, exist_ok=True)
    safe_ver = re.sub(r'[^0-9A-Za-z._-]', '_', remote)
    out_file = upd_dir / f'ZX-{safe_ver}.html'
    tmp_file = upd_dir / f'ZX-{safe_ver}.html.tmp'
    tmp_file.write_text(html, encoding='utf-8')
    os.replace(tmp_file, out_file)

    act_tmp = upd_dir / 'active.json.tmp'
    act_tmp.write_text(json.dumps({
        'version': remote,
        'file': out_file.name,
        'updated_at': int(time.time()),
    }, ensure_ascii=False), encoding='utf-8')
    os.replace(act_tmp, upd_dir / 'active.json')

    # Удаляем старые копии ZX-*.html, оставляя только свежую
    for old in upd_dir.glob('ZX-*.html'):
        if old.name != out_file.name:
            try:
                old.unlink()
            except OSError:
                pass

    return {
        'ok': True,
        'mode': 'hot',
        'version': remote,
        'path': str(out_file),
        'uri': out_file.as_uri(),
    }


def apply_exe(exe_path, manifest):
    """Тихое обновление самого SpectraLumenZX.exe (только если изменился Python-код)."""
    url = str(manifest.get('exe_url') or '').strip()
    remote = str(manifest.get('version') or '').strip()
    want_sha = str(manifest.get('exe_sha256') or '').strip().lower()
    if not url or os.name != 'nt':
        return {'ok': False, 'text': 'Не удалось обновить exe автоматически.'}
    urls = []
    if remote:
        urls.append(f'https://github.com/{REPO}/releases/download/v{remote}/SpectraLumenZX.exe')
    if url not in urls:
        urls.append(url)
    data = None
    last_err = ''
    for u in urls:
        try:
            d = _http_get(u, timeout=120)
            if len(d) < 500_000 or not d.startswith(b'MZ'):
                last_err = 'некорректный exe-файл'
                continue
            if want_sha:
                got_sha = hashlib.sha256(d).hexdigest().lower()
                if got_sha != want_sha:
                    last_err = 'несовпадение SHA-256 exe'
                    continue
            data = d
            break
        except Exception as e:
            last_err = str(e)
    if not data:
        return {'ok': False, 'text': 'Не удалось скачать новый SpectraLumenZX.exe' + (f': {last_err}' if last_err else '.')}
    new_exe = exe_path.with_name(exe_path.name + '.new')
    new_exe.write_bytes(data)
    bat = pathlib.Path(tempfile.gettempdir()) / f'slzx_upd_{os.getpid()}.cmd'
    src_esc = str(new_exe).replace('%', '%%').replace('"', '').replace('\r', '').replace('\n', '')
    dst_esc = str(exe_path).replace('%', '%%').replace('"', '').replace('\r', '').replace('\n', '')
    script = (
        '@echo off\r\n'
        'chcp 65001 >NUL\r\n'
        'setlocal DisableDelayedExpansion\r\n'
        f'set "PID={os.getpid()}"\r\n'
        f'set "SRC={src_esc}"\r\n'
        f'set "DST={dst_esc}"\r\n'
        'set /a TRIES=0\r\n'
        ':wait\r\n'
        'tasklist /FI "PID eq %PID%" 2>NUL | find /I "%PID%" >NUL\r\n'
        'if not errorlevel 1 (\r\n'
        '  set /a TRIES+=1\r\n'
        '  if %TRIES% LSS 30 (\r\n'
        '    powershell -NoProfile -NonInteractive -WindowStyle Hidden -Command "Start-Sleep -Milliseconds 500" >NUL 2>&1\r\n'
        '    if errorlevel 1 ping -n 2 127.0.0.1 >NUL\r\n'
        '    goto wait\r\n'
        '  )\r\n'
        ')\r\n'
        'set /a MTRIES=0\r\n'
        ':mv\r\n'
        'move /Y "%SRC%" "%DST%" >NUL 2>&1\r\n'
        'if exist "%SRC%" (\r\n'
        '  set /a MTRIES+=1\r\n'
        '  if %MTRIES% LSS 30 (\r\n'
        '    powershell -NoProfile -NonInteractive -WindowStyle Hidden -Command "Start-Sleep -Milliseconds 500" >NUL 2>&1\r\n'
        '    if errorlevel 1 ping -n 2 127.0.0.1 >NUL\r\n'
        '    goto mv\r\n'
        '  )\r\n'
        ')\r\n'
        'set "_PYI_APPLICATION_HOME_DIR="\r\n'
        'set "_PYI_ARCHIVE_FILE="\r\n'
        'set "_PYI_PARENT_PROCESS_LEVEL="\r\n'
        'set "_PYI_SPLASH_IPC="\r\n'
        'set "_MEIPASS2="\r\n'
        'set "PYTHONHOME="\r\n'
        'set "PYTHONPATH="\r\n'
        'start "" "%DST%"\r\n'
        'del "%~f0"\r\n'
    )
    bat.write_text(script, encoding='utf-8')
    # Очищаем переменные среды PyInstaller 6 (_PYI_*, _MEI*), иначе перезапущенный --onefile exe
    # пытается загрузить python3xx.dll из удалённой _MEI-папки старого процесса.
    clean_env = {
        k: v for k, v in os.environ.items()
        if not k.upper().startswith(('_PYI_', '_MEI'))
        and k.upper() not in ('PYTHONHOME', 'PYTHONPATH', 'TCL_LIBRARY', 'TK_LIBRARY')
    }
    meipass = getattr(sys, '_MEIPASS', '') or ''
    for pk in list(clean_env.keys()):
        if pk.upper() == 'PATH':
            parts = [p for p in clean_env[pk].split(os.pathsep)
                     if p and (not meipass or p.rstrip('\\/').lower() != meipass.rstrip('\\/').lower())
                     and '\\_mei' not in p.lower() and '/_mei' not in p.lower()]
            clean_env[pk] = os.pathsep.join(parts)
    # CREATE_NO_WINDOW (0x08000000) | CREATE_BREAKAWAY_FROM_JOB (0x01000000) | CREATE_NEW_PROCESS_GROUP (0x00000200)
    # Отцепляем cmd.exe от Job Object, иначе при закрытии окна Windows убьёт его до замены exe.
    cmd = ['cmd.exe', '/d', '/c', 'call', str(bat)]
    try:
        subprocess.Popen(cmd, env=clean_env,
                         creationflags=0x08000000 | 0x01000000 | 0x00000200, close_fds=True)
    except OSError:
        subprocess.Popen(cmd, env=clean_env,
                         creationflags=0x08000000 | 0x00000200, close_fds=True)
    return {'ok': True, 'mode': 'exe', 'version': remote}


def _os_info():
    try:
        if os.name == 'nt':
            v = sys.getwindowsversion()
            build = getattr(v, 'build', 0)
            win_name = 'Windows 11' if build >= 22000 else f'Windows {v.major}.{v.minor}'
            return f'{win_name} (build {build})'
        return f'{platform.system()} {platform.release()}'
    except Exception:
        return os.name


def resolve_feedback_url(here, appdir, explicit=''):
    if explicit:
        return explicit.strip()
    if _LAST_MANIFEST.get('feedback_url'):
        return str(_LAST_MANIFEST['feedback_url']).strip()
    # Локальный updates/config.json (в dev-режиме)
    for base in (pathlib.Path(here), pathlib.Path(appdir)):
        cf = base / 'updates' / 'config.json'
        if cf.is_file():
            try:
                u = str(json.loads(cf.read_text(encoding='utf-8')).get('feedback_url') or '').strip()
                if u:
                    return u
            except Exception:
                pass
    return DEFAULT_FEEDBACK_URL


def send_feedback(kind, text, author='', version='', game='', crash_log='', feedback_url='', here='.', appdir='.'):
    """Отправка баг-репорта или пожелания на Cloudflare Worker → GitHub feedback/bugs.md | wishes.md."""
    kind = 'bug' if kind == 'bug' else 'wish'
    text = str(text or '').strip()
    if len(text) < 3:
        return {'ok': False, 'text': 'Напишите хотя бы пару слов перед отправкой.'}
    url = resolve_feedback_url(here, appdir, feedback_url)
    if not url:
        # Попробуем один раз подтянуть свежий version.json — вдруг feedback_url уже добавлен на GitHub
        try:
            raw = _http_get(_manifest_url(appdir), timeout=8)
            m = json.loads(raw.decode('utf-8'))
            if isinstance(m, dict):
                _LAST_MANIFEST.update(m)
                url = str(m.get('feedback_url') or '').strip()
        except Exception:
            pass
    if not url:
        return {'ok': False, 'text': 'Отправка ещё не настроена: укажите адрес Cloudflare Worker в updates/config.json.'}

    payload = json.dumps({
        'type': kind,
        'text': text[:4000],
        'author': str(author or '').strip()[:80],
        'version': str(version or '0.63').strip()[:32],
        'os': _os_info(),
        'game': str(game or '').strip()[:120],
        'log': str(crash_log or '').strip()[:2500],
    }, ensure_ascii=False).encode('utf-8')

    req = urllib.request.Request(url, data=payload, method='POST', headers={
        'Content-Type': 'application/json; charset=utf-8',
        'User-Agent': f'SpectraLumenZX/{version or "0.63"}',
    })
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            body = resp.read().decode('utf-8', 'replace')
            try:
                d = json.loads(body)
                if isinstance(d, dict) and d.get('ok'):
                    return {'ok': True, 'text': 'Спасибо! Сообщение отправлено.'}
                return {'ok': False, 'text': (d.get('error') if isinstance(d, dict) else '') or 'Ошибка сервера при отправке.'}
            except Exception:
                if 200 <= resp.status < 300:
                    return {'ok': True, 'text': 'Спасибо! Сообщение отправлено.'}
                return {'ok': False, 'text': f'Сервер ответил кодом {resp.status}.'}
    except urllib.error.HTTPError as e:
        try:
            msg = json.loads(e.read().decode('utf-8', 'replace')).get('error') or str(e)
        except Exception:
            msg = str(e)
        return {'ok': False, 'text': f'Не удалось отправить: {msg}'}
    except Exception as e:
        return {'ok': False, 'text': f'Нет связи с сервером: {e}'}
