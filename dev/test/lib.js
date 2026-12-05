const fs=require('fs'),vm=require('vm'),zlib=require('zlib'),path=require('path');
const S=path.join(__dirname,'../src/');
const code=['z80','machine','tape','beta','formats'].map(f=>fs.readFileSync(S+f+'.js','utf8').replace('"use strict";','')).join('\n')+
 '\n;({Z80,Spectrum,Tape,tapEntries,tzxEntries,isTap,inflate,zipList,snapZ80,snapSNA,snapSZX,snapSCR,detectFormat,ZX_KEY_ID,Beta,diskFromTRD,diskFromSCL,diskFromHobeta,diskFromFDI,diskFromUDI,trdBuild,trdAddBoot,trdDir,isHobeta,snapSP,cswEntries,PLAY_EXT})';
const g=vm.runInThisContext(code);
const roms={r48:new Uint8Array(fs.readFileSync(S+'../rom/zx48.rom')),r128:new Uint8Array(fs.readFileSync(S+'../rom/zx128.rom')),trdos:new Uint8Array(fs.readFileSync(S+'../rom/trdos.rom'))};
function png(zx,file){const w=320,h=240,raw=Buffer.alloc((w*4+1)*h);const b=Buffer.from(zx.fb.buffer);
 for(let y=0;y<h;y++){raw[y*(w*4+1)]=0;b.copy(raw,y*(w*4+1)+1,y*w*4,(y+1)*w*4);}
 const crc=buf=>{let c,t=crc.t||(crc.t=[...Array(256)].map((_,n)=>{c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;return c>>>0}));c=~0;for(const x of buf)c=t[(c^x)&255]^(c>>>8);return (~c)>>>0};
 const ch=(t,d)=>{const l=Buffer.alloc(4);l.writeUInt32BE(d.length);const td=Buffer.concat([Buffer.from(t),d]);const c=Buffer.alloc(4);c.writeUInt32BE(crc(td));return Buffer.concat([l,td,c])};
 const ih=Buffer.alloc(13);ih.writeUInt32BE(w,0);ih.writeUInt32BE(h,4);ih[8]=8;ih[9]=6;
 const data=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),ch('IHDR',ih),ch('IDAT',zlib.deflateSync(raw)),ch('IEND',Buffer.alloc(0))]);
 if(file)fs.writeFileSync(file,data);
 return data;}
// same start-up logic as the app (kept in sync with app.js startTape)
function type(zx,keys){for(const k of keys)zx.setKey(g.ZX_KEY_ID[k],true);for(let i=0;i<4;i++)zx.frame();zx.keys.fill(0);for(let i=0;i<8;i++)zx.frame();}
function bootTape(entries,model){const zx=g.Spectrum(roms,48000);const tp=g.Tape(zx);zx.tape=tp;zx.onTrap=tp.trap;zx.cpu.trapPC=0x556;
 zx.reset(model,true);tp.load(entries);zx.video=false;zx.sound=false;for(let i=0;i<100;i++)zx.frame();
 type(zx,['J']);type(zx,['SYM','P']);type(zx,['SYM','P']);type(zx,['ENTER']);return {zx,tp};}
function run(zx,tp,n){for(let i=0;i<n;i++){zx.frame();if(tp)tp.frameEnd();}}
// The app's TR-DOS startup on the default Pentagon model.
function bootTRD(data, spectrum = g.Spectrum) {
  const disk = g.diskFromTRD(data);
  if (!disk.trk.some(track => track?.length)) throw new Error('TRD has no sectors');
  const autorun = g.trdAddBoot(disk);
  const zx = spectrum(roms, 48000);
  zx.reset(128, true, true);
  zx.insertDisk(disk); zx.video = false; zx.sound = false;
  run(zx, null, 100);
  for (const keys of [['T'], ['CAPS','SYM'], ['L'], ['1'], ['5'], ['6'], ['1'], ['6'], ['ENTER']]) type(zx, keys);
  run(zx, null, 120);
  if (autorun) { type(zx, ['R']); type(zx, ['ENTER']); }
  return zx;
}
module.exports={...g,roms,png,bootTape,bootTRD,run,type};
