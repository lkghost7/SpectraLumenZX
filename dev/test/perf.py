import asyncio, pathlib
from playwright.async_api import async_playwright
D = pathlib.Path('..')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--autoplay-policy=no-user-gesture-required','--no-sandbox'])
        pg = await b.new_page(viewport={'width':1040,'height':860})
        pg.on('console', lambda m: print(m.text))
        await pg.goto((D/'dist'/'ZX.html').as_uri()); await pg.wait_for_timeout(300)
        print(await pg.evaluate("""async()=>{const z=ZXApp.zx;ZXApp.startBasic();z.video=false;z.sound=false;let t=performance.now();for(let i=0;i<2000;i++)z.frame();const a=performance.now()-t;
          let n=0;t=performance.now();await new Promise(r=>{const f=()=>{if(++n<60)requestAnimationFrame(f);else r()};requestAnimationFrame(f)});
          let ok='?';try{await new AudioContext().audioWorklet.addModule('data:application/javascript;base64,'+btoa('registerProcessor("x",class extends AudioWorkletProcessor{process(){return true}})'));ok='data ok'}catch(e){ok=''+e}
          return {ms2000:a, raf60:performance.now()-t, ok}}"""))
        await b.close()
asyncio.run(main())
