const fs=require('fs'),vm=require('vm');global.self=global;
vm.runInThisContext(fs.readFileSync('../src/lib_pako.js','utf8')+'\n;\n'+fs.readFileSync('../src/lib_utif.js','utf8')+'\n;\n'+fs.readFileSync('../src/lib_fzstd.js','utf8'));
require('../src/codecs.js'); const IO=require('../src/io.js');
const D=process.argv[2]||'/tmp/fx/z3';
const F=async u=>{const p=u.replace('mem://',D+'/'); if(!fs.existsSync(p)) return {ok:false,status:404}; const b=fs.readFileSync(p); return {ok:true,status:200,json:async()=>JSON.parse(b),arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.length)};};
(async()=>{
 const npy=fs.readFileSync(D+'/ref.npy'); const N=2*2*3*70*90; const ref=new Uint16Array(npy.buffer.slice(npy.byteOffset+npy.length-N*2,npy.byteOffset+npy.length));
 let all=true;
 for (const n of fs.readdirSync(D).filter(f=>f.endsWith('.zarr')&&f!=='slide.zarr')) {
  try { const r=await IO.readZarr('mem://'+n,{fetch:F}); let bad=0;
   r.frames.forEach((f,k)=>{ const z=k%3,c=Math.floor(k/3)%2,t=Math.floor(k/6); const off=((t*2+c)*3+z)*70*90; for(let i=0;i<70*90;i++) if(f.raw[i]!==ref[off+i]) bad++; });
   console.log(bad?'FAIL':'PASS',n,'frames',r.frames.length,r.meta.source,JSON.stringify(r.meta.pixel),'z',r.meta.zstep,'bits',r.bits,'mismatch',bad); if(bad) all=false;
  } catch(e){ console.log('FAIL',n,e.message); all=false; }
 }
 console.log(all?'ALL PASS':'SOME FAIL');
})();
