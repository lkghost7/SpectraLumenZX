# «По IP»: настоящий сервер netrelay.py в этом же процессе, две отдельные Chrome.
# Хост — окно с «pywebview» (заглушка api.net зовёт netrelay.Host), гость вводит 127.0.0.1.
import asyncio, pathlib, sys, json, urllib.request
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / 'src'))
import netrelay
from playwright.async_api import async_playwright
HTML = pathlib.Path(sys.argv[1]).resolve().as_uri()
HOST = netrelay.Host(print)
PRESS = r"""window.__press = () => { const keys=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','ControlLeft'];
  window.__pi = setInterval(()=>{ const k=keys[Math.random()*keys.length|0];
    dispatchEvent(new KeyboardEvent('keydown',{code:k,key:k,bubbles:true}));
    setTimeout(()=>dispatchEvent(new KeyboardEvent('keyup',{code:k,key:k,bubbles:true})), 40+Math.random()*300); }, 90); };"""
async def main():
    async with async_playwright() as p:
        L = lambda: p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
        b1 = await L(); b2 = await L()
        A = await b1.new_page(viewport={'width': 1000, 'height': 860}); B = await b2.new_page(viewport={'width': 1000, 'height': 860})
        logs = []
        await A.expose_function('pyNetCall', lambda req: HOST.start(req.get('port')) if req.get('w') == 'host' else HOST.stop() if req.get('w') == 'stop' else HOST.info())
        await A.add_init_script("window.pywebview={api:{net:r=>pyNetCall(r)}};")
        for n, pg in (('A', A), ('B', B)):
            pg.on('pageerror', lambda e, n=n: logs.append(n + ' PAGEERROR ' + str(e)))
            pg.on('console', lambda m, n=n: logs.append(n + ' ' + m.type + ': ' + m.text[:200]) if m.type == 'error' else None)
            await pg.add_init_script("localStorage.setItem('zx.netmode','ip')")
            await pg.goto(HTML); await pg.wait_for_timeout(700)
            await pg.evaluate(PRESS + ';0')
            await pg.evaluate("(()=>{const h=ZXNetApi.hash;window.__H={};window.__hn=0;ZXNetApi.hash=()=>{const v=h();__H[__hn++]=v;return v};const o=ZXNetApi.openFile;ZXNetApi.openFile=(n,d)=>{window.__H={};__hn=0;return o(n,d)}})()")
        async def hashes(tag):
            ha = await A.evaluate('__H'); hb = await B.evaluate('__H'); c = [k for k in ha if k in hb]
            print(f'   [{tag}] сверок {len(c)}, совпало {sum(ha[k]==hb[k] for k in c)}')
        async def fps(sec):
            f0 = [await A.evaluate('ZXApp.zx.frameNo'), await B.evaluate('ZXApp.zx.frameNo')]; await A.wait_for_timeout(sec * 1000)
            f1 = [await A.evaluate('ZXApp.zx.frameNo'), await B.evaluate('ZXApp.zx.frameNo')]
            print(f'   кадров/с A {(f1[0]-f0[0])/sec:.1f}  B {(f1[1]-f0[1])/sec:.1f}')
        hud = lambda pg: pg.evaluate("(document.querySelector('#netHud')||{}).innerText")
        await A.click('#bNet2'); await B.click('#bNet2'); await A.wait_for_timeout(300)
        print('кнопка способа связи A:', (await A.inner_text('#netModeBtn')).replace('\n', ' '))
        print('окно B до выбора:', (await B.inner_text('#netBody')).replace('\n', ' | ')[:300])
        await A.click('text=Я хост'); await A.wait_for_timeout(1500)
        for i in range(40):
            if not HOST.info().get('busy'): break
            await A.wait_for_timeout(500)
        await A.wait_for_timeout(3500)
        print('1) карточка хоста:\n   ' + (await A.inner_text('#netIpCard')).replace('\n', '\n   '))
        print('   http://127.0.0.1:47800 →', urllib.request.urlopen('http://127.0.0.1:47800', timeout=3).read().decode())
        await A.screenshot(path='/home/claude/t/out/ip_host.png')
        await A.click('.netCard >> nth=0'); await A.click('text=Создать комнату'); await A.click('text=Создать без пароля'); await A.wait_for_timeout(500)
        await B.click('text=Ввести IP-адрес'); await B.fill('#netIp', '127.0.0.1'); await B.click('text=Подключиться'); await B.wait_for_timeout(2500)
        print('2) у гостя:', await B.inner_text('#netIpNote'), '| комнаты:', (await B.inner_text('#netRoomsList')).replace('\n', ' | '))
        await B.screenshot(path='/home/claude/t/out/ip_guest.png')
        await B.click('.netRoom >> nth=0'); await B.wait_for_timeout(1000)
        print('   лобби A:', [l for l in (await A.inner_text('#netBody')).split('\n') if 'Связь' in l or 'Адрес' in l or 'свободно' in l])
        await A.click('.netPlay'); await A.wait_for_timeout(500); await A.keyboard.press('Enter'); await A.wait_for_timeout(1200)
        await A.evaluate('__press()'); await B.evaluate('__press()')
        await A.wait_for_timeout(8000); await fps(3)
        print('3) значки:', await hud(A), '|', await hud(B)); await hashes('по IP')
        print('4) сервер рвёт соединение гостя (как обрыв сети)')
        nick = await B.evaluate("localStorage.getItem('zx.nick')")
        for c in list(HOST.relay.conns):
            if c.nick == nick: HOST.relay.loop.call_soon_threadsafe(c.close)
        await B.wait_for_timeout(1000); print('   через 1 с B:', await hud(B))
        await B.wait_for_timeout(5000); await fps(3); print('   через 6 с:', await hud(A), '|', await hud(B)); await hashes('после обрыва')
        print('5) гость выходит')
        await B.click('#netQuit'); await B.click('#netConfirm button.on'); await A.wait_for_timeout(1500)
        print('   A:', await A.evaluate('ZXNet.state()'), await A.inner_text('#netMsg'))
        print('   комнат на сервере:', HOST.info().get('rooms'), '| соединений:', HOST.info().get('players'))
        print('\n' + ('\n'.join(logs[:20]) or 'ошибок в консоли нет')); HOST.stop(); await b1.close(); await b2.close()
asyncio.run(main())
