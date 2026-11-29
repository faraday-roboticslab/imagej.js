// Suivi temporel sur un vrai time-lapse (HeLa, Cell Tracking Challenge) : comparaison à LapTrack et aux liens par recouvrement de masques
const fs=require('fs'); const C=require('../src/core.js'); const J=JSON.parse(fs.readFileSync('/tmp/trk/hela.json'));
const t0=Date.now(), R=C.track(J.frames,{maxDist:20,maxGap:0}), ms=Date.now()-t0;
const mine=new Set(); R.tracks.forEach(tr=>{for(let k=1;k<tr.pts.length;k++) if(tr.pts[k].t===tr.pts[k-1].t+1) mine.add(tr.pts[k-1].t+'_'+tr.pts[k-1].i+'_'+tr.pts[k].i);});
const cmp=(name,ref)=>{const S=new Set(ref.map(l=>l.join('_'))); let tp=0; mine.forEach(k=>{if(S.has(k))tp++;}); const p=tp/mine.size,r=tp/S.size,f=2*p*r/(p+r); console.log((f>0.97?'PASS':'FAIL'),name,'liens LUMEN',mine.size,'référence',S.size,'communs',tp,'précision',p.toFixed(3),'rappel',r.toFixed(3),'F1',f.toFixed(3)); return f>0.97;};
const a=cmp('vs LapTrack (même coût, même seuil)',J.laptrack), b=cmp('vs liens par recouvrement des masques',J.overlap);
const st=R.tracks.map(t=>C.trackStats(t,1,1)); console.log('pistes',R.tracks.length,'(LapTrack',J.ntracks_laptrack+')','pistes complètes (20 images)',st.filter(s=>s.n===20).length,ms+' ms');
// fermeture de trou : on retire une détection sur une piste longue
const F=JSON.parse(JSON.stringify(J.frames)), long=R.tracks.find(t=>t.pts.length===20); F[10].splice(long.pts[10].i,1);
const base=C.track(J.frames,{maxDist:20,maxGap:1}).tracks.length, g0=C.track(F,{maxDist:20,maxGap:0}).tracks.length, g1=C.track(F,{maxDist:20,maxGap:1}).tracks.length, okg=g1===base&&g0===R.tracks.length+1;
console.log(okg?'PASS':'FAIL','fermeture de trou : une détection retirée coupe la piste sans tolérance ('+R.tracks.length+' -> '+g0+'), la piste est recousue avec tolérance d\'une image ('+base+' -> '+g1+')');
console.log(a&&b&&okg?'ALL PASS':'SOME FAIL');
// divisions : comparaison aux scissions proposées par LapTrack (même distance max)
{ const R2=C.track(J.frames,{maxDist:20,maxGap:0}); const n=C.trackDivisions(R2.tracks,J.frames,{maxDist:20}); const nNoArea=C.trackDivisions(JSON.parse(JSON.stringify(R2.tracks)),J.frames,{maxDist:20,useArea:false});
  const mine=new Set(R2.tracks.filter(t=>t.parent).map(t=>t.pts[0].t+'_'+t.pts[0].i)), ref=new Set(J.laptrack_div.map(d=>d.join('_'))); let common=0; mine.forEach(k=>{if(ref.has(k))common++;});
  console.log('divisions LUMEN',n,'(sans critère de taille :',nNoArea+') | filles proposées par LapTrack',ref.size,'| communes',common); }
