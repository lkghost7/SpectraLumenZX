# -*- coding: utf-8 -*-
"""Упаковка папки с играми в архивы разделов для каталога Spectra Lumen ZX.

    python pack_games.py G:\\GamesZX  [папка_для_архивов]

Из каждой папки-раздела (Translate, Russian, A, B ... ) делается <Раздел>.zip:
  icons.pack   — все иконки раздела одним куском (без сжатия, png и так сжаты)
  <игра>.scl   — игры по одной, сжатые
Раздел больше лимита режется на части: <Раздел>.01.zip, <Раздел>.02.zip ...
Рядом кладётся catalog.json со списком разделов и частей.

Программа скачивает из этих архивов только нужные куски, целиком их не качает.
"""
import io
import json
import os
import pathlib
import sys
import zipfile

GAME_EXT = {'.scl', '.trd', '.tap', '.tzx', '.z80', '.sna', '.szx', '.slt', '.sp', '.fdi', '.udi', '.csw'}
PART_LIMIT = 95 * 1024 * 1024          # предел GitHub и GitLab — 100 МБ на файл
ORDER = ['Russian', 'Demo', 'Translate', 'Remix', '123'] + [chr(c) for c in range(ord('A'), ord('Z') + 1)]


def icons_pack(icon_dir):
    """Все иконки раздела в один zip без сжатия."""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_STORED) as z:
        for p in sorted(icon_dir.iterdir()):
            if p.is_file() and p.suffix.lower() in ('.png', '.jpg', '.jpeg', '.webp', '.gif'):
                z.write(p, p.name)
    return buf.getvalue()


def pack_section(name, folder, out_dir):
    games = sorted((p for p in folder.iterdir() if p.is_file() and p.suffix.lower() in GAME_EXT),
                   key=lambda p: p.name.lower())
    if not games:
        return None
    icon_dir = folder / 'icons'
    pack = icons_pack(icon_dir) if icon_dir.is_dir() else b''

    parts, cur, size = [], [], 0
    for g in games:                      # режем на части по предполагаемому размеру
        s = g.stat().st_size // 2 + 200   # scl жмётся примерно вдвое
        if cur and size + s > PART_LIMIT:
            parts.append(cur); cur, size = [], 0
        cur.append(g); size += s
    if cur:
        parts.append(cur)

    made = []
    for i, chunk in enumerate(parts, 1):
        fn = ('%s.zip' % name) if len(parts) == 1 else ('%s.%02d.zip' % (name, i))
        path = out_dir / fn
        with zipfile.ZipFile(path, 'w') as z:
            if i == 1 and pack:
                z.writestr(zipfile.ZipInfo('icons.pack'), pack, zipfile.ZIP_STORED)
            for g in chunk:
                z.write(g, g.name, zipfile.ZIP_DEFLATED, compresslevel=9)
        made.append({'file': fn, 'games': len(chunk), 'bytes': path.stat().st_size})
        print('  %-22s %5d игр  %7.1f МБ' % (fn, len(chunk), path.stat().st_size / 1048576))
    return {'name': name, 'games': len(games), 'icons': 1 if pack else 0, 'parts': made}


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return 1
    root = pathlib.Path(sys.argv[1])
    out = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else root.parent / 'GamesZX_packed'
    if not root.is_dir():
        print('Нет папки', root)
        return 1
    out.mkdir(parents=True, exist_ok=True)
    have = {p.name.lower(): p for p in root.iterdir() if p.is_dir()}
    names = [n for n in ORDER if n.lower() in have] + sorted(n for n in have if n.lower() not in [o.lower() for o in ORDER])
    cat = []
    for n in names:
        folder = have[n.lower()]
        print(folder.name + ':')
        s = pack_section(folder.name, folder, out)
        if s:
            cat.append(s)
        else:
            print('  пусто')
    (out / 'catalog.json').write_text(json.dumps({'v': 1, 'sections': cat}, ensure_ascii=False), encoding='utf-8')
    tot = sum(p['bytes'] for s in cat for p in s['parts'])
    print('\nГотово: %d разделов, %d игр, %.1f МБ → %s' % (len(cat), sum(s['games'] for s in cat), tot / 1048576, out))
    return 0


if __name__ == '__main__':
    sys.exit(main())
