# Chaîne complète en mode ImageJ : LUMEN (navigateur) contre la macro Fiji que LUMEN exporte, exécutée dans le vrai ImageJ.
import asyncio, json, subprocess, csv, os, sys
from playwright.async_api import async_playwright
IMGS=['heart8','kidney8','coins','dsb','heart16','cell16']; OUT='/tmp/port/chain'; IJ='/tmp/ij/src/ij.jar'
VARS={'fiji':None,
 'triangle_sans_fond':[{'op':'channel','conv':'ij'},{'op':'threshold','method':'ij_Triangle'},{'op':'watershed','mode':'ij'},{'op':'analyze','mode':'ij','minArea':0,'edges':False}],
 'filtres_ij':[{'op':'channel','conv':'ij'},{'op':'filter','kind':'median','radius':2},{'op':'filter','kind':'unsharp','radius':2,'weight':0.5},{'op':'blur','mode':'ij','sigma':1.5},{'op':'filter','kind':'mean','radius':1},{'op':'threshold','method':'ij_Huang'},{'op':'morph','impl':'ij','mode':'open','n':2},{'op':'morph','impl':'ij','mode':'close','n':1},{'op':'fill'},{'op':'analyze','mode':'ij','minArea':15,'edges':True}],
 'li_fond20_circ':[{'op':'channel','conv':'ij'},{'op':'background','method':'ij','radius':20},{'op':'threshold','method':'ij_Li'},{'op':'fill'},{'op':'analyze','mode':'ij','minArea':50,'maxArea':3000,'minCirc':0.5,'edges':True}]}
MAP={'Area':'area','Mean':'mean','X':'x','Y':'y','Perim.':'perim','Circ.':'circ','Major':'major','Minor':'minor','Angle':'angle','AR':'ar','Round':'round','Solidity':'solidity','Feret':'feret','MinFeret':'minFeret','RawIntDen':'rawInt'}
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); pg=await (await b.new_context(viewport={'width':1500,'height':900})).new_page(); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.goto('http://localhost:8788/index.html'); await pg.wait_for_timeout(500); jobs=[]; mac=['setBatchMode(true);']
        for im in IMGS:
            await pg.evaluate("async(u)=>{const b=await (await fetch(u)).blob(); await LUMEN.addFiles([new File([b],u.split('/').pop())]);}", 'http://localhost:8777/ij/'+im+'.tif'); await pg.wait_for_timeout(700)
            for v,st in VARS.items():
                r=await pg.evaluate("""async([v,st])=>{ const pl=st?LUMEN.sanitize({steps:st}):{steps:LUMEN.presets.fiji()}; const i=LUMEN.cur(); const r=await LUMEN.runJS(i,pl);
                  return {name:i.name,exact:/EXACTE/.test(LUMEN.ijm(pl.steps)),macro:LUMEN.ijm(pl.steps),rows:r.particles.rows.map(o=>{const c=Object.assign({},o);delete c.poly;return c}),info:r.info.map(x=>x&&x.text)} }""",[v,st])
                assert r['name'].startswith(im), r['name']
                jobs.append((im,v,r)); mac+= ['open("/tmp/port/ref/%s.tif");'%im, r['macro'].replace('summarize ',''), 'selectWindow("Results"); saveAs("Results","%s/%s_%s.csv");'%(OUT,im,v), 'close("*"); if (isOpen("Summary")) { selectWindow("Summary"); run("Close"); }']
        await b.close(); open(OUT+'/chain.ijm','w').write('\n'.join(mac)+'\nprint("DONE");\n')
        out=subprocess.run(['xvfb-run','-a','java','-jar',IJ,'-batch',OUT+'/chain.ijm'],capture_output=True,text=True,timeout=900).stdout
        allok='DONE' in out and not errs
        for im,v,r in jobs:
            f='%s/%s_%s.csv'%(OUT,im,v); ref=list(csv.DictReader(open(f))) if os.path.exists(f) else None; rows=r['rows']; worst=0; wk=''
            ok=ref is not None and len(ref)==len(rows) and r['exact']
            if ok:
                for a,bq in zip(rows,ref):
                    for k,kk in MAP.items():
                        if k in bq:
                            e=abs(a[kk]-float(bq[k]))/max(1e-9,abs(float(bq[k])))
                            if e>worst: worst=e; wk=k
                ok=worst<1e-6
            allok=allok and ok
            print('PASS' if ok else 'FAIL', im, v, 'objets', len(rows), '/', len(ref) if ref is not None else '?', 'écart relatif max %.1e'%worst, wk if not ok else '', r['info'])
        print(errs); print('ALL PASS' if allok else 'SOME FAIL'); sys.exit(0 if allok else 1)
asyncio.run(main())
