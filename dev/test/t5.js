const L=require('./lib.js');
for(const rate of [22050,44100,48000,96000,176400,192000,384000]){
 const zx=L.Spectrum(L.roms,rate);zx.reset(48);for(let i=0;i<100;i++)zx.frame();
 zx.setKey(L.ZX_KEY_ID['P'],true);let pk=0,nan=0,tot=0;
 zx.bus.outp(0xFFFD,7);zx.bus.outp(0xBFFD,0x3E);zx.bus.outp(0xFFFD,0);zx.bus.outp(0xBFFD,100);zx.bus.outp(0xFFFD,8);zx.bus.outp(0xBFFD,15);
 for(let f=0;f<10;f++){zx.frame();for(let i=0;i<zx.audioN;i++){const v=zx.audioL[i];tot++;if(!(v===v))nan++;else pk=Math.max(pk,Math.abs(v));}}
 console.log(rate,'samples/frame',zx.audioN,'bufLen',zx.audioL.length,'peak',pk.toFixed(3),'NaN',nan,'/',tot);}
