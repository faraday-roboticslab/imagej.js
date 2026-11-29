# v1.0 : scripts IJM / Groovy / Jython dans le navigateur, nouveaux formats, FRAP, déconvolution
import asyncio, sys
from playwright.async_api import async_playwright
FX='http://localhost:8777/v10/'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); pg=await (await b.new_context(viewport={'width':1500,'height':950},service_workers='block')).new_page(); errs=[]; ok=True
        pg.on('pageerror',lambda e:errs.append(str(e)))
        import os, mimetypes
        async def route(r):
            f='/tmp/pyo/pyodide/'+r.request.url.split('/pyodide/v0.27.7/full/')[1].split('?')[0]
            if os.path.exists(f): await r.fulfill(path=f, content_type='application/wasm' if f.endswith('.wasm') else (mimetypes.guess_type(f)[0] or 'application/octet-stream'), headers={'access-control-allow-origin':'*'})
            else: await r.abort()
        await pg.route('https://cdn.jsdelivr.net/pyodide/**', route)
        await pg.goto('http://localhost:8788/index.html'); await pg.wait_for_timeout(500)
        async def openf(name):
            await pg.evaluate("async(u)=>{const b=await (await fetch(u)).blob(); await LUMEN.addFiles([new File([b],u.split('/').pop())]);}", FX+name); await pg.wait_for_timeout(500)
            return await pg.evaluate("()=>{const i=LUMEN.cur();return [i.name,i.w,i.h,i.bits,i.stack?i.stack.frames.length:1]}")
        def rep(c,msg):
            nonlocal ok; ok=ok and c; print(('PASS ' if c else 'FAIL ')+msg)
        # formats
        for f,exp in [('t.dm3',[64,65,66]),('CT_small.dcm',[128,128,1]),('example4d.nii.gz',[128,96,48]),('simple.fits',[256,256,1]),('temp.mrc',[128,128,3])]:
            r=await openf(f); rep(r[1]==exp[0] and r[2]==exp[1] and r[4]==exp[2], 'ouverture %s : %dx%d, %d plan(s), %d bits'%(f,r[1],r[2],r[4],r[3]))
        # scripts sur l'image réelle 16 bits
        await pg.evaluate("LUMEN.loadRealDemo()"); await pg.wait_for_timeout(1200); out={}
        for lang,f in [('ijm','m1.ijm'),('groovy','g1.groovy'),('jython','j1.py')]:
            r=await pg.evaluate("""async([lang,u])=>{ const code=await (await fetch(u)).text(); const pl=LUMEN.sanitize({steps:[{op:'script',lang:lang,code:code}]}); const t=performance.now(); const r=await LUMEN.execute(LUMEN.cur(),pl); const o=LX5.scriptOut()[0];
              return {n:r.particles?r.particles.rows.length:-1, area:r.particles?r.particles.rows.reduce((s,x)=>s+x.area,0):0, log:o?o.log:[], warn:r.warn, ms:Math.round(performance.now()-t)} }""",[lang,FX+f])
            out[lang]=r; print('  ',lang,r['n'],'objets',r['log'][:3],r['warn'],r['ms'],'ms')
        rep(out['ijm']['n']>10 and not out['ijm']['warn'],'macro IJM exécutée dans le navigateur : %d objets'%out['ijm']['n'])
        rep(out['groovy']['n']==out['ijm']['n'] and out['groovy']['area']==out['ijm']['area'] and out['groovy']['log'][:3]==out['ijm']['log'][:3],'script Groovy : mêmes objets et même journal que la macro')
        rep(out['jython']['n']==out['ijm']['n'] and out['jython']['area']==out['ijm']['area'] and out['jython']['log'][:3]==out['ijm']['log'][:3],'script Jython (Pyodide) : mêmes objets et même journal que la macro')
        # interface : étape script visible, journal affiché
        await pg.evaluate("async()=>{LX5.loadScript('demo.ijm', await (await fetch('%sm1.ijm')).text())}"%FX); await pg.wait_for_timeout(2500)
        txt=await pg.evaluate("()=>document.querySelector('#scrlog0')?document.querySelector('#scrlog0').textContent:''"); rep('objets=' in txt,'journal du script affiché dans la carte : '+txt.split('\n')[0]); await pg.screenshot(path='/tmp/t17a.png')
        # pipeline avec déconvolution et filtres
        r=await pg.evaluate("""async()=>{ const pl=LUMEN.sanitize({steps:[{op:'channel'},{op:'deconv',sigma:1.5,iter:15},{op:'filter',kind:'median',radius:1},{op:'threshold',method:'otsu'},{op:'analyze'}]}); const t=performance.now(); const r=await LUMEN.execute(LUMEN.cur(),pl); return [r.particles.rows.length,r.info.map(x=>x&&x.text),r.warn,Math.round(performance.now()-t)] }""")
        rep(r[0]>10 and not r[2],'pipeline avec déconvolution Richardson-Lucy : %d objets en %d ms (%s)'%(r[0],r[3],r[1][1]))
        # FRAP
        r=await openf('frap.tif'); await pg.evaluate("LX5.frapOpen()"); await pg.wait_for_timeout(900)
        fr=await pg.evaluate("()=>{const r=LX5.frap().res;return r?[r.mobile,r.thalf,r.tb,r.r2]:null}"); rep(fr is not None and abs(fr[0]-0.72)<0.05 and fr[2]==6 and abs(fr[1]-1.98)<0.2,'FRAP dans l\'interface : fraction mobile %.3f, t1/2 %.2f s, blanchiment image %d, R2 %.3f'%tuple([fr[0],fr[1],fr[2]+1,fr[3]]) if fr else 'FRAP : pas de résultat (%s)'%str(r)); await pg.screenshot(path='/tmp/t17b.png')
        await pg.evaluate("document.querySelector('#modal').style.display='none'")
        # déconvolution 3D
        await pg.evaluate("LX3.loadDemo3D()"); await pg.wait_for_timeout(1500)
        n0=await pg.evaluate("LUMEN.state.images.length"); await pg.evaluate("LX5.deconv3DRun(LUMEN.cur(),{sxy:1.2,sz:1.5,iter:10})"); await pg.wait_for_timeout(4000)
        r=await pg.evaluate("()=>{const i=LUMEN.cur();return [LUMEN.state.images.length,i.name,i.stack?i.stack.frames.length:0,i.bits]}"); rep(r[0]==n0+1 and r[2]>=2,'déconvolution 3D : nouvelle pile %s, %d plans'%(r[1],r[2]))
        print(errs); print('ALL PASS' if ok and not errs else 'SOME FAIL'); await b.close(); sys.exit(0 if ok and not errs else 1)
asyncio.run(main())
