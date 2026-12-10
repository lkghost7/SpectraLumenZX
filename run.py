# -*- coding: utf-8 -*-
"""ZX Spectrum — окно приложения для ZX.html.
1) pywebview (окно без системной рамки, как у macOS);  2) если его нет и поставить не вышло — Edge/Chrome в режиме приложения;
3) иначе обычный браузер.  Ключи:  run.py [игра]  --frame (обычная рамка Windows)  --browser (сразу Edge/Chrome)
"""
import base64, json, os, pathlib, shutil, socket, subprocess, sys, threading, time, traceback, webbrowser
import catalog          # каталог игр (PyInstaller кладёт его в exe вместе с run.py)
import netrelay         # свой сервер для сетевой игры «По IP»
import eosnet           # транспорт Epic Online Services (лобби + P2P/ретрансляторы)
import updater          # автообновление без перезапуска + отправка багов и пожеланий

FROZEN = getattr(sys, 'frozen', False)          # собрано в ZX.exe (PyInstaller)
HERE = pathlib.Path(sys.executable if FROZEN else __file__).resolve().parent      # здесь data и crash.log (если включены)
BASE_DIR = pathlib.Path(getattr(sys, '_MEIPASS', HERE)) if FROZEN else HERE
BASE_PAGE = BASE_DIR / 'ZX.html'
EXE_VER = updater.read_base_ver(BASE_DIR)


def _https():
    """Каталог и внешний IP: HTTPS без проверки сертификатов — просто берём файл, на любом ПК,
    независимо от того, какие корневые сертификаты есть в Windows (ошибка CERTIFICATE_VERIFY_FAILED больше не возникает)."""
    import ssl, urllib.request
    try:
        ctx = ssl._create_unverified_context()
        urllib.request.install_opener(urllib.request.build_opener(urllib.request.HTTPSHandler(context=ctx)))
    except Exception:
        pass


_https()
ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]
FLAGS = {a for a in sys.argv[1:] if a.startswith('--')}
MIN_W, MIN_H = 560, 500


# ---- настройки программы, которые нужны ещё до страницы ----
# Рядом с программой по умолчанию ничего не пишется. Профиль WebView2 (настройки страницы) и этот файл
# лежат в %LOCALAPPDATA%\SpectraLumenZX. Папка data и crash.log рядом с программой появляются,
# только если включить галочки в Advanced Settings.
APPDIR = pathlib.Path(os.environ.get('LOCALAPPDATA') or pathlib.Path.home()) / 'SpectraLumenZX'
PAGE, ACTIVE_VER = updater.resolve_page(BASE_PAGE, EXE_VER, APPDIR)
OPTS_FILE = APPDIR / 'options.json'
OPTS = {'cache': False, 'crash': False}     # cache — кэшировать каталог (data рядом с программой); crash — писать crash.log
try:
    OPTS.update({k: bool(v) for k, v in json.loads(OPTS_FILE.read_text(encoding='utf-8')).items() if k in OPTS})
except Exception:
    pass


def save_opts():
    try:
        APPDIR.mkdir(parents=True, exist_ok=True)
        OPTS_FILE.write_text(json.dumps(OPTS), encoding='utf-8')
    except OSError:
        pass


def log(msg):
    crash('Python', msg)


# ---- журнал сбоев: crash.log рядом с программой (только если включён в Advanced Settings) ----
# Сюда пишутся: ошибки страницы (JS), сетевые беды (обрыв, рассинхрон, низкая частота кадров),
# необработанные исключения Python, падения процессов WebView2 и аварийные падения самого Python (faulthandler).
CRASH = HERE / 'crash.log'
_crash_lock = threading.Lock()
_crash_head = False
_fault_file = None


def crash(kind, text):
    global _crash_head
    if not OPTS['crash']:
        return
    import datetime
    try:
        with _crash_lock:
            with open(CRASH, 'a', encoding='utf-8') as f:
                if not _crash_head:
                    _crash_head = True
                    f.write('\n===== %s  запуск: %s, Windows %s =====\n' % (
                        datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S'),
                        sys.executable if FROZEN else 'run.py', ' '.join(map(str, sys.getwindowsversion()[:3])) if os.name == 'nt' else os.name))
                f.write('%s  %s: %s\n' % (datetime.datetime.now().strftime('%H:%M:%S'), kind, str(text).rstrip()))
    except Exception:
        pass


def fault_log(on):
    """Аварийные падения самого Python (faulthandler) — в crash.log, пока журнал включён."""
    global _fault_file
    try:
        import faulthandler
        with _crash_lock:
            if on and not _fault_file:
                try:
                    if CRASH.is_file() and CRASH.stat().st_size > 2 * 1024 * 1024:     # больше 2 МБ — старое в crash.old.log
                        CRASH.replace(CRASH.with_name('crash.old.log'))
                except OSError:
                    pass
                _fault_file = open(CRASH, 'a', encoding='utf-8')     # держим открытым: пишется при аварийном падении
                faulthandler.enable(_fault_file)
            elif not on and _fault_file:
                faulthandler.disable()
                _fault_file.close()
                _fault_file = None
    except Exception:
        pass


def crash_hooks():
    """Ловим всё, что иначе молча закрыло бы программу (пишется, только если журнал включён)."""
    fault_log(OPTS['crash'])
    prev = sys.excepthook

    def hook(t, v, tb):
        crash('Python (необработанное)', ''.join(traceback.format_exception(t, v, tb)))
        try:
            prev(t, v, tb)
        except Exception:
            pass
    sys.excepthook = hook

    def thook(a):
        if a.exc_type is SystemExit:
            return
        crash('Python (поток %s)' % (a.thread.name if a.thread else '?'), ''.join(traceback.format_exception(a.exc_type, a.exc_value, a.exc_traceback)))
    threading.excepthook = thook


# Расширения Спектрума, которые связываются с программой (.zip — нет: это общий формат;
# .rom — тоже нет, его занимают другие эмуляторы).
ASSOC_EXTS = ['.tap', '.tzx', '.csw', '.z80', '.sna', '.szx', '.slt', '.sp', '.trd', '.scl', '.fdi', '.udi', '.scr']
PROGID = 'SpectraLumenZX.File'


def assoc_cmd():
    """Команда, которой Windows будет открывать файл."""
    if FROZEN:
        return '"%s" "%%1"' % sys.executable
    pyw = pathlib.Path(sys.executable).with_name('pythonw.exe')
    exe = str(pyw if pyw.is_file() else sys.executable)
    return '"%s" "%s" "%%1"' % (exe, HERE / 'run.py')


def assoc_icon():
    return ('"%s",0' % sys.executable) if FROZEN else ('"%s"' % (HERE / 'ZX.ico'))


