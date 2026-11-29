// Post-traitement Cellpose JS (flux -> masques) comparé à cellpose.dynamics.compute_masks sur les mêmes flux (masques réels annotés)
const fs=require('fs'); const C=require('../src/core.js'); const R=JSON.parse(fs.readFileSync('/tmp/cpref/refs.json')); let all=true;
const rd=(p,T)=>{const b=fs.readFileSync(p);return new T(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));};
function match(A,B,n){const aA={},aB={},inter={};for(let i=0;i<n;i++){const a=A[i],b=B[i];if(a)aA[a]=(aA[a]||0)+1;if(b)aB[b]=(aB[b]||0)+1;if(a&&b){const k=a+'_'+b;inter[k]=(inter[k]||0)+1;}}let tp=0;for(const k in inter){const [a,b]=k.split('_');if(inter[k]/(aA[a]+aB[b]-inter[k])>0.5)tp++;}const na=Object.keys(aA).length,nb=Object.keys(aB).length;return {na,nb,tp,f1:2*tp/(na+nb)};}
for(const [k,v] of Object.entries(R)){ const n=v.w*v.h,t0=Date.now(), o=C.cpMasks(rd('/tmp/cpref/'+k+'_dy.bin',Float32Array),rd('/tmp/cpref/'+k+'_dx.bin',Float32Array),rd('/tmp/cpref/'+k+'_cp.bin',Float32Array),v.w,v.h,{}), ms=Date.now()-t0;
  const a=match(o.labels,rd('/tmp/cpref/'+k+'_py.bin',Int32Array),n), g=match(o.labels,rd('/tmp/cpref/'+k+'_gt.bin',Int32Array),n), ok=a.f1>=0.97; all=all&&ok;
  console.log(ok?'PASS':'FAIL',k,'JS',a.na,'Cellpose Python',a.nb,'F1 (IoU 0,5) JS vs Python',a.f1.toFixed(3),'| JS vs masques d\'origine',g.f1.toFixed(3),'('+g.nb+' objets)',ms+' ms'); }
console.log(all?'ALL PASS':'SOME FAIL');
