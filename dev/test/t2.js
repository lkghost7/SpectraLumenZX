const L=require('./lib.js'),fs=require('fs');const O=__dirname+'/out/';
const zip=new Uint8Array(fs.readFileSync(__dirname+'/bumpy.zip'));
console.log(L.detectFormat(zip,'a'));const list=L.zipList(zip);console.log(list.map(e=>e.name+' '+e.size));
const tzx=list[0].read();console.log(L.detectFormat(tzx,list[0].name),tzx.length);
const ent=L.tzxEntries(tzx,L.inflate);console.log(ent.map(e=>e.k+(e.std?'*':'')).join(' '));
const t0=Date.now();const {zx,tp}=L.bootTape(ent,128);let f=0,tf=0;
while(!tp.ended&&f<40000){L.run(zx,tp,1);f++;if(tp.turbo)tf++;}
console.log('frames',f,'turbo frames',tf,'ended',tp.ended,'ms',Date.now()-t0,'emulated sec',f/50);
zx.video=true;L.run(zx,tp,200);L.png(zx,O+'tzx.png');
// idle: no false autoplay in menu
const st=zx.saveState();zx.loadState(st);L.run(zx,tp,50);L.png(zx,O+'tzx2.png');