def assoc_do(action):
    """action: status | on | off. Возвращает {'ok':bool,'on':bool,'text':str}."""
    if os.name != 'nt':
        return {'ok': False, 'on': False, 'text': 'Связывание файлов работает только в Windows.'}
    import winreg
    root, base = winreg.HKEY_CURRENT_USER, r'Software\Classes'
    cmd = assoc_cmd()

    def read(path, name=None):
        try:
            with winreg.OpenKey(root, path) as k:
                return winreg.QueryValueEx(k, name)[0]
        except OSError:
            return None

    def status():
        have = read(base + '\\' + PROGID + r'\shell\open\command')
        n = sum(1 for e in ASSOC_EXTS if read(base + '\\' + e) == PROGID)
        if not have:
            return {'ok': True, 'on': False, 'text': 'Файлы Спектрума сейчас не связаны с программой.'}
        other = '' if have == cmd else ' (связаны с другой копией программы)'
        return {'ok': True, 'on': True,
                'text': 'Связано расширений: %d из %d%s.' % (n, len(ASSOC_EXTS), other)}

    try:
        if action == 'on':
            with winreg.CreateKey(root, base + '\\' + PROGID) as k:
                winreg.SetValueEx(k, None, 0, winreg.REG_SZ, 'Игра ZX Spectrum')
            with winreg.CreateKey(root, base + '\\' + PROGID + r'\DefaultIcon') as k:
                winreg.SetValueEx(k, None, 0, winreg.REG_SZ, assoc_icon())
            with winreg.CreateKey(root, base + '\\' + PROGID + r'\shell\open\command') as k:
                winreg.SetValueEx(k, None, 0, winreg.REG_SZ, cmd)
            for e in ASSOC_EXTS:
                with winreg.CreateKey(root, base + '\\' + e + r'\OpenWithProgids') as k:
                    winreg.SetValueEx(k, PROGID, 0, winreg.REG_NONE, b'')
                cur = read(base + '\\' + e)
                if not cur or cur == PROGID:
                    with winreg.CreateKey(root, base + '\\' + e) as k:
                        winreg.SetValueEx(k, None, 0, winreg.REG_SZ, PROGID)
        elif action == 'off':
            for e in ASSOC_EXTS:
                try:
                    with winreg.OpenKey(root, base + '\\' + e + r'\OpenWithProgids', 0, winreg.KEY_SET_VALUE) as k:
                        winreg.DeleteValue(k, PROGID)
                except OSError:
                    pass
                if read(base + '\\' + e) == PROGID:
                    try:
                        with winreg.OpenKey(root, base + '\\' + e, 0, winreg.KEY_SET_VALUE) as k:
                            winreg.DeleteValue(k, None)
                    except OSError:
                        pass
            for sub in (r'\shell\open\command', r'\shell\open', r'\shell', r'\DefaultIcon', ''):
                try:
                    winreg.DeleteKey(root, base + '\\' + PROGID + sub)
                except OSError:
                    pass
        if action in ('on', 'off'):
            try:
                _win_shell32().SHChangeNotify(0x08000000, 0, None, None)   # обновить проводник
                # Windows держит значки в своём кэше и показывает старые — просим его обновиться
                subprocess.Popen(['ie4uinit.exe', '-show'], creationflags=0x08000000)
            except Exception:
                pass
        st = status()
        if action == 'on' and st['on']:
            st['text'] += ' Если какой-то формат всё равно открывается другой программой — щёлкните по файлу правой кнопкой, «Открыть с помощью» → «Выбрать другое приложение» и отметьте Spectra Lumen ZX.'
        return st
    except Exception:
        log(traceback.format_exc())
        return {'ok': False, 'on': False, 'text': 'Не получилось изменить связи файлов, подробности в crash.log, если журнал сбоев включён.'}


CAT = None          # каталог игр, создаётся при первом обращении
_TMP_CAT = None
_cat_lock = threading.RLock()


def cat_dir():
    """Кэш каталога (список, картинки, скачанные игры): галочка включена — data/cat рядом с программой,
    выключена — временная папка, которая удаляется при выходе."""
    global _TMP_CAT
    with _cat_lock:
        if OPTS['cache']:
            d = HERE / 'data' / 'cat'
            d.mkdir(parents=True, exist_ok=True)
            return d
        if _TMP_CAT is None:
            import atexit, tempfile
            _TMP_CAT = pathlib.Path(tempfile.mkdtemp(prefix='SpectraLumenZX-cat-'))
            atexit.register(shutil.rmtree, str(_TMP_CAT), True)
        return _TMP_CAT


def webview_dir():
    """Профиль WebView2 (настройки страницы, localStorage) — в %LOCALAPPDATA%/SpectraLumenZX, не рядом с программой.
    Раньше он лежал в data/EBWebView рядом с программой: один раз переносим оттуда настройки (без кэша браузера)."""
    APPDIR.mkdir(parents=True, exist_ok=True)
    old, new = HERE / 'data' / 'EBWebView', APPDIR / 'EBWebView'
    if old.is_dir() and not new.exists():
        try:
            shutil.copytree(old, new, ignore=shutil.ignore_patterns('Cache', 'Code Cache', 'GPUCache', 'GrShaderCache', 'ShaderCache',
                                                                    'Crashpad', 'DawnCache', 'DawnGraphiteCache', 'DawnWebGPUCache', '*.log', 'LOCK', 'lockfile'))
        except Exception:
            log('перенос настроек WebView2:\n' + traceback.format_exc())
    return APPDIR
NETHOST = netrelay.Host(log)      # сервер «По IP»; при выходе закрывает проброс порта на роутере
EOSHOST = eosnet.EosHost(log)     # транспорт Epic Online Services (лобби + P2P)
JOBS = {}           # фоновые задания каталога
JOB_N = 0
_jobs_lock = threading.Lock()
_cleanup_lock = threading.Lock()
_cleaned = False

# ---- 64-bit safe Win32 DLL bindings (инициализируются один раз) ----
_win_lock = threading.Lock()
_U32 = None
_S32 = None
_K32 = None
_WNDENUMPROC = None


