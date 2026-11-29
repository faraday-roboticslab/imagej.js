const fs=require('fs');global.self=global;
const vm=require('vm');vm.runInThisContext(fs.readFileSync('../src/lib_pako.js','utf8')+'\n;\n'+fs.readFileSync('../src/lib_utif.js','utf8'));
global.UTIF=global.UTIF||UTIF;
const IO=require('../src/io.js'); let ok=0,bad=0; const T=(n,c,x)=>{ if(c){ok++;console.log('PASS',n)}else{bad++;console.log('FAIL',n,x||'')}};
const ab=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
for (const f of ['u16_le','u16_be','f32_le','f32_be','u32','ij','ome.ome']) {
  try { const r=IO.readTiff(ab(fs.readFileSync('/tmp/fx/'+f+'.tif')),{}); const fr=r.frames[0];
    console.log(f,r.w,r.h,'pages',r.frames.length,'bits',r.bits,'min/max',r.minv,r.maxv,'meta',JSON.stringify(r.meta));
    T('read '+f, r.frames.length>=1 && (fr.raw||fr.rgba));
  } catch(e){ T('read '+f,false,e.message);} }
// float: compare to numpy
const f32=IO.readTiff(ab(fs.readFileSync('/tmp/fx/f32_be.tif')),{}); const ref=fs.readFileSync('/tmp/fx/f32.npy'); 
const off=ref.length-f32.w*f32.h*4; const rv=new Float32Array(ref.buffer.slice(ref.byteOffset+off,ref.byteOffset+ref.length));
let md=0; for(let i=0;i<rv.length;i++) md=Math.max(md,Math.abs(rv[i]-f32.frames[0].raw[i])); T('float32 BE == numpy',md<1e-6,md);
// write/read roundtrip
const a=new Float32Array(30*20).map((_,i)=>i*0.37-5), b=new Float32Array(30*20).map((_,i)=>i*0.1);
const t=IO.writeTiff([a,b],30,20,{resolution:2,unit:'µm',zstep:0.5}); fs.writeFileSync('/tmp/fx/out_f32.tif',t);
const rr=IO.readTiff(ab(Buffer.from(t)),{}); T('roundtrip pages',rr.frames.length===2); let m2=0; for(let i=0;i<a.length;i++) m2=Math.max(m2,Math.abs(a[i]-rr.frames[0].raw[i])); T('roundtrip float',m2<1e-6,m2);
const u=new Uint16Array(600).map((_,i)=>i*50); const t2=IO.writeTiff([u],30,20,{}); fs.writeFileSync('/tmp/fx/out_u16.tif',t2); const r2=IO.readTiff(ab(Buffer.from(t2)),{}); T('u16 roundtrip',r2.frames[0].raw[599]===29950);
const z=IO.zip([{name:'a.txt',data:IO.utf8('héllo')},{name:'d/b.bin',data:new Uint8Array([1,2,3])}]); fs.writeFileSync('/tmp/fx/t.zip',z);
console.log(bad?'FAILS '+bad:'ALL PASS '+ok);
