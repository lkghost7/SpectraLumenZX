const L=require('/home/claude/src/ZX/dev/test/lib.js'),fs=require('fs');
const [id,addrS,playV,seeds,N]=[process.argv[2],process.argv[3],+process.argv[4],+process.argv[5]||4,+process.argv[6]||20000];
const addr=parseInt(addrS,16);
const D=new Uint8Array(fs.readFileSync('/home/claude/src/ZX/dev/netgames/'+id+'.z80'));
const NR=eval(fs.readFileSync('/home/claude/src/ZX/dev/src/netready.js','utf8').replace('const NETREADY =','(').replace(/;\s*$/,')'));
const K=L.ZX_KEY_ID;
const DEV={kempston:{up:8,down:4,left:2,right:1,fire:16},sinclair1:{left:'6',right:'7',down:'8',up:'9',fire:'0'},sinclair2:{left:'1',right:'2',down:'3',up:'4',fire:'5'}};
const devs={barbarian:['sinclair1','sinclair2'],xecutor:['sinclair1','sinclair2'],ikari:['kempston','sinclair1']}[id];
function boot(){const R=JSON.parse(NR[id]);const zx=L.Spectrum(L.roms,48000);zx.applySnapshot(L.snapZ80(D));const cur=zx.saveState();
 Object.assign(cur,{model:R.m,cpu:R.cpu,border:R.border,p7ffd:R.p7ffd,lastFE:R.lastFE,ramMask:R.ramMask,ay:R.ay,frameNo:0});
 cur.pages=R.pg.map(x=>x?new Uint8Array(Buffer.from(x,'base64')):undefined);zx.loadState(cur);zx.video=true;zx.sound=false;return zx;}
let s=1;const rnd=()=>{s=(s*1103515245+12345)&0x7fffffff;return s/0x7fffffff;};
for(let sd=1;sd<=seeds;sd++){s=sd*7919;const zx=boot();const hold=[0,0],dur=[0,0];const vals={};let first=-1;
 for(let f=1;f<=N;f++){
  zx.keys.fill(0);zx.kempston=0;
  for(let p=0;p<2;p++){if(dur[p]--<=0){hold[p]=(rnd()*32)|0;dur[p]=5+((rnd()*40)|0);}
   const d=DEV[devs[p]],r=['up','down','left','right','fire'];r.forEach((n,i)=>{if(hold[p]&(1<<i)){const t=d[n];if(typeof t==='number')zx.kempston|=t;else zx.setKey(K[t],true);}});}
  zx.frame();const v=zx.mem(addr);vals[v]=(vals[v]||0)+1;
  if(v!==playV&&first<0){first=f;L.png(zx,`/home/claude/t/nr/val_${id}_${sd}.png`);}
 }
 console.log(id,'прогон',sd,'первое отклонение на кадре',first,'значения',JSON.stringify(vals));}