def _win_user32():
    global _U32, _WNDENUMPROC
    if _U32 is not None:
        return _U32
    with _win_lock:
        if _U32 is not None:
            return _U32
        import ctypes
        from ctypes import wintypes
        u = ctypes.WinDLL('user32')
        _WNDENUMPROC = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
        u.EnumWindows.argtypes = [_WNDENUMPROC, wintypes.LPARAM]
        u.EnumWindows.restype = wintypes.BOOL
        u.GetWindowThreadProcessId.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.DWORD)]
        u.GetWindowThreadProcessId.restype = wintypes.DWORD
        u.GetWindowTextLengthW.argtypes = [wintypes.HWND]
        u.GetWindowTextLengthW.restype = ctypes.c_int
        u.GetWindowTextW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]
        u.GetWindowTextW.restype = ctypes.c_int
        u.IsWindowVisible.argtypes = [wintypes.HWND]
        u.IsWindowVisible.restype = wintypes.BOOL
        u.IsWindow.argtypes = [wintypes.HWND]
        u.IsWindow.restype = wintypes.BOOL
        u.SendMessageTimeoutW.argtypes = [
            wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM,
            wintypes.UINT, wintypes.UINT, ctypes.POINTER(ctypes.c_size_t),
        ]
        u.SendMessageTimeoutW.restype = ctypes.c_ssize_t
        u.SendMessageW.argtypes = [wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM]
        u.SendMessageW.restype = ctypes.c_ssize_t
        u.LoadImageW.argtypes = [
            wintypes.HINSTANCE, wintypes.LPCWSTR, wintypes.UINT,
            ctypes.c_int, ctypes.c_int, wintypes.UINT,
        ]
        u.LoadImageW.restype = wintypes.HANDLE
        u.FindWindowW.argtypes = [wintypes.LPCWSTR, wintypes.LPCWSTR]
        u.FindWindowW.restype = wintypes.HWND
        u.ShowWindow.argtypes = [wintypes.HWND, ctypes.c_int]
        u.ShowWindow.restype = wintypes.BOOL
        u.SetForegroundWindow.argtypes = [wintypes.HWND]
        u.SetForegroundWindow.restype = wintypes.BOOL
        u.DestroyIcon.argtypes = [wintypes.HICON]
        u.DestroyIcon.restype = wintypes.BOOL
        u.GetSystemMetrics.argtypes = [ctypes.c_int]
        u.GetSystemMetrics.restype = ctypes.c_int
        _U32 = u
        return _U32


def _win_shell32():
    global _S32
    if _S32 is not None:
        return _S32
    with _win_lock:
        if _S32 is not None:
            return _S32
        import ctypes
        from ctypes import wintypes
        s = ctypes.WinDLL('shell32')
        s.SHChangeNotify.argtypes = [wintypes.LONG, wintypes.UINT, ctypes.c_void_p, ctypes.c_void_p]
        s.SHChangeNotify.restype = None
        s.SetCurrentProcessExplicitAppUserModelID.argtypes = [wintypes.LPCWSTR]
        s.SetCurrentProcessExplicitAppUserModelID.restype = ctypes.c_long
        _S32 = s
        return _S32


def _win_kernel32():
    global _K32
    if _K32 is not None:
        return _K32
    with _win_lock:
        if _K32 is not None:
            return _K32
        import ctypes
        from ctypes import wintypes
        k = ctypes.WinDLL('kernel32', use_last_error=True)
        k.GetCurrentProcess.argtypes = []
        k.GetCurrentProcess.restype = wintypes.HANDLE
        k.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
        k.OpenProcess.restype = wintypes.HANDLE
        k.GetProcessTimes.argtypes = [
            wintypes.HANDLE,
            ctypes.POINTER(wintypes.FILETIME),
            ctypes.POINTER(wintypes.FILETIME),
            ctypes.POINTER(wintypes.FILETIME),
            ctypes.POINTER(wintypes.FILETIME),
        ]
        k.GetProcessTimes.restype = wintypes.BOOL
        k.CloseHandle.argtypes = [wintypes.HANDLE]
        k.CloseHandle.restype = wintypes.BOOL
        _K32 = k
        return _K32


def _proc_ctime(pid=None):
    """Возвращает 64-битное время создания процесса Windows (FILETIME) для защиты от переиспользования PID."""
    if os.name != 'nt':
        return 0
    try:
        import ctypes
        from ctypes import wintypes
        k = _win_kernel32()
        ct, et, kt, ut = wintypes.FILETIME(), wintypes.FILETIME(), wintypes.FILETIME(), wintypes.FILETIME()
        if pid is None:
            if k.GetProcessTimes(k.GetCurrentProcess(), ctypes.byref(ct), ctypes.byref(et), ctypes.byref(kt), ctypes.byref(ut)):
                return (int(ct.dwHighDateTime) << 32) | int(ct.dwLowDateTime)
            return 0
        h = k.OpenProcess(0x1000, False, int(pid))   # PROCESS_QUERY_LIMITED_INFORMATION
        if not h:
            h = k.OpenProcess(0x0400, False, int(pid))   # PROCESS_QUERY_INFORMATION
        if not h:
            return 0
        try:
            if k.GetProcessTimes(h, ctypes.byref(ct), ctypes.byref(et), ctypes.byref(kt), ctypes.byref(ut)):
                return (int(ct.dwHighDateTime) << 32) | int(ct.dwLowDateTime)
        finally:
            k.CloseHandle(h)
    except Exception:
        pass
    return 0


# Одна копия программы: вторая передаёт ей файл и закрывается.
# Если прошлая копия зависла (белый экран, мёртвый WebView2 или фоновый зомби) либо открывается другая версия —
# старые процессы SpectraLumenZX (и их WebView2) принудительно закрываются, чтобы новое окно всегда открылось чисто.
PORT = 50517
MAGIC = b'SLZX1'
MAGIC2 = b'SLZX2'
INSTANCE_FILE = APPDIR / 'instance.json'
_SRV_SOCK = None
_CLOSING = threading.Event()
_JOB_HANDLE = None
_WIN_REF = None


def _my_exe():
    return os.path.normcase(os.path.abspath(sys.executable if FROZEN else __file__))


def _write_instance():
    try:
        APPDIR.mkdir(parents=True, exist_ok=True)
        INSTANCE_FILE.write_text(json.dumps({
            'pid': os.getpid(), 'ppid': os.getppid(), 'exe': _my_exe(), 'frozen': FROZEN, 'ctime': _proc_ctime()
        }), encoding='utf-8')
    except OSError:
        pass


def _clear_instance():
    try:
        if INSTANCE_FILE.is_file():
            d = json.loads(INSTANCE_FILE.read_text(encoding='utf-8'))
            if d.get('pid') == os.getpid():
                INSTANCE_FILE.unlink(missing_ok=True)
    except Exception:
        pass


