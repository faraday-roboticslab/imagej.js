const fs=require('fs'),vm=require('vm');global.self=global;
vm.runInThisContext(fs.readFileSync('../src/lib_pako.js','utf8')+'\n;\n'+fs.readFileSync('../src/lib_utif.js','utf8')+'\n;\n'+fs.readFileSync('../src/lib_fzstd.js','utf8'));
require('../src/codecs.js'); global.LumenIO=require('../src/io.js'); const F=require('../src/formats.js');
const refs=JSON.parse(fs.readFileSync('/tmp/fref/refs.json')); let all=true;
for (const [k,r] of Object.entries(refs)) {
  try {
    const b=fs.readFileSync(r.file), buf=b.buffer.slice(b.byteOffset,b.byteOffset+b.length);
    const info=F.read(buf,r.file,{series:r.series||0});
    const ref=new Float32Array(fs.readFileSync('/tmp/fref/'+k+'.bin').buffer.slice(0)); const [h,w]=r.shape.slice(-2), ch3=r.shape.length===3;
    let bad=0, tot=0; const nOk=info.frames.length===r.n && info.w===w && info.h===h;
    if (nOk) info.frames.forEach((f,i)=>{ for(let p=0;p<w*h;p++){ const v= f.raw? f.raw[p] : f.rgba[p*4]; const rv= ch3? ref[(i*w*h+p)*3+0] : ref[i*w*h+p]; tot++; if(Math.abs(v-rv)>1e-3) bad++; } });
    const ok=nOk && bad/tot<0.002; if(!ok) all=false;
    console.log(ok?'PASS':'FAIL',k,'frames',info.frames.length,'/',r.n,'size',info.w+'x'+info.h,'/',w+'x'+h,'bits',info.bits,'Z',info.meta.nz,'C',info.meta.nc,'T',info.meta.nt,'px',info.meta.pixel&&(1/info.meta.pixel.ppu).toPrecision(5),'dz',info.meta.zstep&&info.meta.zstep.toPrecision(4),'mismatch',bad+'/'+tot, r.scale?('ref scale '+JSON.stringify(r.scale)):'', r.vox?('ref vox '+JSON.stringify(r.vox)):'');
  } catch(e){ all=false; console.log('FAIL',k,e.stack.split('\n').slice(0,2).join(' | ')); }
}
console.log(all?'ALL PASS':'SOME FAIL');
