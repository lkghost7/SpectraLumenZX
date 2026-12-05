import asyncio, pathlib, sys, random
from playwright.async_api import async_playwright
HTML = pathlib.Path(sys.argv[1]).resolve().as_uri(); O = pathlib.Path('/home/claude/t/out'); O.mkdir(exist_ok=True)
random.seed(2)
NET = {'loss': 0.0, 'lo': 30, 'hi': 70, 'down': set()}
FAKE = r"""
window.__mkFake = () => {
 const S = {Error:-1, ConnectingToGameserver:6, ConnectedToMaster:4, JoinedLobby:5, Joined:8, Disconnected:10};
 class C {
   constructor(){ window.__C=this; this.st=0; this.uid=''; this._n=1; this._props={}; window.__clients=(window.__clients||0)+1; }
   setUserId(u){ this.uid=u }
   _set(s){ this.st=s; this.onStateChange(s) }
   state(){ return this.st }
   connectToRegionMaster(){ setTimeout(()=>{ if (window.__C!==this) return; if (window.__down){ this._set(S.Error); this._set(S.Disconnected); return; } this._set(S.JoinedLobby) },60) }
   isConnectedToMaster(){ return this.st===S.JoinedLobby }
   isJoinedToRoom(){ return this.st===S.Joined }
   myRoomActorCount(){ return this._n }
   myActor(){ return {actorNr:1, setName(){}} }
   createRoom(code,o){ this._code=code; netSend({t:'create', code, props:o.customGameProperties, ttl:o.playerTTL, uid:this.uid}) }
   joinRoom(code,o){ this._code=code; netSend({t:'join', code, rejoin:!!(o&&o.rejoin), uid:this.uid}) }
   myRoom(){ return {getCustomProperty:k=>this._props[k]} }
   raiseEvent(ev,d){ if (this.st!==S.Joined) throw new Error('nj'); netSend({t:'ev', ev, d:JSON.parse(JSON.stringify(d)), uid:this.uid}) }
   availableRooms(){ return (window.__roomList||[]).map(r=>({name:r.code, playerCount:r.n, getCustomProperty:k=>r.props[k]})) }
   leaveRoom(){ netSend({t:'leave', uid:this.uid}); this.st=S.JoinedLobby }
   disconnect(){ if (this.st===S.Joined) netSend({t:'drop', uid:this.uid}); this._set(S.Disconnected) }
   reconnectAndRejoin(){ window.__rejoins=(window.__rejoins||0)+1;
     if (this.st!==S.Disconnected && this.st!==S.Error) return false;
     this.st=S.ConnectingToGameserver;
     setTimeout(()=>{ if (window.__down){ this._set(S.Error); this._set(S.Disconnected); return; }
       netSend({t:'join', code:this._code, rejoin:true, uid:this.uid}) },300); return true }
 }
 C.State=S;
 window.Photon={ConnectionProtocol:{Wss:1}, LoadBalancing:{LoadBalancingClient:C}};
 window.__rx = m => { const c=window.__C;
   if (m.t==='rooms'){ window.__roomList=m.list; if (c&&c.onRoomListUpdate) c.onRoomListUpdate(); return; }
   if (!c) return;
   if (m.uid && m.uid!==c.uid) return;                     // ответ старому соединению
   if (m.t==='joined'){ c._props=m.props; c._n=m.n; c._set(S.Joined); c.onJoinRoom(false); return; }
   if (m.t==='fail'){ if (c.st===S.ConnectingToGameserver){ c._set(S.Error); c._set(S.Disconnected); } else c.onOperationResponse(m.err,'fail',m.op); return; }
   if (c.st!==S.Joined) return;
   if (m.t==='ev') c.onEvent(m.ev,m.d);
   else if (m.t==='aj'){ c._n=2; c.onActorJoin({actorNr:99}); }
   else if (m.t==='as') c.onActorSuspend({actorNr:99});
   else if (m.t==='al'){ c._n=1; c.onActorLeave({actorNr:99}); }
 };
 window.__cut = () => { const c=window.__C; netSend({t:'drop', uid:c.uid}); c._set(S.Error); c._set(S.Disconnected); };
};
window.__press = () => { const keys=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','ControlLeft'];
  window.__pi = setInterval(()=>{ const k=keys[Math.random()*keys.length|0];
    dispatchEvent(new KeyboardEvent('keydown',{code:k,key:k,bubbles:true}));
    setTimeout(()=>dispatchEvent(new KeyboardEvent('keyup',{code:k,key:k,bubbles:true})), 40+Math.random()*300); }, 90); };
"""
rooms = {}
async def main():
    async with async_playwright() as p:
        L = lambda: p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
        b1 = await L(); b2 = await L()
        pages = {'A': await b1.new_page(viewport={'width':1000,'height':800}), 'B': await b2.new_page(viewport={'width':1000,'height':800})}
        A, B = pages['A'], pages['B']; logs=[]
        async def to(name, msg, ev=False):
            if name in NET['down']: return
            if ev:
                if random.random() < NET['loss']: return
                await asyncio.sleep(random.uniform(NET['lo'], NET['hi'])/1000)
            else: await asyncio.sleep(0.03)
            try: await pages[name].evaluate('m=>window.__rx&&window.__rx(m)', msg)
            except Exception: pass
        def room_of(uid):
            for c, r in rooms.items():
                if uid in r['actors']: return c, r
            return None, None
        def roomlist(): return [{'code': c, 'n': sum(1 for a in r['actors'].values() if a['active']), 'props': r['props']} for c, r in rooms.items()]
        async def bcast_rooms():
            for n in pages: asyncio.ensure_future(to(n, {'t': 'rooms', 'list': roomlist()}))
        def others(r, uid): return [a['page'] for u, a in r['actors'].items() if u != uid and a['active']]
        async def ttl_expire(code, uid, gen):
            r = rooms.get(code); await asyncio.sleep(r['ttl']/1000)
            r = rooms.get(code)
            if r and uid in r['actors'] and not r['actors'][uid]['active'] and r['actors'][uid]['gen'] == gen:
                del r['actors'][uid]
                for o in others(r, uid): asyncio.ensure_future(to(o, {'t': 'al'}))
        async def server(src, msg):
            t = msg['t']; uid = msg.get('uid')
            if src in NET['down'] and t != 'drop': return
            if t == 'create':
                if msg['code'] in rooms: return asyncio.ensure_future(to(src, {'t': 'fail', 'err': 32766, 'op': 227, 'uid': uid}))
                rooms[msg['code']] = {'props': msg['props'], 'ttl': msg['ttl'] or 0, 'actors': {uid: {'page': src, 'active': True, 'gen': 0}}}
                asyncio.ensure_future(to(src, {'t': 'joined', 'props': msg['props'], 'n': 1, 'uid': uid})); await bcast_rooms()
            elif t == 'join':
                r = rooms.get(msg['code'])
                fail = lambda e: asyncio.ensure_future(to(src, {'t': 'fail', 'err': e, 'op': 226, 'uid': uid}))
                if not r: return fail(32758)
                a = r['actors'].get(uid)
                if msg['rejoin']:
                    if not a: return fail(32748)
                    if a['active']: return fail(32746)
                    a['active'] = True; a['page'] = src
                else:
                    if a: return fail(32749 if not a['active'] else 32746)
                    if len(r['actors']) >= 2: return fail(32765)
                    r['actors'][uid] = {'page': src, 'active': True, 'gen': 0}
                n = sum(1 for x in r['actors'].values() if x['active'])
                asyncio.ensure_future(to(src, {'t': 'joined', 'props': r['props'], 'n': n, 'uid': uid}))
                for o in others(r, uid): asyncio.ensure_future(to(o, {'t': 'aj'}))
            elif t == 'leave':
                c, r = room_of(uid)
                if r:
                    del r['actors'][uid]
                    for o in others(r, uid): asyncio.ensure_future(to(o, {'t': 'al'}))
                    if not any(a['active'] for a in r['actors'].values()): del rooms[c]
            elif t == 'drop':
                c, r = room_of(uid)
                if r and r['actors'][uid]['active']:
                    a = r['actors'][uid]; a['active'] = False; a['gen'] += 1
                    if not any(x['active'] for x in r['actors'].values()): del rooms[c]; return
                    for o in others(r, uid): asyncio.ensure_future(to(o, {'t': 'as'}))
                    asyncio.ensure_future(ttl_expire(c, uid, a['gen']))
            elif t == 'ev':
                c, r = room_of(uid)
                if r and r['actors'][uid]['active']:
                    for o in others(r, uid): asyncio.ensure_future(to(o, {'t': 'ev', 'ev': msg['ev'], 'd': msg['d']}, True))
        for n, pg in pages.items():
            pg.on('pageerror', lambda e, n=n: logs.append(n+' PAGEERROR '+str(e)))
            pg.on('console', lambda m, n=n: logs.append(n+' '+m.type+': '+m.text[:200]) if m.type == 'error' else None)
            await pg.expose_binding('netSend', lambda src, msg, n=n: server(n, msg))
            await pg.goto(HTML); await pg.wait_for_timeout(800)
            await pg.evaluate(FAKE + ';0'); await pg.evaluate('__mkFake()')
            await pg.evaluate("(()=>{const h=ZXNetApi.hash;window.__H={};window.__hn=0;ZXNetApi.hash=()=>{const v=h();__H[__hn++]=v;return v};window.__rs=0;const a=ZXNetApi.netSave,b=ZXNetApi.netLoad;ZXNetApi.netSave=()=>{__rs++;return a()};ZXNetApi.netLoad=x=>{__rs++;return b(x)};window.__starts=0;const o=ZXNetApi.openFile;ZXNetApi.openFile=(n,d)=>{__starts++;window.__H={};__hn=0;return o(n,d)}})()")
        async def st(pg):
            return await pg.evaluate("""({f:ZXApp.zx.frameNo, act:ZXNet.active(), net:document.querySelector('#bNet').dataset.net,
              hud:(document.querySelector('#netHud')||{}).innerText, card:(()=>{const d=document.querySelector('#netDrop');return d&&d.classList.contains('show')?d.querySelector('.netQ').textContent:''})(),
              msg:document.querySelector('#netMsg').textContent, clients:window.__clients, starts:__starts, resync:__rs})""")
        async def report(tag, hashes=True):
            print(f'[{tag}]'); print('   A', await st(A)); print('   B', await st(B))
            if hashes:
                ha = await A.evaluate('__H'); hb = await B.evaluate('__H'); c = [k for k in ha if k in hb]
                print(f'   сверок {len(c)}, совпало {sum(ha[k]==hb[k] for k in c)}')
        async def fps(sec):
            f0 = [await A.evaluate('ZXApp.zx.frameNo'), await B.evaluate('ZXApp.zx.frameNo')]; await A.wait_for_timeout(sec*1000)
            f1 = [await A.evaluate('ZXApp.zx.frameNo'), await B.evaluate('ZXApp.zx.frameNo')]
            print(f'   кадров/с A {(f1[0]-f0[0])/sec:.1f}  B {(f1[1]-f0[1])/sec:.1f}')
        async def reset_hashes():
            pass

        print('статус до входа: A', await A.evaluate("document.querySelector('#bNet').dataset.net||'нет'"))
        await A.keyboard.press('Control+KeyN'); await A.wait_for_timeout(200)
        await A.click('.netCard >> nth=0'); await A.click('text=Создать комнату'); await A.click('text=Создать без пароля'); await A.wait_for_timeout(400)
        print('строка статуса в окне A:', await A.inner_text('#netStat'), '| значок:', await A.evaluate("document.querySelector('#bNet').dataset.net"))
        await A.screenshot(path=str(O/'r0_lobby.png'))
        await B.keyboard.press('Control+KeyN'); await B.wait_for_timeout(200)
        await B.wait_for_timeout(2500); await B.click('.netRoom >> nth=0'); await B.wait_for_timeout(600)
        await A.wait_for_timeout(1700)
        await A.evaluate("document.querySelector('.netPlay').click()"); await A.wait_for_timeout(500); await A.evaluate("document.querySelector('.netGoBtn').click()"); await A.wait_for_timeout(1500)
        for pg in (A, B): await pg.evaluate('__press()')

        print('\n1) обычная игра, 10 с'); await fps(10); await report('1')
        print('\n2) у B связь пропала на 5 с (вернётся сам)')
        NET['down'].add('B'); await B.evaluate('window.__down=true; __cut()'); await A.wait_for_timeout(2500)
        await report('2 во время', False); await B.screenshot(path=str(O/'r2_B_reconn.png'))
        await A.wait_for_timeout(2500); NET['down'].discard('B'); await B.evaluate('window.__down=false'); await A.wait_for_timeout(4000)
        await fps(5); await report('2 после')

        print('\n3) у B связь пропала на 26 с: B сдаётся, у A истекает TTL')
        NET['down'].add('B'); await B.evaluate('window.__down=true; __cut()'); await A.wait_for_timeout(26000)
        await report('3', False); await A.screenshot(path=str(O/'r3_A_peer.png')); await B.screenshot(path=str(O/'r3_B_down.png'))
        print('   кнопки у B:', await B.inner_text('#netDrop .netExit'))
        print('\n4) связь у B вернулась, B жмёт «Перезайти заново»')
        NET['down'].discard('B'); await B.evaluate('window.__down=false'); await reset_hashes()
        await B.click('#netDrop >> text=Перезайти заново'); await A.wait_for_timeout(300); await B.screenshot(path=str(O/'r4_B_redo.png'))
        await A.wait_for_timeout(3000); await fps(6); await report('4 после перезахода')

        print('\n5) у A (хозяин) обрыв, через 3 с A сам жмёт «Перезайти заново» (место ещё держится)')
        NET['down'].add('A'); await A.evaluate('window.__down=true; __cut()'); await A.wait_for_timeout(3000)
        await report('5 во время', False)
        NET['down'].discard('A'); await A.evaluate('window.__down=false'); await reset_hashes()
        await A.click('#netDrop >> text=Перезайти заново'); await A.wait_for_timeout(3500); await fps(6); await report('5 после')

        print('\n6) B выходит через «выйти»')
        await B.click('#netQuit'); await B.click('#netConfirm button.on'); await A.wait_for_timeout(1000)
        await report('6', False)
        print('\n' + ('\n'.join(logs[:20]) or 'ошибок в консоли нет')); await b1.close(); await b2.close()
asyncio.run(main())
