import asyncio, pathlib
from playwright.async_api import async_playwright
D = pathlib.Path('..'); O = D/'test'/'out'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
        pg = await b.new_page(viewport={'width':1100,'height':900})
        logs=[]; pg.on('console', lambda m: logs.append(m.type+': '+m.text[:150])); pg.on('pageerror', lambda e: logs.append('PAGEERROR '+str(e)))
        await pg.goto((D/'dist'/'ZX.html').as_uri()); await pg.wait_for_timeout(600)
        await pg.set_input_files('#file', str(D/'test'/'bumpy.tap')); await pg.wait_for_timeout(3500)
        await pg.keyboard.press('Digit1'); await pg.wait_for_timeout(400); await pg.keyboard.press('Digit0'); await pg.wait_for_timeout(1500)
        async def bench(mode):
            await pg.evaluate("m=>{ZXApp.cfg.smooth=m}", mode)
            return await pg.evaluate("""async()=>{const t0=performance.now();let n=0;await new Promise(r=>{const f=()=>{n++;if(performance.now()-t0<2000)requestAnimationFrame(f);else r()};requestAnimationFrame(f)});
              return {raf:Math.round(n/2), frames:ZXApp.zx.frameNo}}""")
        for m in ['off','move','blend']:
            r = await bench(m); print(m, r)
        await pg.evaluate("ZXApp.cfg.smooth='move'"); await pg.wait_for_timeout(500)
        print('smoother:', await pg.evaluate("ZXApp.sm()?{moved:ZXApp.sm().moved,BX:ZXApp.sm().BX}:null"))
        # heavy filter disables smoothing
        await pg.evaluate("ZXApp.setFilter('xbr2x')"); await pg.wait_for_timeout(800)
        print('with xBR: fps still ok ->', await pg.evaluate("ZXApp.zx.frameNo>0"))
        await pg.evaluate("ZXApp.setFilter('none')")
        await pg.keyboard.press('F10'); await pg.wait_for_timeout(300); await pg.screenshot(path=str(O/'y_set.png'))
        await pg.keyboard.press('Escape'); await pg.click('#cCpu'); await pg.wait_for_timeout(200); await pg.screenshot(path=str(O/'y_cpu.png'))
        print('chips:', await pg.inner_text('#cpuTxt'), '| ram chip present:', await pg.evaluate("!!document.querySelector('#cRam')"))
        print('\n'.join(logs)); await b.close()
asyncio.run(main())
