const L=require('./lib.js'),fs=require('fs');const O=__dirname+'/out/';
const u=new Uint8Array(fs.readFileSync('/home/claude/dl/g_fuse/lib/tests/success.udi'));
console.log('udi detect',L.detectFormat(u,'x'));const d=L.diskFromUDI(u);
console.log('cyls',d.cyls,'tracks',d.trk.filter(Boolean).length,'t0 sectors',d.trk[0].map(s=>s.r).join(','),'dir',L.trdDir(d).map(e=>Buffer.from(e.name).toString().trim()+'.'+String.fromCharCode(e.type)).join(' '));
console.log('boot:',L.trdAddBoot(d));
const zx=L.Spectrum(L.roms,48000);zx.reset(128,true,true);zx.insertDisk(d);zx.sound=false;for(let i=0;i<100;i++)zx.frame();
for(const k of [['T'],['CAPS','SYM'],['L'],['1'],['5'],['6'],['1'],['6'],['ENTER']])L.type(zx,k);for(let i=0;i<150;i++)zx.frame();
L.type(zx,['R']);L.type(zx,['ENTER']);for(let i=0;i<600;i++)zx.frame();L.png(zx,O+'udi.png');
// CSW made from the tzx: play pulses of tap through a Tape to produce csw v1 RLE at 44100
const tap=new Uint8Array(fs.readFileSync(__dirname+'/bumpy.tap'));
{const zz=L.Spectrum(L.roms,48000),tp=L.Tape(zz);tp.load(L.tapEntries(tap));tp.auto=false;tp.play();
 const out=[];let last=tp.level,run=0;const step=3500000/44100;let t=0;
 while(tp.playing&&out.length<6e6){t+=step;zz.frameBase=t;tp.sync(t);if(tp.level===last)run++;else{if(run<256&&run>0)out.push(run);else{out.push(0,run&255,(run>>8)&255,(run>>16)&255,run>>>24);}last=tp.level;run=1;}}
 const hdr=new Uint8Array(0x20);hdr.set(Buffer.from('Compressed Square Wave'));hdr[22]=0x1A;hdr[23]=1;hdr[24]=1;hdr[25]=44100&255;hdr[26]=44100>>8;hdr[27]=1;hdr[28]=0;
 const csw=new Uint8Array(hdr.length+out.length);csw.set(hdr);csw.set(out,0x20);fs.writeFileSync(__dirname+'/bumpy.csw',csw);
 console.log('csw bytes',csw.length,'detect',L.detectFormat(csw,'x'));
 const b=L.bootTape(L.cswEntries(csw,L.inflate),128);let f=0;while(!b.tp.ended&&f<40000){L.run(b.zx,b.tp,1);f++;}
 console.log('csw load frames',f,'ended',b.tp.ended);b.zx.video=true;L.run(b.zx,b.tp,150);L.png(b.zx,O+'csw.png');}
