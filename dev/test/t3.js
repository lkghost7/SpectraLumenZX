const L=require('./lib.js'),fs=require('fs'),zlib=require('zlib');
const z=new Uint8Array(fs.readFileSync(__dirname+'/bumpy.z80'));
let zx=L.Spectrum(L.roms,48000);zx.applySnapshot(L.snapZ80(z));for(let i=0;i<60;i++)zx.frame();
const ref=()=>{const a=L.Spectrum(L.roms,48000);a.loadState(zx.saveState());for(let i=0;i<50;i++)a.frame();return Buffer.from(a.fb.buffer).toString('base64')};
const want=ref();const st=zx.saveState(),c=st.cpu;
// SNA 48
{const s=new Uint8Array(49179);const m=new Uint8Array(49152);m.set(st.pages[5],0);m.set(st.pages[2],16384);m.set(st.pages[0],32768);
 let sp=(c.sp-2)&0xffff;m[sp-0x4000]=c.pc&255;m[sp+1-0x4000]=c.pc>>8;
 s.set([c.i,c.l_,c.h_,c.e_,c.d_,c.c_,c.b_,c.f_,c.a_,c.l,c.h,c.e,c.d,c.c,c.b,c.iy&255,c.iy>>8,c.ix&255,c.ix>>8,c.iff2?4:0,c.r,c.f,c.a,sp&255,sp>>8,c.im,st.border]);s.set(m,27);
 console.log('sna detect',L.detectFormat(s,'x'));const a=L.Spectrum(L.roms,48000);a.applySnapshot(L.snapSNA(s));a.cpu.t=c.t;for(let i=0;i<50;i++)a.frame();
 console.log('sna same picture:',Buffer.from(a.fb.buffer).toString('base64')===want);}
// SZX
{const parts=[Buffer.from('ZXST'),Buffer.from([1,4,1,0])];const ch=(id,d)=>{const h=Buffer.alloc(8);h.write(id);h.writeUInt32LE(d.length,4);parts.push(h,d)};
 const r=Buffer.alloc(37);[c.f,c.a,c.c,c.b,c.e,c.d,c.l,c.h,c.f_,c.a_,c.c_,c.b_,c.e_,c.d_,c.l_,c.h_].forEach((v,i)=>r[i]=v);
 r.writeUInt16LE(c.ix,16);r.writeUInt16LE(c.iy,18);r.writeUInt16LE(c.sp,20);r.writeUInt16LE(c.pc,22);r[24]=c.i;r[25]=c.r;r[26]=c.iff1;r[27]=c.iff2;r[28]=c.im;ch('Z80R',r);
 ch('SPCR',Buffer.from([st.border,0,0,0,0,0,0,0]));
 for(const pg of [5,2,0]){const d=zlib.deflateSync(Buffer.from(st.pages[pg]));ch('RAMP',Buffer.concat([Buffer.from([1,0,pg]),d]));}
 const s=new Uint8Array(Buffer.concat(parts));console.log('szx detect',L.detectFormat(s,'x'));
 const a=L.Spectrum(L.roms,48000);a.applySnapshot(L.snapSZX(s));a.cpu.t=c.t;for(let i=0;i<50;i++)a.frame();
 console.log('szx same picture:',Buffer.from(a.fb.buffer).toString('base64')===want);}
// sound: beeper + AY levels in 128 menu beep / ay test
{const a=L.Spectrum(L.roms,48000);a.reset(128,false);let pk=0;for(let i=0;i<100;i++)a.frame();
 a.bus.outp(0xFFFD,7);a.bus.outp(0xBFFD,0x3E);a.bus.outp(0xFFFD,0);a.bus.outp(0xBFFD,100);a.bus.outp(0xFFFD,8);a.bus.outp(0xBFFD,15);
 let zc=0,prev=0;for(let f=0;f<50;f++){a.frame();for(let i=0;i<a.audioN;i++){const v=a.audioL[i];pk=Math.max(pk,Math.abs(v));if(prev<=0&&v>0)zc++;prev=v;}}
 console.log('AY tone: peak',pk.toFixed(3),'freq≈',zc/ (50*70908/3546900),'Hz (expect',(1773400/16/100).toFixed(0),')');}
