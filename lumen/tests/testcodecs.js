const fs=require('fs');global.self=global;global.pako=require('../src/lib_pako.js');global.fzstd=require('../src/lib_fzstd.js');
require('../src/codecs.js');
const cs=require('/tmp/bl/cases.json'); let ok=0, bad=[];
for(const c of cs){ try{ const e=Buffer.from(c.enc,'base64'), r=Buffer.from(c.raw,'base64'); const d=Z.numcodec(new Uint8Array(e.buffer,e.byteOffset,e.length),c.cfg); if(Buffer.compare(Buffer.from(d),r)===0) ok++; else bad.push(c.name+' mismatch');}catch(x){bad.push(c.name+' '+x.message)} }
console.log(bad.join('\n')); console.log(ok===cs.length?'ALL PASS '+ok:'FAIL '+ok+'/'+cs.length);
