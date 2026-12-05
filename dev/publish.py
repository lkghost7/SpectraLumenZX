# -*- coding: utf-8 -*-
"""Публикация новой версии Spectra Lumen ZX на GitHub в одну команду.
Использование:
  python dev/publish.py 0.64 "Описание изменений"
  python dev/publish.py 0.64 "Описание изменений" --no-push
"""
import pathlib, subprocess, sys

DEV = pathlib.Path(__file__).resolve().parent
ROOT = DEV.parent
sys.path.insert(0, str(DEV))
import build


def run(cmd):
    print('>', ' '.join(cmd))
    subprocess.check_call(cmd, cwd=str(ROOT))


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    flags = {a for a in sys.argv[1:] if a.startswith('--')}
    if not args:
        cur = build.read_ver()
        print(f'Текущая версия: {cur}')
        print('Использование: python dev/publish.py <новая_версия> ["описание изменений"] [--no-push]')
        return 1

    ver = args[0].strip()
    notes = args[1].strip() if len(args) > 1 else ''
    (ROOT / 'VERSION').write_text(ver + '\n', encoding='utf-8')
    print(f'=== Сборка версии {ver} ===')
    build.build(notes=notes)

    if '--no-push' in flags:
        print('Собрано локально (--no-push).')
        return 0

    if not (ROOT / '.git').exists():
        print('Git-репозиторий ещё не инициализирован. См. GITHUB_SETUP.md')
        return 1

    # Подтягиваем свежие баги/пожелания из GitHub перед отправкой новой версии
    try:
        run(['git', 'pull', '--rebase', 'origin', 'main'])
    except subprocess.CalledProcessError:
        print('Предупреждение: git pull --rebase не выполнен (возможно, первый push). Продолжаю...')

    run(['git', 'add', '-A'])
    st = subprocess.check_output(['git', 'status', '--porcelain'], cwd=str(ROOT), text=True).strip()
    if not st:
        print('Нет изменений для коммита.')
        return 0

    msg = f'v{ver}' + (f': {notes}' if notes else '')
    run(['git', 'commit', '-m', msg])
    run(['git', 'push', '-u', 'origin', 'main'])
    print(f'\nГотово! Версия {ver} опубликована на GitHub — у пользователей загорится плашка Update.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
