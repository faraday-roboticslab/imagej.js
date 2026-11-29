/* Formats supplémentaires : chaque fichier lu par LUMEN est comparé au lecteur Python de référence (fixtures/make_format2_refs.py) */
const fs=require('fs'),vm=require('vm'),path=require('path');global.self=global; const src=f=>fs.existsSync(path.join(__dirname,f))?path.join(__dirname,f):path.join(__dirname,'../src',f);
vm.runInThisContext(fs.readFileSync(src('lib_pako.js'),'utf8')+'\n;\n'+fs.readFileSync(src('lib_utif.js'),'utf8')+'\n;\n'+fs.readFileSync(src('lib_fzstd.js'),'utf8'));
global.LumenCodecs=require(src('codecs.js'))||global.LumenCodecs; global.LumenIO=require(src('io.js')); require(src('formats.js')); require(src('formats2.js')); const F=global.LumenIO.formats;
const R='/tmp/fref2', refs=JSON.parse(fs.readFileSync(R+'/refs.json')); let fail=0;
for (const [k,r] of Object.entries(refs)) { let msg='', ok=false;
  try { const b=fs.readFileSync(r.file), buf=b.buffer.slice(b.byteOffset,b.byteOffset+b.length), info=k==='raw_be_u16'?F.readRaw(buf,{w:r.w,h:r.h,n:0,type:'u16',le:false,offset:0}):F.read2(buf,r.file);
    const rb=fs.readFileSync(R+'/'+k+'.bin'), ref=new Float32Array(rb.buffer.slice(rb.byteOffset,rb.byteOffset+rb.length)); let bad=0,tot=0,mx=0;
    if (info.frames.length!==r.n||info.w!==r.w||info.h!==r.h) msg='dimensions '+info.w+'x'+info.h+'x'+info.frames.length+' au lieu de '+r.w+'x'+r.h+'x'+r.n;
    else { info.frames.forEach((f,i)=>{ for(let p=0;p<r.w*r.h;p++){ const v=f.raw?f.raw[p]:f.rgba[p*4], rv=ref[i*r.w*r.h+p], d=Math.abs(v-rv); tot++; if(d>1e-4*Math.max(1,Math.abs(rv))){bad++; if(d>mx)mx=d;} } }); ok=bad===0; msg=info.w+'x'+info.h+', '+info.frames.length+' plan(s), '+info.bits+' bits : '+bad+' valeurs différentes sur '+tot+(bad?' (écart max '+mx+')':''); }
  } catch(e){ msg='ERREUR '+e.message; }
  if(!ok) fail++; console.log((ok?'PASS ':'FAIL ')+k+' ['+r.note+'] '+msg); }
console.log(fail?fail+' ÉCHEC(S)':'Tous les tests passent ('+Object.keys(refs).length+')'); process.exit(fail?1:0);
