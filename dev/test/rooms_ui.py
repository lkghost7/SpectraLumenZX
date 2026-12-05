import asyncio, pathlib, sys
from playwright.async_api import async_playwright
HTML = pathlib.Path(sys.argv[1]).resolve().as_uri()
FAKE = open('net_v8.py').read().split('FAKE = r"""')[1].split('"""')[0]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for w, h in ((1000, 560), (1000, 620), (1100, 760), (1300, 1100)):
            pg = await b.new_page(viewport={'width': w, 'height': h})
            await pg.expose_binding('netSend', lambda s, m: None)
            await pg.goto(HTML); await pg.wait_for_timeout(700)
            await pg.evaluate(FAKE + ';0'); await pg.evaluate('__mkFake()')
            await pg.evaluate("window.__roomList=[...Array(7)].map((_,i)=>({code:String(1000+i),n:1,props:{g:['barbarian','xecutor','ikari'][i%3],n:'Игрок#'+(100+i),p:'',v:7}}))")
            await pg.click('#bNet2'); await pg.wait_for_timeout(1500)
            r = await pg.evaluate("(()=>{const l=document.querySelector('#netRoomsList');const rows=[...l.querySelectorAll('.netRoom')];const lb=l.getBoundingClientRect();const cb=document.querySelector('#netSheet .card').getBoundingClientRect();return {rows:rows.length,visible:rows.filter(x=>{const r=x.getBoundingClientRect();return r.bottom<=Math.min(lb.bottom,cb.bottom)+1&&r.top>=lb.top-1}).length,scroll:l.scrollHeight>l.clientHeight,statusVisible:document.querySelector('#netStat').getBoundingClientRect().bottom<=cb.bottom}})()")
            print(f'окно {w}x{h}:', r)
            await pg.screenshot(path=f'out/rooms_{w}.png')
        await b.close()
asyncio.run(main())
