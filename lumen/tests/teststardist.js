// Post-traitement StarDist JS comparé aux étiquettes de la bibliothèque Python officielle (mêmes cartes prob/dist)
const fs=require('fs'),vm=require('vm');global.self=global;
vm.runInThisContext(fs.readFileSync('../src/lib_pako.js','utf8')+'\n;\n'+fs.readFileSync('../src/lib_utif.js','utf8'));
require('../src/codecs.js'); const IO=require('../src/io.js'), C=require('../src/core.js');
const R=JSON.parse(fs.readFileSync('/tmp/sdref/refs.json')); let all=true;
const f32=p=>{const b=fs.readFileSync(p);return new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));};
function match(A,B,n){ // F1 à IoU 0.5 entre deux cartes d'étiquettes
  const aA={},aB={},inter={}; for(let i=0;i<n;i++){const a=A[i],b=B[i]; if(a)aA[a]=(aA[a]||0)+1; if(b)aB[b]=(aB[b]||0)+1; if(a&&b){const k=a+'_'+b; inter[k]=(inter[k]||0)+1;}}
  let tp=0; for(const k in inter){const [a,b]=k.split('_'); if(inter[k]/(aA[a]+aB[b]-inter[k])>0.5) tp++;}
  const na=Object.keys(aA).length, nb=Object.keys(aB).length; return {na,nb,tp,f1:2*tp/(na+nb)};
}
for(const [k,v] of Object.entries(R)){
  const P0=f32('/tmp/sdref/'+k+'_prob.bin'),D0=f32('/tmp/sdref/'+k+'_dist.bin'),gw=Math.ceil(v.w/2),gh=Math.ceil(v.h/2),P=new Float32Array(gw*gh),D=new Float32Array(gw*gh*32);
  for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){P[y*gw+x]=P0[y*v.gw+x];for(let r=0;r<32;r++)D[(y*gw+x)*32+r]=D0[(y*v.gw+x)*32+r];} // recadrage à la taille d'origine
  const t0=Date.now(), out=C.sdLabels(P,D,gw,gh,32,2,v.w,v.h,v.thr,0.3,v.gw,v.gh), ms=Date.now()-t0;
  const b=fs.readFileSync('/tmp/sdref/'+k+'_sd.tif'), ref=IO.readTiff(b.buffer.slice(b.byteOffset,b.byteOffset+b.length)).frames[0]; const rl=ref.raw|| Array.from({length:v.w*v.h},(_, i)=>ref.rgba[i*4]);
  const m=match(out.labels,rl,v.w*v.h), ok=m.f1>=0.97; all=all&&ok;
  const mk=C.labelsToMask(out.labels,v.w,v.h), an=C.analyze(mk,new Float32Array(v.w*v.h),v.w,v.h,{minArea:0,maxArea:0,excludeEdges:false,minCirc:0});
  console.log(ok?'PASS':'FAIL',k,'JS',m.na,'Python',m.nb,'appariés',m.tp,'F1(IoU 0,5)',m.f1.toFixed(3),'candidats',out.cand,ms+' ms','| objets après masque',an.rows.length);
}
console.log(all?'ALL PASS':'SOME FAIL');
