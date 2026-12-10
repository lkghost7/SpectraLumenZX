# -*- coding: utf-8 -*-
"""Публикация новой версии Spectra Lumen ZX на GitHub в одну команду.
Использование:
  python dev/publish.py 0.69 "Описание изменений"
  python dev/publish.py 0.69 "Описание изменений" --exe      (пересоберёт и зальёт SpectraLumenZX.exe в Release)
  python dev/publish.py 0.69 "Описание изменений" --no-push
"""
import hashlib, json, pathlib, shutil, subprocess, sys

DEV = pathlib.Path(__file__).resolve().parent
ROOT = DEV.parent
sys.path.insert(0, str(DEV))
import build


def run(cmd, check=True):
    print('>', ' '.join(cmd))
    if check:
        subprocess.check_call(cmd, cwd=str(ROOT))
        return 0
    return subprocess.call(cmd, cwd=str(ROOT))


def update_changelog(ver, notes):
    cf = ROOT / 'CHANGELOG.md'
    entry = f'- **v{ver}** — {notes or "Обновление эмулятора"}'
    lines = cf.read_text(encoding='utf-8').splitlines() if cf.is_file() else ['# История обновлений Spectra Lumen ZX', '']
    # Удаляем прежнюю строку этой же версии, если пересобираем
    lines = [l for l in lines if not l.strip().startswith(f'- **v{ver}**')]
    insert_at = next((i for i, l in enumerate(lines) if l.strip().startswith('- **v')), len(lines))
    if insert_at == len(lines) and lines and lines[-1].strip():
        lines.append('')
        insert_at = len(lines)
    lines.insert(insert_at, entry)
    cf.write_text('\n'.join(lines).rstrip() + '\n', encoding='utf-8')


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    flags = {a for a in sys.argv[1:] if a.startswith('--')}
    if not args:
        cur = build.read_ver()
        print(f'Текущая версия: {cur}')
        print('Использование: python dev/publish.py <новая_версия> ["описание изменений"] [--exe] [--no-push]')
        return 1

    ver = args[0].strip()
    notes = args[1].strip() if len(args) > 1 else ''
    (ROOT / 'VERSION').write_text(ver + '\n', encoding='utf-8')
    update_changelog(ver, notes)
    print(f'=== Сборка версии {ver} ===')
    build.build(notes=notes)

    if '--exe' in flags:
        print(f'=== Сборка SpectraLumenZX.exe v{ver} ===')
        run([sys.executable, str(DEV / 'build_exe.py'), '1'])

    exe = ROOT / 'SpectraLumenZX.exe'
    if ('--exe' in flags or '--upload-exe' in flags) and exe.is_file():
        exe_sha = hashlib.sha256(exe.read_bytes()).hexdigest()
        vf = ROOT / 'updates' / 'version.json'
        if vf.is_file():
            m = json.loads(vf.read_text(encoding='utf-8'))
            m['exe_sha256'] = exe_sha
            vf.write_text(json.dumps(m, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
            print(f'exe_sha256 записан в updates/version.json: {exe_sha[:12]}')

    if '--no-push' in flags:
        print('Собрано локально (--no-push).')
        return 0

    if not (ROOT / '.git').exists():
        print('Git-репозиторий ещё не инициализирован. См. GITHUB_SETUP.md')
        return 1

    run(['git', 'add', '-A'])
    st = subprocess.check_output(['git', 'status', '--porcelain'], cwd=str(ROOT), text=True).strip()
    msg = f'v{ver}' + (f': {notes}' if notes else '')
    if st:
        run(['git', 'commit', '-m', msg])

    try:
        run(['git', 'pull', '--rebase', 'origin', 'main'])
    except subprocess.CalledProcessError:
        print('Предупреждение: git pull --rebase не выполнен (возможно, первый push). Продолжаю...')

    run(['git', 'push', '-u', 'origin', 'main'])

    tag = f'v{ver}'
    run(['git', 'tag', '-f', tag, '-m', msg])
    run(['git', 'push', '-f', 'origin', tag])

    gh = shutil.which('gh') or r'C:\Program Files\GitHub CLI\gh.exe'
    exe = ROOT / 'SpectraLumenZX.exe'
    if pathlib.Path(gh).is_file() and exe.is_file() and ('--exe' in flags or '--upload-exe' in flags):
        print(f'=== Загрузка {exe.name} в GitHub Release {tag} ===')
        rc = run([gh, 'release', 'upload', tag, str(exe), '--clobber'], check=False)
        if rc != 0:
            run([gh, 'release', 'create', tag, str(exe), '--title', f'Spectra Lumen ZX {tag}', '--notes', notes or f'Релиз {tag}'], check=False)

    print(f'\nГотово! Версия {ver} опубликована на GitHub (код + тег {tag} + автообновление Update).')
    return 0


if __name__ == '__main__':
    sys.exit(main())