def _setup_job_object():
    """Привязываем процесс к Windows Job Object (KILL_ON_JOB_CLOSE):
    при любом завершении SpectraLumenZX.exe ядро Windows мгновенно закрывает все дочерние msedgewebview2.exe."""
    global _JOB_HANDLE
    if os.name != 'nt' or _JOB_HANDLE:
        return
    try:
        import ctypes
        from ctypes import wintypes

        class IO_COUNTERS(ctypes.Structure):
            _fields_ = [(n, ctypes.c_uint64) for n in (
                'ReadOperationCount', 'WriteOperationCount', 'OtherOperationCount',
                'ReadTransferCount', 'WriteTransferCount', 'OtherTransferCount')]

        class JOBOBJECT_BASIC_LIMIT_INFORMATION(ctypes.Structure):
            _fields_ = [
                ('PerProcessUserTimeLimit', ctypes.c_int64),
                ('PerJobUserTimeLimit', ctypes.c_int64),
                ('LimitFlags', wintypes.DWORD),
                ('MinimumWorkingSetSize', ctypes.c_size_t),
                ('MaximumWorkingSetSize', ctypes.c_size_t),
                ('ActiveProcessLimit', wintypes.DWORD),
                ('Affinity', ctypes.c_size_t),
                ('PriorityClass', wintypes.DWORD),
                ('SchedulingClass', wintypes.DWORD),
            ]

        class JOBOBJECT_EXTENDED_LIMIT_INFORMATION(ctypes.Structure):
            _fields_ = [
                ('BasicLimitInformation', JOBOBJECT_BASIC_LIMIT_INFORMATION),
                ('IoInfo', IO_COUNTERS),
                ('ProcessMemoryLimit', ctypes.c_size_t),
                ('JobMemoryLimit', ctypes.c_size_t),
                ('PeakProcessMemoryUsed', ctypes.c_size_t),
                ('PeakJobMemoryUsed', ctypes.c_size_t),
            ]

        k32 = ctypes.windll.kernel32
        k32.CreateJobObjectW.argtypes = [ctypes.c_void_p, wintypes.LPCWSTR]
        k32.CreateJobObjectW.restype = wintypes.HANDLE
        k32.SetInformationJobObject.argtypes = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD]
        k32.SetInformationJobObject.restype = wintypes.BOOL
        k32.AssignProcessToJobObject.argtypes = [wintypes.HANDLE, wintypes.HANDLE]
        k32.AssignProcessToJobObject.restype = wintypes.BOOL
        k32.GetCurrentProcess.restype = wintypes.HANDLE
        k32.CloseHandle.argtypes = [wintypes.HANDLE]

        job = k32.CreateJobObjectW(None, None)
        if not job:
            return
        info = JOBOBJECT_EXTENDED_LIMIT_INFORMATION()
        # KILL_ON_JOB_CLOSE (0x2000) | BREAKAWAY_OK (0x0800): WebView2 закрывается вместе с окном,
        # но внешний скрипт обновления .exe может отцепиться и спокойно перезапустить программу.
        info.BasicLimitInformation.LimitFlags = 0x00002000 | 0x00000800
        if k32.SetInformationJobObject(job, 9, ctypes.byref(info), ctypes.sizeof(info)) and \
           k32.AssignProcessToJobObject(job, k32.GetCurrentProcess()):
            _JOB_HANDLE = job
        else:
            k32.CloseHandle(job)
    except Exception:
        pass


def _find_own_hwnd():
    if os.name != 'nt':
        return None
    try:
        import ctypes
        from ctypes import wintypes
        u = _win_user32()
        my_pid = os.getpid()
        found = [None]

        def cb(hwnd, _):
            pid = wintypes.DWORD(0)
            u.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
            if pid.value == my_pid:
                n = u.GetWindowTextLengthW(hwnd)
                if n > 0:
                    buf = ctypes.create_unicode_buffer(n + 1)
                    u.GetWindowTextW(hwnd, buf, n + 1)
                    if buf.value == 'Spectra Lumen ZX':
                        found[0] = hwnd
                        return False
            return True

        u.EnumWindows(_WNDENUMPROC(cb), 0)
        return found[0]
    except Exception:
        return None


def _is_window_healthy(win):
    """Проверяем, что текущее окно видимо, отвечает Windows и живой WebView2 отвечает JS."""
    if _CLOSING.is_set():
        return False
    hwnd = None
    win_alive = False
    u = None
    if os.name == 'nt':
        try:
            import ctypes
            u = _win_user32()
            hwnd = _find_own_hwnd()
            if not hwnd or not u.IsWindow(hwnd) or not u.IsWindowVisible(hwnd):
                return False
            res = ctypes.c_size_t(0)
            ok = u.SendMessageTimeoutW(hwnd, 0, 0, 0, 0x0002, 2000, ctypes.byref(res))
            if not ok:
                return False
            win_alive = True
        except Exception:
            return False
    ev = threading.Event()
    ok_js = [False]

    def probe():
        try:
            if win.evaluate_js('1') == 1:
                ok_js[0] = True
        except Exception:
            pass
        ev.set()

    threading.Thread(target=probe, daemon=True).start()
    finished = ev.wait(2.0)
    if ok_js[0]:
        return True
    # Если окно Windows живо и ответило на SendMessageTimeoutW, а evaluate_js лишь зависло по таймауту
    # (например, открыт модальный диалог сохранения файла) — считаем копию живой.
    if not finished and win_alive and u is not None and hwnd:
        try:
            return bool(u.IsWindow(hwnd))
        except Exception:
            return True
    return False


def _profile_locked():
    """Проверяем, заблокирован ли профиль WebView2 зависшим процессом."""
    if os.name != 'nt':
        return False
    import ctypes
    from ctypes import wintypes
    k32 = ctypes.WinDLL('kernel32', use_last_error=True)
    k32.CreateFileW.argtypes = [wintypes.LPCWSTR, wintypes.DWORD, wintypes.DWORD, ctypes.c_void_p, wintypes.DWORD, wintypes.DWORD, wintypes.HANDLE]
    k32.CreateFileW.restype = wintypes.HANDLE
    k32.CloseHandle.argtypes = [wintypes.HANDLE]
    INVALID = ctypes.c_void_p(-1).value
    for rel in ('EBWebView\\lockfile', 'EBWebView\\Default\\LOCK'):
        p = APPDIR / rel
        if not p.is_file():
            continue
        h = k32.CreateFileW(str(p), 0xC0000000, 0, None, 3, 0x80, None)   # GENERIC_READ|WRITE, share=0, OPEN_EXISTING
        if h == INVALID:
            if ctypes.get_last_error() == 32:   # ERROR_SHARING_VIOLATION
                return True
        else:
            k32.CloseHandle(h)
    return False


