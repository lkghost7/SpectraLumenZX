const L=require('./lib.js'),fs=require('fs');const O=__dirname+'/out/';
// BASIC: 10 BORDER 2: PRINT "DISK OK"   (tokens: BORDER E7, PRINT F5)
const num=v=>[...String(v)].map(c=>c.charCodeAt(0)).concat([0x0E,0,0,v&255,v>>8,0]);
const body=[0xE7,...num(2),0x3A,0xF5,0x22,...Buffer.from('DISK OK'),0x22];
const prog=[0,10,(body.length+1)&255,0,...body,0x0D];
const mk=(name)=>{const h=new Uint8Array(14);h.set(Buffer.from((name+'        ').slice(0,8)));h[8]=0x42;h[9]=prog.length;h[11]=prog.length;h[13]=1;
 const d=new Uint8Array(256);d.set(prog);d.set([0x80,0xAA,10,0],prog.length);return {h,d}};
function scl(name){const f=mk(name);const o=[...Buffer.from('SINCLAIR'),1,...f.h,...f.d];return new Uint8Array(o.concat([0,0,0,0]));}
function boot(disk,keys){const zx=L.Spectrum(L.roms,48000);zx.reset(128,true,true);zx.insertDisk(disk);zx.sound=false;
 for(let i=0;i<100;i++)zx.frame();
 for(const k of [['T'],['CAPS','SYM'],['L'],['1'],['5'],['6'],['1'],['6'],['ENTER']])L.type(zx,k);
 for(let i=0;i<150;i++)zx.frame();
 if(keys){for(const k of keys)L.type(zx,k);for(let i=0;i<200;i++)zx.frame();}
 return zx;}
let d=L.diskFromSCL(scl('boot'));console.log('dir',L.trdDir(d).map(e=>Buffer.from(e.name).toString()+String.fromCharCode(e.type)));
let zx=boot(d);L.png(zx,O+'dos_boot_auto.png');console.log('border after auto',zx.getBorder(),'dos',zx.cpu.dos);
zx=boot(L.diskFromSCL(scl('boot')),[['R'],['ENTER']]);L.png(zx,O+'dos_boot_run.png');console.log('border after RUN',zx.getBorder());
d=L.diskFromSCL(scl('GAME'));console.log('addBoot ->',L.trdAddBoot(d),L.trdDir(d).map(e=>Buffer.from(e.name).toString()));
zx=boot(d,[['R'],['ENTER']]);L.png(zx,O+'dos_game.png');console.log('border injected boot',zx.getBorder());
