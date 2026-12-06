# -*- coding: utf-8 -*-
"""Сборка архивов и индексов для выноса сетевых и Plus-игр в сеть:
  - netpacks/NetGamesZX.zip     -> загружается на GitHub Releases (v3) в репозиторий игр
  - netpacks/PlusGamesZX.zip    -> загружается туда же (v3)
  - updates/netindex.json.gz    -> компактный индекс смещений + хэшей для HTTP Range
  - updates/plusindex.json.gz   -> компактный индекс смещений + хэшей для Plus-игр

Как добавлять/править игры позже:
  1. Правь dev/src/netgames.js, dev/src/netready.js или dev/plus/* как раньше.
  2. Запусти:  python dev/build_netpacks.py
  3. Залей обновлённые NetGamesZX.zip / PlusGamesZX.zip в GitHub Release v3 (zx-games),
     а updates/netindex.json.gz и updates/plusindex.json.gz — в основной репозиторий.
     Кэш у игроков сам обновит изменённые игры по их sha8.
"""
import gzip, hashlib, json, pathlib, re, struct, sys, zipfile, zlib

S = pathlib.Path(__file__).resolve().parent
ROOT = S.parent
PACK_DIR = ROOT / 'netpacks'
UPD_DIR = ROOT / 'updates'

DEFAULT_NET_URL = 'https://github.com/lkghost888-a11y/zx-games/releases/download/v3/NetGamesZX.zip'
DEFAULT_PLUS_URL = 'https://github.com/lkghost888-a11y/zx-games/releases/download/v3/PlusGamesZX.zip'


def _verify_zip_entry(zip_bytes, off, csz, expected_bytes):
    hdr = zip_bytes[off:off + 30]
    assert hdr[:4] == b'PK\x03\x04', f'bad local header at {off}'
    meth = struct.unpack('<H', hdr[8:10])[0]
    fn, ex = struct.unpack('<HH', hdr[26:30])
    comp = zip_bytes[off + 30 + fn + ex:off + 30 + fn + ex + csz]
    assert len(comp) == csz, f'short read at {off}: {len(comp)} != {csz}'
    raw = zlib.decompress(comp, -15) if meth == 8 else comp
    assert raw == expected_bytes, f'payload mismatch at {off}'


def build_net_pack(url=DEFAULT_NET_URL):
    ng_txt = (S / 'src' / 'netgames.js').read_text(encoding='utf-8')
    nr_txt = (S / 'src' / 'netready.js').read_text(encoding='utf-8')
    ng = json.loads(re.search(r'\[.*\]', ng_txt, re.S).group(0))
    nr = json.loads(re.search(r'\{.*\}', nr_txt, re.S).group(0))

    PACK_DIR.mkdir(exist_ok=True)
    UPD_DIR.mkdir(exist_ok=True)
    zip_path = PACK_DIR / 'NetGamesZX.zip'
    idx_path = UPD_DIR / 'netindex.json.gz'

    payloads = {}
    with zipfile.ZipFile(zip_path, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for g in sorted(ng, key=lambda x: x['id']):
            gid = g['id']
            obj = {'d': g['d']}
            if gid in nr:
                obj['r'] = nr[gid]
            if (gid + '_3p') in nr:
                obj['r3'] = nr[gid + '_3p']
            raw = json.dumps(obj, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
            zi = zipfile.ZipInfo(f'net/{gid}.json', date_time=(2026, 1, 1, 0, 0, 0))
            zi.compress_type = zipfile.ZIP_DEFLATED
            zf.writestr(zi, raw, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
            payloads[gid] = raw

    zip_bytes = zip_path.read_bytes()
    games_idx = {}
    with zipfile.ZipFile(zip_path, 'r') as zf:
        for zi in zf.infolist():
            gid = zi.filename.rsplit('/', 1)[-1].removesuffix('.json')
            raw = payloads[gid]
            sha = hashlib.sha256(raw).hexdigest()[:8]
            _verify_zip_entry(zip_bytes, zi.header_offset, zi.compress_size, raw)
            games_idx[gid] = [zi.header_offset, zi.compress_size, sha]

    idx_obj = {
        'v': 1,
        'url': url,
        'size': len(zip_bytes),
        'games': games_idx,
    }
    idx_raw = json.dumps(idx_obj, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    idx_gz = gzip.compress(idx_raw, compresslevel=9, mtime=0)
    idx_path.write_bytes(idx_gz)

    sizes = [v[1] for v in games_idx.values()]
    print(f'NetGamesZX.zip:   {len(zip_bytes)/1048576:.2f} MB  ({len(games_idx)} игр, средняя игра {sum(sizes)/len(sizes)/1024:.1f} КБ, макс {max(sizes)/1024:.1f} КБ)')
    print(f'netindex.json.gz: {len(idx_gz)/1024:.1f} КБ  (все {len(games_idx)} смещений проверены OK)')
    return zip_path, idx_path


def build_plus_pack(url=DEFAULT_PLUS_URL):
    PACK_DIR.mkdir(exist_ok=True)
    UPD_DIR.mkdir(exist_ok=True)
    zip_path = PACK_DIR / 'PlusGamesZX.zip'
    idx_path = UPD_DIR / 'plusindex.json.gz'

    exts = ('.scl', '.trd', '.tap', '.tzx', '.z80', '.sna', '.fdi', '.fdz')
    payloads = {}
    with zipfile.ZipFile(zip_path, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for f in sorted((S / 'plus').glob('*')):
            if f.suffix.lower() not in exts:
                continue
            key = f.stem
            raw = f.read_bytes()
            zi = zipfile.ZipInfo(f'plus/{key}.bin', date_time=(2026, 1, 1, 0, 0, 0))
            zi.compress_type = zipfile.ZIP_DEFLATED
            zf.writestr(zi, raw, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
            payloads[key] = raw

    zip_bytes = zip_path.read_bytes()
    files_idx = {}
    with zipfile.ZipFile(zip_path, 'r') as zf:
        for zi in zf.infolist():
            key = zi.filename.rsplit('/', 1)[-1].removesuffix('.bin')
            raw = payloads[key]
            sha = hashlib.sha256(raw).hexdigest()[:8]
            _verify_zip_entry(zip_bytes, zi.header_offset, zi.compress_size, raw)
            files_idx[key] = [zi.header_offset, zi.compress_size, sha]

    idx_obj = {
        'v': 1,
        'url': url,
        'size': len(zip_bytes),
        'files': files_idx,
    }
    idx_raw = json.dumps(idx_obj, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    idx_gz = gzip.compress(idx_raw, compresslevel=9, mtime=0)
    idx_path.write_bytes(idx_gz)

    print(f'PlusGamesZX.zip:   {len(zip_bytes)/1048576:.2f} MB  ({len(files_idx)} файлов: {", ".join(sorted(files_idx))})')
    print(f'plusindex.json.gz: {len(idx_gz)/1024:.1f} КБ  (все {len(files_idx)} смещений проверены OK)')
    return zip_path, idx_path


def main():
    build_net_pack()
    build_plus_pack()


if __name__ == '__main__':
    main()
