// ищем байт памяти: во время игры никогда не равен V, а с момента «GAME OVER» и дальше всё время равен V
const L=require('/home/claude/src/ZX/dev/test/lib.js'),fs=require('fs');
const [id,G,len,margin]=[process.argv[2],+process.argv[3],+process.argv[4],+process.argv[5]||60];
const D=new Uint8Array(fs.readFileSync('/home/claude/src/ZX/dev/netgames/'+id+'.z80'));
const NR=eval(fs.readFileSync('/home/claude/src/ZX/dev/src/netready.js','utf8').replace('const NETREADY =','(').replace(/;\s*$/,')'));
function boot(){const R=JSON.parse(NR[id]);const zx=L.Spectrum(L.roms,48000);zx.applySnapshot(L.snapZ80(D));const cur=zx.saveState();
 Object.assign(cur,{model:R.m,cpu:R.cpu,border:R.border,p7ffd:R.p7ffd,lastFE:R.lastFE,ramMask:R.ramMask,ay:R.ay,frameNo:0});
 cur.pages=R.pg.map(x=>x?new Uint8Array(Buffer.from(x,'base64')):undefined);zx.loadState(cur);zx.video=false;zx.sound=false;return zx;}
const A0=0x5B00,N=0x10000-A0;
const play=new Uint8Array(N*32), overB=new Uint8Array(N*32), ok=new Uint8Array(N).fill(1);
const zx=boot();
for(let f=1;f<G+len;f++){zx.keys.fill(0);zx.kempston=0;zx.frame();
 for(let i=0;i<N;i++){const v=zx.mem(A0+i);
  if(f<G-margin) play[i*32+(v>>3)]|=1<<(v&7);
  else if(f>=G){ overB[i*32+(v>>3)]|=1<<(v&7); }}}
const cand=[];for(let i=0;i<N;i++){const ov=[],pv=[];let clash=false;
 for(let b=0;b<256;b++){const o=overB[i*32+(b>>3)]&(1<<(b&7)),p=play[i*32+(b>>3)]&(1<<(b&7));if(o)ov.push(b);if(p)pv.push(b);if(o&&p)clash=true;}
 if(clash||!ov.length||ov.length>4||pv.length>4)continue;cand.push([A0+i,ov.join('/'),pv.length,pv.join('/')]);}
cand.sort((a,b)=>a[2]-b[2]);
fs.writeFileSync('/home/claude/t/nr/cand_'+id+'.json',JSON.stringify(cand));
console.log(id,'кандидатов',cand.length);console.log(cand.slice(0,40).map(c=>c[0].toString(16)+': конец '+c[1]+' | игра '+c[3]).join('\n'));
