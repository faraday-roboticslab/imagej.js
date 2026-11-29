const fs=require('fs'),vm=require('vm');global.self=global;
vm.runInThisContext(fs.readFileSync('../src/lib_pako.js','utf8')+'\n;\n'+fs.readFileSync('../src/lib_utif.js','utf8')+'\n;\n'+fs.readFileSync('../src/lib_fzstd.js','utf8'));
require('../src/codecs.js'); global.LumenIO=require('../src/io.js'); const W=require('../src/wsi.js');
const src=p=>{const fd=fs.openSync(p,'r'),size=fs.fstatSync(fd).size;return {size,read:async(a,b)=>{b=Math.min(b,size);const B=Buffer.alloc(b-a);fs.readSync(fd,B,0,b-a,a);return B.buffer.slice(B.byteOffset,B.byteOffset+B.length);}}};
const npy=fs.readFileSync('/tmp/wsi/dapi_big.npy'), N=3072*3072, big=new Uint16Array(npy.buffer.slice(npy.byteOffset+npy.length-N*2,npy.byteOffset+npy.length));
(async()=>{ let all=true;
 for (const f of ['dapi_pyramid.ome.tif','dapi_lzw.tif','dapi_zstd.tif']) {
  try{
   const S=await W.openTiff(src('/tmp/wsi/'+f)); await W.estimateRange(S);
   const lv=S.levels.map(l=>l.w+'x'+l.h+'/'+l.tw+'/c'+l.comp).join(' ');
   const cache=W.lru(64); let bad=0;
   const r=await W.region(S,0,700,900,600,500,cache); for(let y=0;y<500;y++)for(let x=0;x<600;x++) if(r.raw[y*600+x]!==big[(900+y)*3072+700+x]) bad++;
   let bad2=0; if(S.levels.length>2){ const r2=await W.region(S,2,100,50,300,200,cache); for(let y=0;y<200;y++)for(let x=0;x<300;x++) if(r2.raw[y*300+x]!==big[((50+y)*4)*3072+(100+x)*4]) bad2++; }
   const ok=!bad&&!bad2; all=all&&ok; console.log(ok?'PASS':'FAIL',f,'levels',lv,'mpp',S.mpp,'range',S.dmin,S.dmax,'mismatch L0',bad,'L2',bad2);
  }catch(e){all=false;console.log('FAIL',f,e.stack.split('\n').slice(0,3).join(' | '));}
 }
 for (const f of ['/tmp/wsi/aperio_rgb.svs','/tmp/gh/openslide_openslide-python/tests/fixtures/small.svs']) { const S=await W.openTiff(src(f)); console.log('INFO',f.split('/').pop(),S.levels.map(l=>l.w+'x'+l.h+' tile '+l.tw+' c'+l.comp+' ph'+l.photo+' jt'+(l.jt?l.jt.length:0)).join(' | '),'mpp',S.mpp,'mag',S.mag); }
 console.log(all?'ALL PASS':'SOME FAIL');
})();
