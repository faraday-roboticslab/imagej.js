// Distance 3D contre SciPy, watershed 3D contre l'annotation manuelle (pile réelle de noyaux fournie avec StarDist)
const fs=require('fs'); const C=require('../src/core.js'); const W=57,H=61,NZ=31,n=W*H;
const rd=(p,T)=>{const b=fs.readFileSync(p);return new T(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));};
const bw=rd('/tmp/sdref/bw3d.bin',Uint8Array), ref=rd('/tmp/sdref/edt3d.bin',Float32Array), gt=rd('/tmp/sdref/mask3d.bin',Int32Array);
const masks=[]; for(let z=0;z<NZ;z++) masks.push(bw.subarray(z*n,(z+1)*n));
const D=C.edt3d(masks,W,H,2); let md=0; for(let i=0;i<D.length;i++) md=Math.max(md,Math.abs(D[i]-ref[i]));
console.log(md<1e-3?'PASS':'FAIL','distance 3D anisotrope vs SciPy, écart max',md.toExponential(2));
function score(lab){ const aA={},aB={},inter={}; for(let i=0;i<lab.length;i++){const a=lab[i],b=gt[i]; if(a)aA[a]=(aA[a]||0)+1; if(b)aB[b]=(aB[b]||0)+1; if(a&&b){const k=a+'_'+b; inter[k]=(inter[k]||0)+1;}}
  let tp=0; for(const k in inter){const [a,b]=k.split('_'); if(inter[k]/(aA[a]+aB[b]-inter[k])>0.3) tp++;} const na=Object.keys(aA).filter(a=>aA[a]>=20).length, nb=Object.keys(aB).length; return {n:na,gt:nb,tp,f1:(2*tp/(na+nb)).toFixed(3)}; }
const cc=C.label3d(masks,W,H,true); console.log('composantes connexes seules',JSON.stringify(score(cc.lab)));
let best=null; for(const sep of [2,3,4,5]){ const t=Date.now(), ws=C.watershed3d(masks,W,H,2,sep), s=score(ws.lab); console.log('watershed 3D sep',sep,JSON.stringify(s),'germes',ws.seeds,(Date.now()-t)+' ms'); if(!best||+s.f1>+best.f1) best=s; }
const c0=score(cc.lab); console.log(+best.f1>+c0.f1?'PASS':'FAIL','le watershed 3D améliore le F1 (IoU 0,3) :',c0.f1,'->',best.f1);
