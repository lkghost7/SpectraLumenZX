import asyncio, pathlib
from playwright.async_api import async_playwright
URL = (pathlib.Path(__file__).parent / 'rtc_blank.html').resolve().as_uri()
JS = r"""
window.mk = async (offer) => {
  const pc = new RTCPeerConnection({ iceServers: [] });
  window.pc = pc; window.got = []; window.rtt = [];
  const setup = ch => { window.ch = ch; ch.onmessage = e => { const d = JSON.parse(e.data); if (d.p) ch.send(JSON.stringify({ q: d.p })); else if (d.q) rtt.push(performance.now() - d.q); else got.push(d); }; };
  pc.ondatachannel = e => setup(e.channel);
  if (!offer) { setup(pc.createDataChannel('zx', { ordered: false, maxRetransmits: 0 })); await pc.setLocalDescription(await pc.createOffer()); }
  else { await pc.setRemoteDescription(offer); await pc.setLocalDescription(await pc.createAnswer()); }
  await new Promise(r => { if (pc.iceGatheringState === 'complete') r(); else { pc.onicegatheringstatechange = () => pc.iceGatheringState === 'complete' && r(); setTimeout(r, 4000); } });
  return { type: pc.localDescription.type, sdp: pc.localDescription.sdp };
};
"""
async def main():
    async with async_playwright() as p:
        b1 = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        b2 = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        A = await b1.new_page(); B = await b2.new_page()
        for pg in (A, B): await pg.goto(URL); await pg.evaluate(JS + ';0')
        print('страница:', await A.evaluate('location.protocol'), '| RTCPeerConnection есть:', await A.evaluate("typeof RTCPeerConnection"))
        offer = await A.evaluate('mk(null)')
        answer = await B.evaluate('o => mk(o)', offer)
        await A.evaluate('a => pc.setRemoteDescription(a)', answer)
        for _ in range(50):
            await A.wait_for_timeout(100)
            if await A.evaluate("window.ch && ch.readyState==='open'"): break
        print('состояния A:', await A.evaluate('[pc.iceGatheringState, pc.iceConnectionState, pc.connectionState]'))
        print('канал:', await A.evaluate('ch.readyState'), '| кандидаты в предложении:', offer['sdp'].count('a=candidate'))
        if await A.evaluate("!(window.ch && ch.readyState==='open')"):
            print('нет соединения'); print(offer['sdp'][-600:]); await b1.close(); await b2.close(); return
        await A.evaluate("(async()=>{for(let i=0;i<200;i++){ch.send(JSON.stringify({p:performance.now()}));ch.send(JSON.stringify({f:i,v:[1,2,3]}));await new Promise(r=>setTimeout(r,5));}})()")
        await A.wait_for_timeout(1500)
        r = await A.evaluate('rtt.slice().sort((a,b)=>a-b)')
        print('пинг внутри одной машины, мс: медиана %.2f, 95%% %.2f' % (r[len(r)//2], r[int(len(r)*.95)]), '| доставлено кадров у B:', await B.evaluate('got.length'), 'из 200')
        await b1.close(); await b2.close()
asyncio.run(main())
