const L=require('./lib.js'),fs=require('fs');const O=__dirname+'/out/';
let zx=L.Spectrum(L.roms,48000);zx.reset(48);for(let i=0;i<120;i++)zx.frame();L.png(zx,O+'boot48.png');
zx.reset(128);for(let i=0;i<150;i++)zx.frame();L.png(zx,O+'boot128.png');
// tap via trap
const tap=new Uint8Array(fs.readFileSync(__dirname+'/bumpy.tap'));
console.log('detect',L.detectFormat(tap,'x.bin'));
for(const model of [48,128]){let t0=Date.now();const {zx,tp}=L.bootTape(L.tapEntries(tap),model);let f=0;
 while(!tp.ended&&f<20000){L.run(zx,tp,1);f++;}
 console.log('tap',model,'frames',f,'ended',tp.ended,'ms',Date.now()-t0,'idx',tp.idx,'/',tp.entries.length);
 zx.video=true;L.run(zx,tp,200);L.png(zx,O+'tap'+model+'.png');}
// z80
const z=new Uint8Array(fs.readFileSync(__dirname+'/bumpy.z80'));const s=L.snapZ80(z);console.log('z80 model',s.model,'pc',s.cpu.pc.toString(16));
zx=L.Spectrum(L.roms,48000);zx.applySnapshot(s);for(let i=0;i<100;i++)zx.frame();L.png(zx,O+'z80.png');
let mx=0;for(let i=0;i<zx.audioN;i++)mx=Math.max(mx,Math.abs(zx.audioL[i]));console.log('audioN',zx.audioN,'peak',mx);
