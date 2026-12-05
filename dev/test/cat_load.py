# Каталог: картинки сначала там, куда смотрим; по одной; Y→D→Y — Y сразу с диска. Настоящий GitHub, настоящий catalog.py.
import asyncio, pathlib, sys, threading, base64, time, shutil
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / 'src'))
import catalog
from playwright.async_api import async_playwright
HTML = pathlib.Path(sys.argv[1]).resolve().as_uri()
shutil.rmtree('/tmp/catui', ignore_errors=True)
CAT = catalog.Catalog('/tmp/catui'); JOBS = {}; N = [0]
def do(req, job):
    w, a, b, c = req.get('w'), req.get('a'), req.get('b'), req.get('c')
    if w == 'open': return CAT.open()
    if w == 'games': return CAT.games(a, bool(b))
    if w == 'icons2':
        def emit(k, png):
            with job['lk']: job['part'].append([k, base64.b64encode(png).decode() if png else None])
        return CAT.icons_at(a, list(b or []), bool(req.get('d')), emit)
    if w == 'prefetch': return {'ok': True}
    return {'ok': False, 'text': w}
def api(req):
    if req.get('w') == 'poll':
        j = JOBS.get(req.get('a'))
        with j['lk']: part, j['part'] = j['part'], []
        if j['done']: JOBS.pop(req.get('a')); return {'done': True, 'r': j['r'], 'part': part}
        return {'done': False, 'prog': CAT.prog, 'part': part}
    N[0] += 1; jid = 'j%d' % N[0]; job = {'done': False, 'r': None, 'part': [], 'lk': threading.Lock()}; JOBS[jid] = job
    def run(): job['r'] = do(req, job); job['done'] = True
    threading.Thread(target=run, daemon=True).start(); return {'job': jid}
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1300, 'height': 1000})
        await pg.expose_function('pyCat', api)
        await pg.add_init_script("window.pywebview={api:{cat:r=>pyCat(r)}};")
        await pg.goto(HTML); await pg.wait_for_timeout(600)
        await pg.keyboard.press('Control+l'); await pg.wait_for_timeout(1500)
        vis = """(()=>{const g=document.querySelector('.catGrid'),R=g.getBoundingClientRect();let v=0,h=0;
          for(const c of document.querySelectorAll('.catCard')){const r=c.getBoundingClientRect();if(r.bottom<R.top||r.top>R.bottom||c.style.display==='none')continue;v++;const p=c.querySelector('.catPic');if(p.classList.contains('has')||p.classList.contains('nopic'))h++}
          return [h,v, document.querySelectorAll('.catPic.has').length, document.querySelector('.catInfo, #catInfo') ? '' : '']})()"""
        info = "(document.querySelector('#catBox .catBar:last-child, .catFoot, .catInfo')||{}).textContent"
        async def watch(tag, sec=6):
            t0 = time.time(); out = []
            while time.time() - t0 < sec:
                h, v, tot, _ = await pg.evaluate(vis); out.append('%.1fс:%d/%d(всего %d)' % (time.time() - t0, h, v, tot))
                if h == v and v: break
                await pg.wait_for_timeout(100)
            print(tag, ' · '.join(out[:3] + (['…'] if len(out) > 4 else []) + out[-1:]))
        tab = lambda n: pg.evaluate("n=>[...document.querySelectorAll('.catTab')].find(b=>b.textContent.trim()===n).click()", n)
        await tab('D')
        await watch('D, первый экран:')
        await pg.evaluate("document.querySelector('.catGrid').scrollTop = 4000"); await pg.wait_for_timeout(50)
        await watch('D, прокрутил в середину:')
        await tab('Y'); await watch('Y:')
        await tab('S'); await pg.wait_for_timeout(700)
        await tab('Y'); await watch('S на 0,7 с и сразу назад на Y:', 3)
        await tab('D'); await watch('снова D:', 3)
        await tab('ALL'); await pg.wait_for_timeout(300)
        await pg.evaluate("document.querySelector('.catGrid').scrollTop = 200000"); await watch('ALL, прокрутил в самый низ:', 8)
        await pg.wait_for_timeout(300); await pg.screenshot(path='/home/claude/t/out/cat_all.png')
        print('строка состояния:', await pg.inner_text('.catInfo'))
        await b.close()
asyncio.run(main())
