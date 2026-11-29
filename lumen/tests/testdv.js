const fs=require('fs'),vm=require('vm'),path=require('path');global.self=global; const D=fs.existsSync(path.join(__dirname,'formats2.js'))?__dirname+'/':path.join(__dirname,'../src/');const FX=path.join(__dirname,'fixtures/dv/');
vm.runInThisContext(fs.readFileSync(D+'lib_pako.js','utf8')+'\n;\n'+fs.readFileSync(D+'lib_utif.js','utf8')+'\n;\n'+fs.readFileSync(D+'lib_fzstd.js','utf8'));
global.LumenCodecs=require(D+'codecs.js')||global.LumenCodecs; global.LumenIO=require(D+'io.js'); require(D+'formats.js'); require(D+'formats2.js'); const F=global.LumenIO.formats;
const b=fs.readFileSync(FX+'toxo.dv'), buf=b.buffer.slice(b.byteOffset,b.byteOffset+b.length);
let r; try { r=F.read2(buf,'toxo.dv'); } catch(e){ console.log('ERREUR lecture',e.message); process.exit(1); }
const M=r.meta; console.log('LUMEN', r.w, r.h, 'plans', r.frames.length, 'nz',M.nz,'nc',M.nc,'nt',M.nt,'ordre',M.order,'pixel',JSON.stringify(M.pixel),'zstep',M.zstep,'bits',r.bits);
const ref=new Uint16Array(fs.readFileSync(FX+'toxo_ref.bin').buffer.slice(0)); const n=128*128; // référence (C,Z,Y,X)
function planeIndex(M,z,t,c){const dims=M.order.slice(2).split(''),size={Z:M.nz,C:M.nc,T:M.nt};let k=0,mul=1;dims.forEach(d=>{k+=(d==='Z'?z:d==='T'?t:c)*mul;mul*=size[d];});return k;}
let bad=0,tot=0; for(let c=0;c<2;c++)for(let z=0;z<17;z++){ const fr=r.frames[planeIndex(M,z,0,c)]; if(!fr){bad+=n;tot+=n;continue;} for(let i=0;i<n;i++){ if(fr.raw[i]!==ref[(c*17+z)*n+i]) bad++; tot++; } }
const okp=M.pixel&&Math.abs(1/M.pixel.ppu-0.13262000679969788)<1e-9&&Math.abs(M.zstep-0.30000001192092896)<1e-9; console.log(bad===0&&okp?'PASS':'FAIL','DeltaVision réel toxo.dv (2 canaux, 17 plans, 16 bits) :',bad,'valeurs différentes sur',tot,'| pixel',M.pixel?(1/M.pixel.ppu).toFixed(5):null,'µm, pas Z',M.zstep&&M.zstep.toFixed(3),'µm (référence mrc : 0.13262, 0.300)'); if(!(bad===0&&okp)) process.exitCode=1;
/* vue composite (2 canaux, vert et magenta) contre le même mélange additif calculé avec NumPy sur les plans lus par mrc */
{ const IO=global.LumenIO, z=8, pls=[0,1].map(c=>r.frames[planeIndex(M,z,0,c)].raw), o=IO.composite(pls,128,128), cref=new Uint8Array(fs.readFileSync(FX+'composite_z8_ref.bin')); let badc=0, mxc=0; for(let i=0;i<n;i++)for(let k=0;k<3;k++){const d=Math.abs(o[i*4+k]-cref[i*3+k]); if(d>0)badc++; if(d>mxc)mxc=d;}
  console.log(badc===0?'PASS':'FAIL','vue composite du plan Z 9 (vert + magenta) :',badc,'valeurs différentes de la référence NumPy sur',n*3,'(écart max',mxc+')'); if(badc) process.exitCode=1; }
