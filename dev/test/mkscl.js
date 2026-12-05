const fs=require('fs');const num=v=>[...String(v)].map(c=>c.charCodeAt(0)).concat([0x0E,0,0,v&255,v>>8,0]);
const body=[0xE7,...num(1),0x3A,0xF5,0x22,...Buffer.from('HELLO FROM TR-DOS DISK'),0x22,0x3A,0xF2,...num(0)];
const prog=[0,10,(body.length+1)&255,0,...body,0x0D];const h=new Uint8Array(14);h.set(Buffer.from('GAME    '));h[8]=0x42;h[9]=prog.length;h[11]=prog.length;h[13]=1;
const d=new Uint8Array(256);d.set(prog);d.set([0x80,0xAA,10,0],prog.length);
fs.writeFileSync(__dirname+'/game.scl',Buffer.from([...Buffer.from('SINCLAIR'),1,...h,...d,0,0,0,0]));
