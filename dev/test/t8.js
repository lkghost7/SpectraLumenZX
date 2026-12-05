const L=require('./lib.js');
for(const k of [1,2,4]){const zx=L.Spectrum(L.roms,48000);zx.reset(48);zx.setCpu(k);zx.video=false;zx.sound=true;
 let t0=zx.cpu.getState().t;zx.frame();const used=zx.cpu.getState().t-t0+69888*k;
 // BASIC speed: count frames until a PAUSE-like loop; simpler: T-states per frame
 console.log('cpuK',k,'T per frame',Math.round(69888*k),'audio samples',zx.audioN,'(должно быть ~960 всегда)');}
// beeper pitch must not change with overclock
for(const k of [1,3]){const zx=L.Spectrum(L.roms,48000);zx.reset(48);zx.setCpu(k);
 [0xF3,0x3E,0x10,0xD3,0xFE,0x06,100,0x10,0xFE,0xAF,0xD3,0xFE,0x06,100,0x10,0xFE,0x18,0xEF].forEach((v,i)=>zx.poke(0x8000+i,v));
 zx.cpu.setState({pc:0x8000});let zc=0,prev=0;for(let f=0;f<50;f++){zx.frame();for(let i=0;i<zx.audioN;i++){const v=zx.audioL[i];if(prev<=0&&v>0)zc++;prev=v;}}
 console.log('cpuK',k,'beeper freq ~',Math.round(zc/(50/50)),'Hz (должна расти вместе с разгоном)');}
