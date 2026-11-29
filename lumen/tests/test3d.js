const C=require('../src/core.js'),fs=require('fs');
const vol=fs.readFileSync('/tmp/fx/vol.bin'),nz=12,h=60,w=70,n=w*h;
const masks=[];for(let z=0;z<nz;z++)masks.push(new Uint8Array(vol.buffer,vol.byteOffset+z*n,n));
for(const full of [false,true]){const L=C.label3d(masks,w,h,full);const sz=new Array(L.n+1).fill(0);L.lab.forEach(v=>{if(v)sz[v]++});const s=sz.slice(1).sort((a,b)=>a-b);
 const a=C.analyze3d(L,w,h,nz,null,{});console.log(full?26:6,L.n,s.slice(0,5).join(','),s.slice(-3).join(','),'rows',a.rows.length,'sumvox',a.rows.reduce((p,r)=>p+r.vox,0),'maskvox',masks.reduce((p,m)=>p+m.reduce((q,v)=>q+v,0),0));}
const lb=fs.readFileSync('/tmp/fx/lab2.bin');const lab2=new Int32Array(lb.buffer.slice(lb.byteOffset,lb.byteOffset+lb.length));
const R=C.rings(lab2,30,30);
for(const k of Object.keys(R)){const polys=R[k];let area=0;polys.forEach(p=>{const ar=r=>{let s=0;for(let i=0;i<r.length;i++){const u=r[i],v=r[(i+1)%r.length];s+=u[0]*v[1]-v[0]*u[1]}return Math.abs(s/2)};area+=ar(p.outer)-p.holes.reduce((q,hh)=>q+ar(hh),0)});
 console.log('label',k,'polys',polys.length,'holes',polys.map(p=>p.holes.length).join(','),'area',area,'verts',polys.map(p=>p.outer.length).join(','));}