def cleanup_stale_instances():
    """Закрывает зависшие/старые процессы SpectraLumenZX и их дочерние WebView2, не трогая текущий запуск и его загрузчик."""
    if os.name != 'nt':
        return
    try:
        import ctypes, time
        from ctypes import wintypes

        class PROCESSENTRY32W(ctypes.Structure):
            _fields_ = [
                ('dwSize', wintypes.DWORD),
                ('cntUsage', wintypes.DWORD),
                ('th32ProcessID', wintypes.DWORD),
                ('th32DefaultHeapID', ctypes.c_size_t),
                ('th32ModuleID', wintypes.DWORD),
                ('cntThreads', wintypes.DWORD),
                ('th32ParentProcessID', wintypes.DWORD),
                ('pcPriClassBase', wintypes.LONG),
                ('dwFlags', wintypes.DWORD),
                ('szExeFile', wintypes.WCHAR * 260),
            ]

        k32 = ctypes.windll.kernel32
        k32.CreateToolhelp32Snapshot.argtypes = [wintypes.DWORD, wintypes.DWORD]
        k32.CreateToolhelp32Snapshot.restype = wintypes.HANDLE
        k32.Process32FirstW.argtypes = [wintypes.HANDLE, ctypes.POINTER(PROCESSENTRY32W)]
        k32.Process32FirstW.restype = wintypes.BOOL
        k32.Process32NextW.argtypes = [wintypes.HANDLE, ctypes.POINTER(PROCESSENTRY32W)]
        k32.Process32NextW.restype = wintypes.BOOL
        k32.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
        k32.OpenProcess.restype = wintypes.HANDLE
        k32.TerminateProcess.argtypes = [wintypes.HANDLE, wintypes.UINT]
        k32.TerminateProcess.restype = wintypes.BOOL
        k32.WaitForSingleObject.argtypes = [wintypes.HANDLE, wintypes.DWORD]
        k32.WaitForSingleObject.restype = wintypes.DWORD
        k32.CloseHandle.argtypes = [wintypes.HANDLE]

        snap = k32.CreateToolhelp32Snapshot(0x00000002, 0)
        if not snap or snap == ctypes.c_void_p(-1).value:
            return
        procs = {}
        children = {}
        try:
            pe = PROCESSENTRY32W()
            pe.dwSize = ctypes.sizeof(PROCESSENTRY32W)
            if k32.Process32FirstW(snap, ctypes.byref(pe)):
                while True:
                    pid = int(pe.th32ProcessID)
                    ppid = int(pe.th32ParentProcessID)
                    name = (pe.szExeFile or '').lower()
                    procs[pid] = (ppid, name)
                    children.setdefault(ppid, []).append(pid)
                    if not k32.Process32NextW(snap, ctypes.byref(pe)):
                        break
        finally:
            k32.CloseHandle(snap)

        my_pid = os.getpid()
        keep = {my_pid}
        cur = my_pid
        for _ in range(4):
            info = procs.get(cur)
            if not info:
                break
            ppid = info[0]
            if not ppid or ppid in keep:
                break
            pinfo = procs.get(ppid)
            pname = pinfo[1] if pinfo else ''
            # Защищаем наш собственный загрузчик PyInstaller (--onefile) или родительский python (--child)
            if cur == my_pid or 'spectralumen' in pname or pname in ('python.exe', 'pythonw.exe'):
                keep.add(ppid)
                cur = ppid
            else:
                break

        target_names = {'spectralumenzx.exe'}
        if FROZEN:
            target_names.add(os.path.basename(sys.executable).lower())
        rec_pid = None
        rec_ctime = 0
        try:
            if INSTANCE_FILE.is_file():
                d = json.loads(INSTANCE_FILE.read_text(encoding='utf-8'))
                rec_pid = int(d.get('pid') or 0)
                rec_ctime = int(d.get('ctime') or 0)
        except Exception:
            pass

        roots = []
        for pid, (_, name) in procs.items():
            if pid in keep:
                continue
            pid_match = False
            if pid == rec_pid and ('spectralumen' in name or name in ('python.exe', 'pythonw.exe')):
                if rec_ctime:
                    actual_ctime = _proc_ctime(pid)
                    pid_match = bool(actual_ctime and actual_ctime == rec_ctime)
                else:
                    pid_match = True
            if name in target_names or pid_match:
                roots.append(pid)

        # Собираем всё дерево потомков (включая msedgewebview2.exe) — сначала потомки, потом корни
        ordered = []
        seen = set(keep)

        def collect(pid):
            if pid in seen:
                return
            seen.add(pid)
            for ch in children.get(pid, ()):
                collect(ch)
            ordered.append(pid)

        for r in roots:
            collect(r)

        handles = []
        for pid in ordered:
            h = k32.OpenProcess(0x0001 | 0x00100000, False, pid)   # PROCESS_TERMINATE | SYNCHRONIZE
            if h:
                k32.TerminateProcess(h, 1)
                handles.append(h)
        if handles:
            deadline = time.monotonic() + 2.0
            for h in handles:
                rem = max(0, int((deadline - time.monotonic()) * 1000))
                if rem:
                    k32.WaitForSingleObject(h, rem)
                k32.CloseHandle(h)

        # Редкий случай: старая версия без Job Object оставила осиротевший msedgewebview2.exe на нашем профиле
        if _profile_locked():
            ps = (
                "Get-CimInstance Win32_Process -Filter \"Name='msedgewebview2.exe'\" "
                "| Where-Object { $_.CommandLine -like '*SpectraLumenZX*' } "
                "| ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"
            )
            try:
                subprocess.run(['powershell', '-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', ps],
                               creationflags=0x08000000, timeout=4, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            except Exception:
                pass
            for _ in range(15):
                if not _profile_locked():
                    break
                time.sleep(0.1)
    except Exception:
        log('cleanup_stale_instances:\n' + traceback.format_exc())


def send_to_running(path):
    """Передать файл/запрос уже запущенной здоровой копии. True — живая копия приняла запрос, можно выходить."""
    try:
        c = socket.create_connection(('127.0.0.1', PORT), 0.5)
        c.settimeout(1.2)
        payload = json.dumps({'path': path or '', 'exe': _my_exe()}).encode('utf-8')
        c.sendall(MAGIC2 + b'\n' + payload)
        c.shutdown(socket.SHUT_WR)
        ok = c.recv(16).startswith(b'OK')
        c.close()
        return ok
    except Exception:
        return False


def raise_window():
    if os.name != 'nt':
        return
    try:
        u = _win_user32()
        h = _find_own_hwnd()
        if not h:
            h = u.FindWindowW(None, 'Spectra Lumen ZX')
        if h:
            u.ShowWindow(h, 9)          # SW_RESTORE
            u.SetForegroundWindow(h)
    except Exception:
        pass


def _stop_ipc():
    global _SRV_SOCK
    _CLOSING.set()
    s, _SRV_SOCK = _SRV_SOCK, None
    if s:
        try:
            s.close()
        except Exception:
            pass


def serve(win):
    """Слушать запросы от других копий: получили путь — открываем файл в этом окне."""
    global _SRV_SOCK
    try:
        srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)   # без SO_REUSEADDR: порт занят = копия уже есть
        srv.bind(('127.0.0.1', PORT))
        srv.listen(4)
        _SRV_SOCK = srv
    except OSError:
        return

    def loop():
        while not _CLOSING.is_set():
            c = None
            try:
                c, _ = srv.accept()
                c.settimeout(2)
                data = b''
                while len(data) < 65536:
                    ch = c.recv(min(65536 - len(data), 16384))
                    if not ch:
                        break
                    data += ch
                if _CLOSING.is_set():
                    c.sendall(b'NO')
                    continue
                p, other_exe = '', ''
                if data.startswith(MAGIC2):
                    try:
                        req = json.loads(data[len(MAGIC2) + 1:].decode('utf-8', 'ignore'))
                        p = (req.get('path') or '').strip()
                        other_exe = (req.get('exe') or '').strip()
                    except Exception:
                        c.sendall(b'NO')
                        continue
                elif data.startswith(MAGIC):
                    p = data[len(MAGIC) + 1:].decode('utf-8', 'ignore').strip()
                else:
                    continue
                # Если открывается другая версия (другой exe) без файла — уступаем ей место
                if other_exe and not p and other_exe != _my_exe():
                    c.sendall(b'OLD')
                    continue
                if not _is_window_healthy(win):
                    c.sendall(b'NO')
                    continue
                c.sendall(b'OK')
                if p and os.path.isfile(p) and not _CLOSING.is_set():
                    try:
                        with open(p, 'rb') as f:
                            b = base64.b64encode(f.read()).decode('ascii')
                        if not _CLOSING.is_set():
                            win.evaluate_js('window.__openFile(%s,%s)' % (json.dumps(os.path.basename(p)), json.dumps(b)))
                    except Exception:
                        pass
                if not _CLOSING.is_set():
                    raise_window()
            except OSError:
                if _CLOSING.is_set():
                    break
            except Exception:
                pass
            finally:
                try:
                    if c:
                        c.close()
                except Exception:
                    pass

    threading.Thread(target=loop, daemon=True).start()


