import asyncio, pathlib, sys
from playwright.async_api import async_playwright
HTML = pathlib.Path(sys.argv[1]).resolve().as_uri(); O = pathlib.Path('/home/claude/t/out'); O.mkdir(exist_ok=True)
FAKE = r"""
window.__mkFake = (me) => {
 const S = {ConnectedToMaster:1, JoinedLobby:2, Error:3, Disconnected:4};
 class C {
   constructor(){ window.__C = this; this._room=null; this._n=1; }
   connectToRegionMaster(){ setTimeout(()=>this.onStateChange(S.JoinedLobby),10); }
   isConnectedToMaster(){return true}
   isJoinedToRoom(){return !!this._room}
   myRoomActorCount(){return this._n}
   myActor(){return {actorNr: me, setName(){}}}
   createRoom(name, o){ this._room={name, props:o.customGameProperties}; netSend({t:'room', name, props:o.customGameProperties}); setTimeout(()=>this.onJoinRoom(),10); }
   joinRoom(name){ this._room={name, props:(window.__rooms||{})[name]}; this._n=2; setTimeout(()=>{this.onJoinRoom(); netSend({t:'join'})},10); }
   myRoom(){ const r=this._room; return {getCustomProperty:k=>r.props[k]}; }
   raiseEvent(ev,d){ netSend({t:'ev', ev, d: JSON.parse(JSON.stringify(d))}); }
   availableRooms(){ return Object.entries(window.__rooms||{}).map(([n,p])=>({name:n, playerCount:1, getCustomProperty:k=>p[k]})); }
   disconnect(){ netSend({t:'leave'}); this._room=null; setTimeout(()=>this.onStateChange(S.Disconnected),0); }
 }
 C.State = S;
 window.Photon = {ConnectionProtocol:{Wss:1}, LoadBalancing:{LoadBalancingClient:C}};
 window.__rx = m => { const c = window.__C;
   if (m.t==='room') { (window.__rooms=window.__rooms||{})[m.name]=m.props; return; }
   if (!c || !c._room) return;
   if (m.t==='join') { c._n=2; c.onActorJoin({actorNr: 99}); }
   else if (m.t==='ev') c.onEvent(m.ev, m.d);
   else if (m.t==='leave') { c._n=1; c.onActorLeave({actorNr:99}); } };
};"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
        b2 = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
        A = await b.new_page(viewport={'width':1100,'height':850}); B = await b2.new_page(viewport={'width':1100,'height':850})
        logs=[]
        for name, pg, other in (('A',A,lambda: B),('B',B,lambda: A)):
            pg.on('pageerror', lambda e, n=name: logs.append(n+' PAGEERROR '+str(e)))
            pg.on('console', lambda m, n=name: logs.append(n+' '+m.type+': '+m.text[:200]) if m.type in ('error','warning') else None)
            async def fwd(src, msg, o=other):
                await asyncio.sleep(0.03)        # «сеть» 30 мс
                try: await o().evaluate('m=>window.__rx&&window.__rx(m)', msg)
                except Exception as e: logs.append('fwd '+str(e))
            await pg.expose_binding('netSend', fwd)
        for i,pg in enumerate((A,B)):
            await pg.goto(HTML); await pg.wait_for_timeout(800)
            await pg.evaluate(FAKE); await pg.evaluate(f'__mkFake({i+1})')
            await pg.evaluate("(()=>{const h=ZXNetApi.hash;window.__H={};ZXNetApi.hash=()=>{const v=h();__H[ZXApp.zx.frameNo]=v;return v}})()")
            await pg.evaluate("localStorage.setItem('zx.nick','Игрок#%d')" % (i+1))
        # A создаёт комнату
        await A.keyboard.press('Control+KeyN'); await A.wait_for_timeout(200)
        await A.click('.netCard >> nth=0'); await A.click('text=Создать комнату'); await A.click('text=Создать без пароля'); await A.wait_for_timeout(300)
        # B входит
        await B.keyboard.press('Control+KeyN'); await B.wait_for_timeout(200)
        await B.click('text=Обновить список'); await B.wait_for_timeout(300)
        await B.click('.netRoom >> nth=0'); await B.wait_for_timeout(500)
        n0 = await A.evaluate("(()=>{window.__mut=0;new MutationObserver(()=>window.__mut++).observe(document.querySelector('#netBody'),{childList:true});return 1})()")
        await A.wait_for_timeout(3000); print('перерисовок лобби за 3 с:', await A.evaluate('window.__mut'))
        await A.evaluate("document.querySelector('.netRdy').click()"); await B.evaluate("document.querySelector('.netRdy').click()"); await A.wait_for_timeout(1700)
        await A.screenshot(path=str(O/'1_lobby_A.png'))
        await A.evaluate("document.querySelector('.netPlay').click()"); await A.wait_for_timeout(2500)
        st = lambda pg: pg.evaluate("({sheet:document.querySelector('#netSheet').classList.contains('show'), hud:(document.querySelector('#netHud')||{}).className, hudTxt:(document.querySelector('#netHud')||{}).textContent, st:ZXNet.state(), active:ZXNet.active(), frame:ZXApp.zx.frameNo, off:document.querySelector('#app').classList.contains('off')})")
        print('после ИГРАТЬ  A', await st(A)); print('после ИГРАТЬ  B', await st(B))
        f1 = await A.evaluate('ZXApp.zx.frameNo'); await A.wait_for_timeout(1000); f2 = await A.evaluate('ZXApp.zx.frameNo')
        print('кадров за 1 с у A:', f2-f1)
        await A.wait_for_timeout(4000)
        ha = await A.evaluate('__H'); hb = await B.evaluate('__H'); common=[k for k in ha if k in hb]
        print('сверок подписи:', len(common), 'совпало:', sum(ha[k]==hb[k] for k in common))
        await A.screenshot(path=str(O/'2_play_A.png')); await B.screenshot(path=str(O/'2_play_B.png'))
        # F5 выключено
        await A.keyboard.press('F5'); await A.wait_for_timeout(100); print('F5 тост:', await A.inner_text('#toast'))
        # правая кнопка
        await A.evaluate("document.querySelector('#screen').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:550,clientY:300}))"); await A.wait_for_timeout(200)
        print('меню:', [t for t in (await A.inner_text('#mCtx')).split('\n') if 'сет' in t.lower()])
        await A.screenshot(path=str(O/'3_ctx_A.png'))
        await A.click('#mCtx >> text=Прервать сетевую игру'); await A.wait_for_timeout(200)
        print('подтверждение после меню:', await A.evaluate('ZXNet.asking()'))
        await A.screenshot(path=str(O/'4_confirm_A.png'))
        await A.keyboard.press('Escape'); await A.wait_for_timeout(100)
        print('после Esc: asking', await A.evaluate('ZXNet.asking()'), 'active', await A.evaluate('ZXNet.active()'))
        # мини-кнопка в углу
        await A.click('#netQuit'); await A.wait_for_timeout(100); print('мини-кнопка → подтверждение:', await A.evaluate('ZXNet.asking()'))
        await A.click('#netConfirm >> text=Отмена'); await A.wait_for_timeout(100)
        # Ctrl+N посреди игры → вид «идёт игра», крестик спрашивает
        await A.keyboard.press('Control+KeyN'); await A.wait_for_timeout(200)
        await A.screenshot(path=str(O/'5_playview_A.png'))
        await A.click('#netSheet header .mini'); await A.wait_for_timeout(100)
        print('крестик → подтверждение:', await A.evaluate('ZXNet.asking()'))
        await A.click('#netConfirm >> text=Отмена'); await A.click('text=ВЕРНУТЬСЯ В ИГРУ'); await A.wait_for_timeout(300)
        print('игра идёт после всех отмен: A', await st(A))
        h = await A.evaluate('ZXNet.active()') and await B.evaluate('ZXNet.active()'); print('оба в игре:', h)
        # B жмёт F1 (перезапуск) → обрыв, оба на стартовом экране
        await B.keyboard.press('F1'); await B.wait_for_timeout(800)
        print('B после F1', await st(B), '| надпись:', await B.inner_text('#netMsg'))
        print('A после F1 у B', await st(A), '| надпись:', await A.inner_text('#netMsg'))
        await A.screenshot(path=str(O/'6_home_A.png')); await B.screenshot(path=str(O/'6_home_B.png'))
        print('\n'.join(logs[:30])); await b.close(); await b2.close()
asyncio.run(main())
