const L=require('./lib.js'),fs=require('fs');const {Smoother}=require('../src/smooth.js');const O=__dirname+'/out/';
const tap=new Uint8Array(fs.readFileSync(__dirname+'/bumpy.tap'));
const {zx,tp}=L.bootTape(L.tapEntries(tap),128);
let f=0;while(!tp.ended&&f<20000){L.run(zx,tp,1);f++;}
zx.video=true;L.run(zx,tp,120);
L.type(zx,['1']);L.run(zx,tp,60);L.type(zx,['0']);L.run(zx,tp,120);   // 1 player, keyboard
const S=Smoother(320,240);
zx.kempston=1;                       // держим "вправо"
for(const k of ['Q','P','O','A','5','8'])zx.setKey(L.ZX_KEY_ID[k],false);
zx.setKey(L.ZX_KEY_ID['P'],true);    // вправо на клавиатуре
let moved=[],t0=Date.now(),N=90;
for(let i=0;i<N;i++){zx.frame();tp.frameEnd();S.push(zx.fb);S.frame(0.5,false);moved.push(S.moved);}
console.log('оценка+кадр:',((Date.now()-t0)/N).toFixed(1),'мс; блоков в движении: мин',Math.min(...moved),'макс',Math.max(...moved),'сред',Math.round(moved.reduce((a,b)=>a+b)/N));
const prev=S.prev.slice(),cur=S.cur.slice();
const mk=(buf,name)=>{const z2={fb:buf};L.png(z2,O+name);};
mk(prev,'sm_prev.png');mk(S.frame(0.25,false).slice(),'sm_025.png');mk(S.frame(0.5,false).slice(),'sm_050.png');mk(cur,'sm_cur.png');
// сколько пикселей отличается между соседними кадрами и между кадром и промежуточным
const diff=(a,b)=>{let n=0;for(let i=0;i<a.length;i++)if(a[i]!==b[i])n++;return n;};
console.log('различий prev↔cur',diff(prev,cur),'| prev↔0.25',diff(prev,S.frame(0.25,false)),'| 0.5↔cur',diff(S.frame(0.5,false),cur));
const mv=[];for(let i=0;i<S.mvx.length;i++)if(S.mvx[i]||S.mvy[i])mv.push(S.mvx[i]+','+S.mvy[i]);
const h={};mv.forEach(v=>h[v]=(h[v]||0)+1);console.log('векторы:',JSON.stringify(Object.entries(h).sort((a,b)=>b[1]-a[1]).slice(0,5)));