def window_size():
    sw, sh = 1920, 1080
    try:
        if os.name == 'nt':
            u = _win_user32()
            sw, sh = u.GetSystemMetrics(0), u.GetSystemMetrics(1)
    except Exception:
        pass
    h = max(MIN_H, int(sh * 0.74))
    w = max(MIN_W, int((h - 96) * 4 / 3) + 28)      # 46 заголовок + 40 низ + поля; экран 4:3
    return min(w, sw - 40), h


def have_webview():
    import importlib.util
    return importlib.util.find_spec('webview') is not None


def install_webview():
    print('Первый запуск: ставлю pywebview (нужен интернет, около минуты)...')
    try:
        subprocess.check_call([sys.executable, '-m', 'pip', 'install', '--user', '--disable-pip-version-check', 'pywebview'])
        import importlib, site
        importlib.invalidate_caches()
        us = site.getusersitepackages()
        if us not in sys.path:
            sys.path.append(us)
        return have_webview()
    except Exception as e:
        print('Не получилось поставить pywebview:', e)
        return False


def set_icon():
    """Иконка окна и панели задач (Windows). В ZX.exe иконка уже вшита, но так она ставится и при запуске через Python."""
    if os.name != 'nt':
        return
    try:
        u = _win_user32()
        ico = (pathlib.Path(getattr(sys, '_MEIPASS', HERE)) if FROZEN else HERE) / 'ZX.ico'
        if not ico.is_file():
            return
        big = u.LoadImageW(None, str(ico), 1, 48, 48, 0x10)
        small = u.LoadImageW(None, str(ico), 1, 16, 16, 0x10)
        applied = False
        try:
            for _ in range(50):
                if _CLOSING.is_set():
                    break
                hwnd = _find_own_hwnd() or u.FindWindowW(None, 'Spectra Lumen ZX')
                if hwnd:
                    if big:
                        u.SendMessageW(hwnd, 0x80, 1, big)
                    if small:
                        u.SendMessageW(hwnd, 0x80, 0, small)
                    applied = True
                    return
                time.sleep(0.1)
        finally:
            if not applied:
                if big:
                    try:
                        u.DestroyIcon(big)
                    except Exception:
                        pass
                if small:
                    try:
                        u.DestroyIcon(small)
                    except Exception:
                        pass
    except Exception:
        log(traceback.format_exc())


def _final_cleanup():
    """Быстрая гарантированная очистка при выходе (без зависания на UPnP или .NET/WebView2)."""
    global _cleaned
    with _cleanup_lock:
        if _cleaned:
            return
        _cleaned = True
    _stop_ipc()
    _clear_instance()
    # Закрываем проброс порта на роутере и EOS-лобби не дольше 1.5 с, чтобы закрытие окна никогда не подвисало
    t1 = threading.Thread(target=lambda: NETHOST.stop(), daemon=True)
    t2 = threading.Thread(target=lambda: EOSHOST.shutdown(), daemon=True)
    t1.start(); t2.start()
    t1.join(1.5); t2.join(1.5)
    with _cat_lock:
        cat_ref = CAT
    if cat_ref is not None:
        try:
            cat_ref.close()
        except Exception:
            pass
    fault_log(False)
    if _TMP_CAT:
        shutil.rmtree(str(_TMP_CAT), ignore_errors=True)


