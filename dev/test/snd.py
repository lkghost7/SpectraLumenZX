import asyncio, pathlib, base64
from playwright.async_api import async_playwright
D = pathlib.Path('..')
async def main():
    async with async_playwright() as p:
        for RQ in ('', '?rate=192000', '?rate=44100'):
          for flags in ([],):
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=flags+['--no-sandbox'])
            pg = await b.new_page(viewport={'width':1040,'height':860})
            pg.on('console', lambda m: print('  console:', m.text)); pg.on('pageerror', lambda e: print('  PAGEERROR', e))
            await pg.goto((D/'dist'/'ZX.html').as_uri()+RQ); await pg.wait_for_timeout(400)
            await pg.click('#bBasic'); await pg.wait_for_timeout(2500)
            await pg.evaluate("(()=>{const z=ZXApp.zx;[0xF3,0x3E,0x10,0xD3,0xFE,0x06,200,0x10,0xFE,0xAF,0xD3,0xFE,0x06,200,0x10,0xFE,0x18,0xEF].forEach((v,i)=>z.poke(0x8000+i,v));z.cpu.setState({pc:0x8000})})()")
            await pg.wait_for_timeout(300)
            print(RQ, await pg.evaluate("""async()=>{const d=ZXApp.dbg();d.rate=d.actx.sampleRate;const an=d.actx.createAnalyser();d.gain.connect(an);const buf=new Float32Array(2048);let pk=0,emu=0;
              for(let i=0;i<40;i++){await new Promise(r=>setTimeout(r,20));an.getFloatTimeDomainData(buf);for(const v of buf)pk=Math.max(pk,Math.abs(v));
                for(let k=0;k<ZXApp.zx.audioN;k++)emu=Math.max(emu,Math.abs(ZXApp.zx.audioL[k]));}
              return {rate:d.actx.sampleRate,state:d.actx.state,worklet:d.worklet,outPeak:pk,emuPeak:emu,gain:d.gain.gain.value}}"""))
            await pg.screenshot(path=str(D/'test/out/snd.png')); await b.close()
asyncio.run(main())
