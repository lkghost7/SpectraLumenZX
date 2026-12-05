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
              hud:(document.querySelector('#netHud span')||{}).textContent, card:(()=>{const d=document.querySelector('#netDrop');return d&&d.classList.contains('show')?d.querySelector('.netQ').textContent:''})(),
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


        GAME = int(sys.argv[2]) if len(sys.argv) > 2 else 0
        canv = "(()=>{const c=document.querySelector('#screen');const g=document.createElement('canvas');g.width=c.width;g.height=c.height;const x=g.getContext('2d');x.drawImage(c,0,0);return Array.from(x.getImageData(0,0,g.width,g.height).data.filter((v,i)=>i%4===0))})()"
        async def halves(a, b, w=320):
            l = r = 0
            for i, (x, y) in enumerate(zip(a, b)):
                if x != y:
                    if (i % w) < w // 2: l += 1
                    else: r += 1
            return l, r
        async def info(pg):
            return await pg.evaluate("""({act:ZXNet.active(), st:ZXNet.state(), hold:document.querySelector('#screenWrap').classList.contains('netHold'),
              sheet:document.querySelector('#netSheet').classList.contains('show'), staged:document.querySelector('#netSheet').classList.contains('staged'),
              off:document.querySelector('#app').classList.contains('off'), f:ZXApp.zx.frameNo, chip:document.querySelector('#padTxt').textContent,
              rst:!!document.querySelector('#netRestart.show'), starts:__starts, resync:__rs})""")
        # у второго игрока своя раскладка — Sinclair 1: цифры не должны утекать в игру
        await B.evaluate("(()=>{document.querySelector('#cPad').click();[...document.querySelectorAll('#mCtl button')].find(b=>b.textContent==='Sinclair 1').click()})()"); await B.wait_for_timeout(150)
        print('раскладка B до сети:', await B.inner_text('#padTxt'))
        await A.keyboard.press('Control+KeyN'); await A.wait_for_timeout(200)
        await A.click(f'.netCard >> nth={GAME}'); await A.click('text=Создать комнату'); await A.click('text=Создать без пароля'); await A.wait_for_timeout(600)
        f0 = await A.evaluate('ZXApp.zx.frameNo'); await A.wait_for_timeout(1000)
        print('\n1) хост в комнате один:', await info(A), '| кадры за 1 с:', await A.evaluate('ZXApp.zx.frameNo') - f0)
        await A.screenshot(path=str(O/f'v{GAME}_1_host_alone.png'))
        await B.keyboard.press('Control+KeyN'); await B.wait_for_timeout(200)
        await B.click('text=Обновить список'); await B.wait_for_timeout(400); await B.click('.netRoom >> nth=0'); await B.wait_for_timeout(900)
        print('2) гость вошёл:', await info(B))
        print('   кнопки гостя:', await B.inner_text('#netBody .netActs'), '| игроки:', (await B.inner_text('#netBody')).split('\n')[5:11])
        print('   у хоста кнопка:', await A.inner_text('#netBody .netActs'), 'активна:', await A.evaluate("!document.querySelector('.netPlay').disabled"))
        await B.screenshot(path=str(O/f'v{GAME}_2_guest_lobby.png')); await A.screenshot(path=str(O/f'v{GAME}_2_host_lobby.png'))
        await A.click('.netPlay'); await A.wait_for_timeout(3000)
        print('3) после «Начать игру»: A', await info(A)); print('                         B', await info(B))
        await A.screenshot(path=str(O/f'v{GAME}_3_play_A.png'))
        await A.evaluate("document.querySelector('#cPad').click()"); await A.wait_for_timeout(200); await A.screenshot(path=str(O/f'v{GAME}_3_menu_A.png'))
        print('   меню управления:', (await A.inner_text('#mCtl')).replace('\n', ' | '), '| неактивных:', await A.evaluate("document.querySelectorAll('#mCtl button:disabled').length"))
        await A.keyboard.press('Escape'); await A.wait_for_timeout(200)
        print('   меню после Esc видно:', await A.evaluate("document.querySelector('#mCtl').classList.contains('show')"))
        if GAME == 0: await A.wait_for_timeout(2500)   # бойцы выходят на арену
        await A.evaluate("window.__kd=[];addEventListener('keydown',e=>__kd.push(e.code+(e.isTrusted?'':'*')),true)")
        await A.wait_for_timeout(1000)
        print('   события клавиш на A за 1 с:', await A.evaluate('__kd.slice(0,12).join(" ")'), '| __pi:', await A.evaluate('typeof window.__pi'))
        smp=[]
        for _ in range(8): smp.append(await A.evaluate('ZXNetApi.localInput()[0]')); await A.wait_for_timeout(80)
        print('   localInput A без нажатий:', smp); print('   held A:', await A.evaluate('JSON.stringify(ZXNetApi._dbg())'))
        smp=[]
        for _ in range(8): smp.append(await A.evaluate("(()=>{const z=ZXApp.zx;return Array.from(z.keys).join(',')})()")); await A.wait_for_timeout(80)
        print('   матрица A без нажатий:', smp[:4])
        # кто кем управляет: какие клавиши Спектрума и биты Kempston стоят в машине A, пока игрок держит кнопку
        probe = "(()=>{const z=ZXApp.zx,K=ZXNetApi.key,n=[];for(const k of ['1','2','3','4','5','6','7','8','9','0','Q','A','O','P','SPACE','Z','M']){const i=K(k);if(z.keys[(i/5)|0]&(1<<(i%5)))n.push(k)}return n.join(' ')+' | kempston '+z.kempston})()"
        for who, pg, key in (('A держит →', A, 'ArrowRight'), ('B держит ← (раскладка Sinclair 1)', B, 'ArrowLeft'), ('A держит Ctrl', A, 'ControlLeft'), ('B держит Ctrl', B, 'ControlLeft'), ('B держит пробел', B, 'Space'), ('A держит пробел', A, 'Space')):
            await pg.keyboard.down(key); await pg.wait_for_timeout(700)
            print('     localInput у нажавшего:', await pg.evaluate('JSON.stringify(ZXNetApi.localInput())'), 'фокус:', await pg.evaluate('document.activeElement && (document.activeElement.id||document.activeElement.tagName)'))
            seen = set()
            for _ in range(6): seen.add(await A.evaluate(probe)); await A.wait_for_timeout(60)
            await pg.keyboard.up(key); await A.wait_for_timeout(400)
            print('   ' + who.ljust(36), '→ в машине:', sorted(seen))
        await A.screenshot(path=str(O/f'v{GAME}_4_moved_A.png'))
        print('4) рестарт от хоста')
        await A.click('#netRestart'); await A.wait_for_timeout(800)
        fa = await A.evaluate('ZXApp.zx.frameNo'); await A.wait_for_timeout(800)
        print('   A', await info(A), 'кадров за 0,8 с:', await A.evaluate('ZXApp.zx.frameNo') - fa); print('   B', await info(B))
        await B.screenshot(path=str(O/f'v{GAME}_4_restart_B.png'))
        await A.click('.netPlay'); await A.wait_for_timeout(2500)
        print('   снова играем: A', await info(A)); print('                 B', await info(B))
        print('5) рестарт от гостя')
        await B.click('#netRestart'); await A.wait_for_timeout(800)
        print('   A', await info(A)); print('   B', await info(B))
        await A.click('.netPlay'); await A.wait_for_timeout(4000)
        ha = await A.evaluate('__H'); hb = await B.evaluate('__H'); c = [k for k in ha if k in hb]
        print('   после третьего старта: сверок', len(c), 'совпало', sum(ha[k] == hb[k] for k in c), '| выравниваний A/B', await A.evaluate('__rs'), await B.evaluate('__rs'))
        print('6) гость выходит из окна до старта')
        await B.click('#netRestart'); await A.wait_for_timeout(800)
        await B.click('#netSheet header .mini'); await B.wait_for_timeout(150); await B.click('#netConfirm button.on'); await A.wait_for_timeout(900)
        print('   B', await info(B)); print('   A', await info(A), '| слот:', (await A.inner_text('#netBody')).split('\n')[6:8])
        print('\n' + ('\n'.join(logs[:20]) or 'ошибок в консоли нет')); await b1.close(); await b2.close()
asyncio.run(main())