def run_webview():
    global _WIN_REF
    import webview
    _setup_job_object()
    _write_instance()
    try:
        if os.name == 'nt':
            _win_shell32().SetCurrentProcessExplicitAppUserModelID('SpectraLumen.ZX')   # своя кнопка на панели задач, не «Python»
    except Exception:
        pass
    frameless = '--frame' not in FLAGS
    state = {'max': False}

    class Api:
        def info(self):
            f = None
            if ARGS and os.path.isfile(ARGS[0]):
                with open(ARGS[0], 'rb') as fh:
                    f = {'name': os.path.basename(ARGS[0]), 'data': base64.b64encode(fh.read()).decode('ascii')}
            return {'frameless': frameless, 'file': f, 'version': ACTIVE_VER, 'exe_version': EXE_VER}

        def close(self):
            win.destroy()

        def minimize(self):
            win.minimize()

        def maximize(self):
            win.maximize()
            state['max'] = True

        def assoc(self, action):
            return assoc_do(action)

        def restore_default(self):
            """Вернуть окно к размеру, с которым программа открылась, по центру экрана."""
            try:
                win.restore()
            except Exception:
                pass
            w, h = window_size()
            win.resize(w, h)
            try:
                if os.name == 'nt':
                    u = _win_user32()
                    sw = u.GetSystemMetrics(0)
                    sh = u.GetSystemMetrics(1)
                    win.move(max(0, (sw - w) // 2), max(0, (sh - h) // 3))
            except Exception:
                pass
            state['max'] = False

        def fullscreen(self):
            win.toggle_fullscreen()

        # ---- каталог игр (загрузка из интернета по кускам) ----
        def _cat(self):
            global CAT
            with _cat_lock:
                if CAT is None:
                    CAT = catalog.Catalog(str(cat_dir()))
                return CAT

        def _cat_do(self, req, job=None):
            what, a, b, c = req.get('w'), req.get('a'), req.get('b'), req.get('c')
            k = self._cat()
            if what == 'open':
                return k.open()
            if what == 'games':
                return k.games(a, bool(b))
            if what == 'icons':
                return k.icons(a, int(b or 0), int(c or 60), bool(req.get('d')))
            if what == 'icons2':                # картинки по номерам, отдаются в окно по одной, по мере прихода
                def emit(key, png):
                    with job['lk']:
                        job['part'].append([key, base64.b64encode(png).decode('ascii') if png else None])
                return k.icons_at(a, list(b or []), bool(req.get('d')), emit)
            if what == 'prefetch':
                return k.prefetch()
            if what == 'game':
                return k.game(a, b)
            if what == 'all_index':
                return k.all_index()
            if what == 'all_game':
                return k.all_game(a, b, c, req.get('d'))
            if what == 'info':
                return k.cache_info()
            if what == 'clear':
                return k.cache_clear()
            return {'ok': False, 'text': 'неизвестный запрос'}

        def cat_save(self, name, data_b64):
            """Сохранить скачанный файл игры из каталога через системный диалог Windows."""
            try:
                fname = os.path.basename(str(name or 'game.zip'))
                raw = base64.b64decode(data_b64)
                dlg_type = webview.FileDialog.SAVE if hasattr(webview, 'FileDialog') else webview.SAVE_DIALOG
                ext = os.path.splitext(fname)[1].lower().lstrip('.')
                ftypes = (f'{ext.upper()} file (*.{ext})', 'All files (*.*)') if ext else ('All files (*.*)',)
                res = win.create_file_dialog(dlg_type, save_filename=fname, file_types=ftypes)
                if not res:
                    return {'ok': False, 'cancel': True}
                dst = res[0] if isinstance(res, (list, tuple)) else str(res)
                with open(dst, 'wb') as f:
                    f.write(raw)
                return {'ok': True, 'path': dst}
            except Exception as e:
                log(traceback.format_exc())
                return {'ok': False, 'text': str(e) or e.__class__.__name__}

        def cat(self, req):
            # Долгая работа уходит в отдельный поток, окно не замирает.
            # Страница спрашивает 'poll' и показывает, сколько уже скачано.
            global JOB_N
            req = req or {}
            try:
                if req.get('w') == 'poll':
                    jid = req.get('a')
                    with _jobs_lock:
                        j = JOBS.get(jid)
                    if not j:
                        return {'ok': False, 'text': 'задание потеряно'}
                    with j['lk']:
                        part, j['part'] = j['part'], []
                        done = j['done']
                        res = j['r']
                    if done:
                        with _jobs_lock:
                            JOBS.pop(jid, None)
                        return {'done': True, 'r': res, 'part': part}
                    with _cat_lock:
                        cat_ref = CAT
                    p = cat_ref.prog if cat_ref else None
                    return {'done': False, 'prog': p, 'part': part}

                now = time.monotonic()
                with _jobs_lock:
                    stale = []
                    for k, vj in JOBS.items():
                        with vj['lk']:
                            if vj['done'] and vj['ts'] and now - vj['ts'] > 60.0:
                                stale.append(k)
                    for k in stale:
                        JOBS.pop(k, None)
                    JOB_N += 1
                    jid = 'j%d' % JOB_N
                    job = {'done': False, 'r': None, 'part': [], 'ts': 0.0, 'lk': threading.Lock()}
                    JOBS[jid] = job

                def work():
                    try:
                        res = self._cat_do(req, job)
                    except Exception as e:
                        log(traceback.format_exc())
                        res = {'ok': False, 'text': str(e) or e.__class__.__name__}
                    with job['lk']:
                        job['r'] = res
                        job['done'] = True
                        job['ts'] = time.monotonic()

                threading.Thread(target=work, daemon=True).start()
                return {'job': jid}
            except Exception as e:
                log(traceback.format_exc())
                return {'ok': False, 'text': str(e) or e.__class__.__name__}

        # ---- сетевая игра «По IP» и Epic Online Services ----
        def net(self, req):
            req = req or {}
            w = req.get('w')
            try:
                if w == 'host':
                    return NETHOST.start(req.get('port') or netrelay.PORT)
                if w == 'stop':
                    return NETHOST.stop()
                if w == 'eos_start':
                    return EOSHOST.start()
                if w == 'eos_stop':
                    return EOSHOST.stop_room()
                if w == 'eos_info':
                    return EOSHOST.info()
                return NETHOST.info()
            except Exception as e:
                log(traceback.format_exc())
                return {'ok': False, 'text': str(e) or e.__class__.__name__}

        def resize(self, w, h, d):
            from webview.window import FixPoint
            fix = (FixPoint.EAST if 'w' in d else FixPoint.WEST) | (FixPoint.SOUTH if 'n' in d else FixPoint.NORTH)
            win.resize(max(MIN_W, int(w)), max(MIN_H, int(h)), fix)

        # ---- журнал сбоев: страница присылает свои ошибки и сетевые беды ----
        def crash(self, text):
            crash('Страница', str(text)[:8000])
            return True

        # ---- автообновление без перезапуска ----
        def update_check(self, cur_ver=None):
            try:
                return updater.check(cur_ver or ACTIVE_VER, EXE_VER, APPDIR)
            except Exception as e:
                log('update_check:\n' + traceback.format_exc())
                return {'ok': False, 'text': str(e) or e.__class__.__name__}

        def update_apply(self):
            global PAGE, ACTIVE_VER
            try:
                res = updater.apply_hot(
                    BASE_PAGE, PAGE, APPDIR, EXE_VER,
                    frozen=FROZEN, exe_path=sys.executable if FROZEN else None
                )
                if res.get('ok'):
                    if res.get('mode') == 'hot' and res.get('uri'):
                        PAGE = pathlib.Path(res['path'])
                        ACTIVE_VER = res['version']
                        uri = res['uri']
                        def _reload():
                            if _CLOSING.is_set():
                                return
                            try:
                                # Заменяем текущую запись истории, а не добавляем новую — чтобы кнопка «Назад» не откатывала версию
                                win.evaluate_js('location.replace(' + json.dumps(uri) + ')')
                            except Exception:
                                if _CLOSING.is_set():
                                    return
                                try:
                                    win.load_url(uri)
                                except Exception:
                                    log('update reload:\n' + traceback.format_exc())
                        t = threading.Timer(0.15, _reload)
                        t.daemon = True
                        t.start()
                    elif res.get('mode') == 'exe':
                        def _destroy():
                            if _CLOSING.is_set():
                                return
                            try:
                                win.destroy()
                            except Exception:
                                pass
                        t = threading.Timer(0.3, _destroy)
                        t.daemon = True
                        t.start()
                return res
            except Exception as e:
                log('update_apply:\n' + traceback.format_exc())
                return {'ok': False, 'text': str(e) or e.__class__.__name__}

        # ---- отправка баг-репортов и пожеланий на GitHub через Worker ----
        def feedback(self, req):
            req = req or {}
            try:
                tail = ''
                if req.get('attach_log') and CRASH.is_file():
                    try:
                        txt = CRASH.read_text(encoding='utf-8', errors='replace')
                        tail = txt[-2500:]
                    except OSError:
                        pass
                return updater.send_feedback(
                    kind=req.get('type') or 'bug',
                    text=req.get('text') or '',
                    author=req.get('author') or '',
                    version=req.get('version') or ACTIVE_VER,
                    game=req.get('game') or '',
                    crash_log=tail,
                    feedback_url=req.get('url') or '',
                    here=HERE,
                    appdir=APPDIR,
                )
            except Exception as e:
                log('feedback:\n' + traceback.format_exc())
                return {'ok': False, 'text': str(e) or e.__class__.__name__}

        # ---- галочки Advanced Settings: кэш каталога и журнал сбоев ----
        def set_opts(self, o):
            global CAT
            o = o or {}
            was = dict(OPTS)
            for k in OPTS:
                if k in o:
                    OPTS[k] = bool(o[k])
            if OPTS != was:
                save_opts()
                if OPTS['cache'] != was['cache']:
                    with _cat_lock:
                        old_cat = CAT
                        CAT = None                     # каталог откроется заново в нужной папке
                    if old_cat is not None:
                        try:
                            old_cat.close()
                        except Exception:
                            pass
                fault_log(OPTS['crash'])
            return dict(OPTS)

    # Процесс WebView2 упал или завис — пишем в crash.log; упала страница — перезагружаем окно, а не оставляем белым.
    hooked = {'on': False, 'reloads': 0}

    def watch_webview():
        """Вызывается после загрузки страницы (в своём потоке) — подписку делаем в потоке окна."""
        if hooked['on'] or os.name != 'nt':
            return
        try:
            from System import Action
            win.native.Invoke(Action(subscribe))
        except Exception:
            crash('WebView2', 'не удалось подписаться на падения:\n' + traceback.format_exc())

    def subscribe():
        if hooked['on']:
            return
        core = win.native.webview.CoreWebView2
        if core is None:
            return
        hooked['on'] = True

        def failed(sender, args):
            try:
                kind = str(args.ProcessFailedKind)
            except Exception:
                kind = '?'
            more = []
            for name in ('Reason', 'ExitCode', 'ProcessDescription'):
                try:
                    more.append('%s=%s' % (name, getattr(args, name)))
                except Exception:
                    pass
            crash('WebView2 упал', kind + ' ' + ' '.join(more))
            if 'RenderProcessExited' in kind and hooked['reloads'] < 3:
                hooked['reloads'] += 1
                try:
                    sender.Reload()
                    crash('WebView2', 'страница перезагружена после падения')
                except Exception:
                    crash('WebView2', 'не удалось перезагрузить страницу:\n' + traceback.format_exc())
        core.ProcessFailed += failed

        try:
            core.Settings.IsSwipeNavigationEnabled = False
        except Exception:
            pass

        def nav_starting(sender, args):
            try:
                from urllib.parse import unquote
                uri = unquote(str(args.Uri or '').split('#', 1)[0].split('?', 1)[0]).lower()
                want = unquote(PAGE.as_uri().split('#', 1)[0].split('?', 1)[0]).lower()
                if uri and want and uri != want:
                    args.Cancel = True
            except Exception:
                pass
        try:
            core.NavigationStarting += nav_starting
        except Exception:
            pass

    try:
        webview.settings['DRAG_REGION_DIRECT_TARGET_ONLY'] = True
    except Exception:
        pass
    w, h = window_size()
    win = webview.create_window('Spectra Lumen ZX', PAGE.as_uri(), js_api=Api(), width=w, height=h, min_size=(MIN_W, MIN_H),
                                frameless=frameless, easy_drag=False, background_color='#05080f')
    _WIN_REF = win

    watchdog_tm = [None]

    def on_closing():
        _stop_ipc()

    def on_closed():
        _stop_ipc()
        # Страховка на случай зависания CLR/WebView2 при закрытии окна: принудительно завершаем процесс через 3.5 с
        if os.name == 'nt':
            def _watchdog():
                _final_cleanup()
                os._exit(0)
            tm = threading.Timer(3.5, _watchdog)
            tm.daemon = True
            watchdog_tm[0] = tm
            tm.start()

    try:
        win.events.loaded += watch_webview
        win.events.closing += on_closing
        win.events.closed += on_closed
    except Exception:
        crash('WebView2', 'нет события loaded/closed:\n' + traceback.format_exc())
    try:
        webview.start(lambda: (serve(win), set_icon()), private_mode=False, storage_path=str(webview_dir()))
    finally:
        if watchdog_tm[0] is not None:
            try:
                watchdog_tm[0].cancel()
            except Exception:
                pass
        _final_cleanup()


def find_browser():
    names = ['msedge', 'chrome', 'google-chrome', 'chromium', 'chromium-browser', 'microsoft-edge']
    for n in names:
        p = shutil.which(n)
        if p:
            return p
    for base in filter(None, [os.environ.get('ProgramFiles(x86)'), os.environ.get('ProgramFiles'), os.environ.get('LocalAppData')]):
        for rel in (r'Microsoft\Edge\Application\msedge.exe', r'Google\Chrome\Application\chrome.exe'):
            p = os.path.join(base, rel)
            if os.path.isfile(p):
                return p
    for p in ('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'):
        if os.path.isfile(p):
            return p
    return None


def run_browser():
    w, h = window_size()
    b = find_browser()
    if b:
        prof = APPDIR / 'browser'
        prof.mkdir(parents=True, exist_ok=True)
        subprocess.Popen([b, '--app=' + PAGE.as_uri(), '--window-size=%d,%d' % (w, h), '--user-data-dir=' + str(prof),
                          '--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required'])
    else:
        webbrowser.open(PAGE.as_uri())


def main():
    if not PAGE.is_file():
        print('Рядом с run.py нет ZX.html')
        return 1
    if '--browser' in FLAGS:
        run_browser()
        return 0
    if '--many' not in FLAGS:                      # уже запущенная живая копия откроет файл сама; зависшую закрываем
        arg = os.path.abspath(ARGS[0]) if ARGS and os.path.isfile(ARGS[0]) else ''
        if send_to_running(arg):
            return 0
        cleanup_stale_instances()
    ok = True if FROZEN else (have_webview() or install_webview())
    if ok and not FROZEN and os.name == 'nt' and '--child' not in FLAGS:
        # дальше без чёрного окна консоли
        pyw = pathlib.Path(sys.executable).with_name('pythonw.exe')
        if pyw.is_file():
            subprocess.Popen([str(pyw), str(HERE / 'run.py'), '--child'] + sys.argv[1:])
            return 0
    crash_hooks()
    if ok:
        try:
            run_webview()
            if os.name == 'nt':
                try:
                    sys.stdout.flush()
                    sys.stderr.flush()
                except Exception:
                    pass
                os._exit(0)   # гарантированный чистый выход без подвисших потоков WebView2/.NET
            return 0
        except Exception:
            log(traceback.format_exc())
            print('Окно pywebview не открылось (подробности в crash.log, если журнал включён) — открываю в браузере.')
    run_browser()
    return 0


if __name__ == '__main__':
    sys.exit(main())
