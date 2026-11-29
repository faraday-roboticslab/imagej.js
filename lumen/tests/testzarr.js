const fs=require('fs'),vm=require('vm');global.self=global;
vm.runInThisContext(fs.readFileSync('../src/lib_pako.js','utf8')+'\n;\n'+fs.readFileSync('../src/lib_utif.js','utf8')+'\n;\n'+fs.readFileSync('../src/lib_fzstd.js','utf8'));
require('../src/codecs.js');
const IO=require('../src/io.js');
(async()=>{
 const npy=fs.readFileSync('/tmp/fx/zarrs/ref.npy'); const ref=new Uint16Array(npy.buffer.slice(npy.byteOffset+npy.length-2*2*3*70*90*2,npy.byteOffset+npy.length)); // t c z y x
 for (const n of ['zlib','raw','blosc']) {
  try { const r=await IO.readZarr('http://localhost:8777/zarrs/'+n+'.zarr',{}); let bad=0;
   r.frames.forEach((f,k)=>{ const z=k%3,c=Math.floor(k/3)%2,t=Math.floor(k/6); const off=((t*2+c)*3+z)*70*90; for(let i=0;i<70*90;i++) if(f.raw[i]!==ref[off+i]) bad++; });
   console.log(n,'frames',r.frames.length,'meta',JSON.stringify(r.meta),'bits',r.bits,'mismatch px',bad);
  } catch(e){ console.log(n,'ERR',e.message); }
 }
})();
