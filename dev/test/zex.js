const {Z80}=require('../src/z80.js');const fs=require('fs');
const m=new Uint8Array(65536);const prog=fs.readFileSync(process.argv[2]);m.set(prog,0x100);
m[0]=0xC3;m[1]=0;m[2]=0xF0; m[5]=0xC9; m[6]=0;m[7]=0xF0; m[0xF000]=0x76;
let out='';
const cpu=Z80({rd:a=>m[a],wr:(a,v)=>{m[a]=v},inp:()=>0xFF,outp:()=>{},trap:()=>{
  const s=cpu.getState();
  if(s.c===2) out+=String.fromCharCode(s.e); else if(s.c===9){let a=(s.d<<8)|s.e;while(m[a]!==36){out+=String.fromCharCode(m[a]);a=(a+1)&0xffff;}}
  if(out.includes('\n')){process.stdout.write(out);out='';}
  return false;}});
cpu.setState({pc:0x100,sp:0xF000});cpu.trapPC=5;
const t0=Date.now();let tot=0;
for(;;){cpu.t=0;cpu.run(1e7);tot+=cpu.t;const s=cpu.getState();if(s.halted||s.pc===0xF000||s.pc===0xF001)break;}
process.stdout.write(out+'\n');console.log('T=',tot,'sec',(Date.now()-t0)/1000,'MHz',tot/(Date.now()-t0)/1000);
