import asyncio, pathlib, sys, random, time
from playwright.async_api import async_playwright
HTML = pathlib.Path(sys.argv[1]).resolve().as_uri(); O = pathlib.Path('/home/claude/t/out'); O.mkdir(exist_ok=True)
random.seed(1)
NET = {'loss': 0.0, 'lo': 30, 'hi': 60, 'down': set()}   # down: страницы без связи
FAKE = r"""
window.__mkFake = (me) => {
 const S = {Error:-1, ConnectedToMaster:4, JoinedLobby:5, Joined:8, Disconnected:10};
 class C {
   constructor(){ window.__C = this; this._room=null; this._n=1; this.st=0; }
   _set(s){ this.st=s; this.onStateChange(s); }
   state(){ return this.st }
   connectToRegionMaster(){ setTimeout(()=>this._set(S.JoinedLobby),10); }
   isConnectedToMaster(){return this.st===S.JoinedLobby}
   isJoinedToRoom(){return this.st===S.Joined}
   myRoomActorCount(){return this._n}
   myActor(){return {actorNr: me, setName(){}}}
   createRoom(name, o){ this._room={name, props:o.customGameProperties}; window.__ttl=o.playerTTL; netSend({t:'room', name, props:o.customGameProperties}); setTimeout(()=>{this._set(S.Joined);this.onJoinRoom(true)},10); }
   joinRoom(name){ this._room={name, props:(window.__rooms||{})[name]}; this._n=2; setTimeout(()=>{this._set(S.Joined);this.onJoinRoom(false); netSend({t:'join'})},10); }
   myRoom(){ const r=this._room; return {getCustomProperty:k=>r.props[k]}; }
   raiseEvent(ev,d){ if (this.st!==S.Joined) throw new Error('not joined'); netSend({t:'ev', ev, d: JSON.parse(JSON.stringify(d))}); }
   availableRooms(){ return Object.entries(window.__rooms||{}).map(([n,p])=>({name:n, playerCount:1, getCustomProperty:k=>p[k]})); }
   leaveRoom(){ netSend({t:'leave'}); this._room=null; this.st=S.JoinedLobby; }
   disconnect(){ if (this.st===S.Joined) netSend({t:'drop'}); this._set(S.Disconnected); }
   reconnectAndRejoin(){ window.__rejoins=(window.__rejoins||0)+1;
     if (this.st!==S.Disconnected && this.st!==S.Error) return false;
     setTimeout(()=>{ if (window.__down) { this._set(S.Error); this._set(S.Disconnected); return; }
       this._set(S.Joined); this.onJoinRoom(false); netSend({t:'rejoin'}); }, 300); return true; }
   _cut(){ this._set(S.Error); this._set(S.Disconnected); }
 }
 C.State = S;
 window.Photon = {ConnectionProtocol:{Wss:1}, LoadBalancing:{LoadBalancingClient:C}};
 window.__rx = m => { const c = window.__C;
   if (m.t==='room') { (window.__rooms=window.__rooms||{})[m.name]=m.props; return; }
   if (!c || c.st!==S.Joined) return;
   if (m.t==='join' || m.t==='rejoin') { c._n=2; c.onActorJoin({actorNr: 99}); }
   else if (m.t==='ev') c.onEvent(m.ev, m.d);
   else if (m.t==='leave') { c._n=1; c.onActorLeave({actorNr:99}); }
   else if (m.t==='drop') { c.onActorSuspend({actorNr:99}); }
   else if (m.t==='ttl') { c._n=1; c.onActorLeave({actorNr:99}); } };
};
// случайные нажатия: стрелки и огонь
window.__press = () => { const keys=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','ControlLeft','KeyW','KeyA'];
  window.__pi = setInterval(()=>{ const k=keys[Math.random()*keys.length|0];
    dispatchEvent(new KeyboardEvent('keydown',{code:k,key:k,bubbles:true}));
    setTimeout(()=>dispatchEvent(new KeyboardEvent('keyup',{code:k,key:k,bubbles:true})), 40+Math.random()*300); }, 90); };
// замер: самая долгая остановка кадров
window.__mon = () => { window.__gap=0; let lf=ZXApp.zx.frameNo, lt=performance.now();
  window.__mi = setInterval(()=>{ const f=ZXApp.zx.frameNo, t=performance.now(); if (f!==lf){lf=f;lt=t;} else window.__gap=Math.max(window.__gap,t-lt); },20); };
"""
async def main():
    async with async_playwright() as p:
        L = lambda: p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
        b1 = await L(); b2 = await L()
        A = await b1.new_page(viewport={'width':1000,'height':800}); B = await b2.new_page(viewport={'width':1000,'height':800})
        logs=[]; sent={'A':0,'B':0,'lost':0}
        for name, pg, other in (('A',A,lambda: B),('B',B,lambda: A)):
            pg.on('pageerror', lambda e, n=name: logs.append(n+' PAGEERROR '+str(e)))
            pg.on('console', lambda m, n=name: logs.append(n+' '+m.type+': '+m.text[:200]) if m.type=='error' else None)
            async def fwd(src, msg, o=other, n=name):
                if msg.get('t')=='ev': sent[n]+=1
                if n in NET['down'] or (n=='A' and 'B' in NET['down']) or (n=='B' and 'A' in NET['down']):
                    if msg.get('t') in ('ev',): sent['lost']+=1; return
                if msg.get('t')=='ev' and random.random()<NET['loss']: sent['lost']+=1; return
                await asyncio.sleep(random.uniform(NET['lo'],NET['hi'])/1000)
                try: await o().evaluate('m=>window.__rx&&window.__rx(m)', msg)
                except Exception as e: pass
            await pg.expose_binding('netSend', fwd)
        for i,pg in enumerate((A,B)):
            await pg.goto(HTML); await pg.wait_for_timeout(800)
            await pg.evaluate(FAKE); await pg.evaluate(f'__mkFake({i+1})')
            await pg.evaluate("(()=>{const h=ZXNetApi.hash;window.__H={};ZXNetApi.hash=()=>{const v=h();__H[ZXApp.zx.frameNo]=v;return v};window.__resync=0;const l=ZXNetApi.netLoad;ZXNetApi.netLoad=s=>{__resync++;return l(s)};const sv=ZXNetApi.netSave;ZXNetApi.netSave=()=>{__resync++;return sv()}})()")
        await A.keyboard.press('Control+KeyN'); await A.wait_for_timeout(200)
        await A.click('.netCard >> nth=0'); await A.click('text=Создать комнату'); await A.click('text=Создать без пароля'); await A.wait_for_timeout(300)
        print('playerTTL комнаты:', await A.evaluate('window.__ttl'))
        await B.keyboard.press('Control+KeyN'); await B.wait_for_timeout(200)
        await B.click('text=Обновить список'); await B.wait_for_timeout(300); await B.click('.netRoom >> nth=0'); await B.wait_for_timeout(500)
        await A.evaluate("document.querySelector('.netRdy').click()"); await B.evaluate("document.querySelector('.netRdy').click()"); await A.wait_for_timeout(1700)
        await A.evaluate("document.querySelector('.netPlay').click()"); await A.wait_for_timeout(1500)
        async def snap(tag):
            r=[]
            for pg in (A,B): r.append(await pg.evaluate("({f:ZXApp.zx.frameNo, gap:Math.round(window.__gap||0), act:ZXNet.active(), hud:(document.querySelector('#netHud')||{}).textContent, msg:document.querySelector('#netMsg').textContent, resync:__resync})"))
            ha = await A.evaluate('__H'); hb = await B.evaluate('__H'); c=[k for k in ha if k in hb]
            print(f'[{tag}] A={r[0]}\n{" "*len(tag)}   B={r[1]}\n{" "*len(tag)}   сверок {len(c)}, совпало {sum(ha[k]==hb[k] for k in c)}')
        async def phase(sec):
            f0=[await A.evaluate('ZXApp.zx.frameNo'), await B.evaluate('ZXApp.zx.frameNo')]
            for pg in (A,B): await pg.evaluate('window.__gap=0')
            await A.wait_for_timeout(sec*1000)
            f1=[await A.evaluate('ZXApp.zx.frameNo'), await B.evaluate('ZXApp.zx.frameNo')]
            print(f'   кадров/с A {(f1[0]-f0[0])/sec:.1f}  B {(f1[1]-f0[1])/sec:.1f}')
        for pg in (A,B): await pg.evaluate('__press(); __mon()')

        print('\n1) хорошая связь 30–60 мс, 20 с'); await phase(20); await snap('1')
        NET.update(loss=0.10, lo=30, hi=180)
        print('\n2) плохая связь: 30–180 мс с разбросом, теряется 10% пакетов, 30 с'); await phase(30); await snap('2')
        NET.update(loss=0.0, lo=30, hi=60)
        print('\n3) у B окно «свёрнуто» (нет requestAnimationFrame), 15 с')
        await B.evaluate('window.requestAnimationFrame=()=>0'); await A.wait_for_timeout(300)
        await phase(15); await snap('3')
        print('\n4) у B пропала связь на 6 с, потом вернулась')
        NET['down'].add('B'); await B.evaluate('window.__down=true; __C._cut()')
        await A.wait_for_timeout(2500); await snap('4 во время обрыва')
        await A.screenshot(path=str(O/'s4_A_wait.png')); await B.screenshot(path=str(O/'s4_B_reconn.png'))
        await A.wait_for_timeout(3500); NET['down'].discard('B'); await B.evaluate('window.__down=false')
        await A.wait_for_timeout(4000); print('   попыток переподключения у B:', await B.evaluate('__rejoins'))
        await phase(10); await snap('4 после')
        print('\n5) у B связь пропала насовсем')
        NET['down'].add('B'); await B.evaluate('window.__down=true; __C._cut()')
        await A.wait_for_timeout(19500)
        await A.evaluate("__rx({t:'ttl'})")          # сервер по истечении TTL сообщает, что B ушёл
        await A.wait_for_timeout(500); await snap('5')
        await B.screenshot(path=str(O/'s5_B.png'))
        print('\nсобытий отправлено A', sent['A'], 'B', sent['B'], 'потеряно', sent['lost'])
        print('\n'.join(logs[:20]) or 'ошибок в консоли нет'); await b1.close(); await b2.close()
asyncio.run(main())
