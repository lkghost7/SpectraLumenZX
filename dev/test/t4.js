const L=require('./lib.js');const zx=L.Spectrum(L.roms,48000);zx.reset(48);for(let i=0;i<100;i++)zx.frame();
let pk=0,nz=0;zx.setKey(L.ZX_KEY_ID['P'],true);
for(let f=0;f<10;f++){zx.frame();for(let i=0;i<zx.audioN;i++){const v=Math.abs(zx.audioL[i]);pk=Math.max(pk,v);if(v>0.01)nz++;}}
console.log('keyclick peak',pk,'samples',nz);
// direct beeper square 1kHz
let c=0;const o=zx.bus.outp;pk=0;
for(let f=0;f<5;f++){zx.frame();} 
