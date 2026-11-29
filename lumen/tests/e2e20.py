# v1.2 : formats décodés par ITK-Wasm (Apache-2.0), servis avec LUMEN (dossier itk/), ouverts par dépôt du fichier et comparés aux lecteurs Python (fixtures/make_itk_refs.py).
# Sans les fichiers locaux, LUMEN se rabat sur le CDN jsDelivr ; s'il est injoignable (cas de ce bac à sable), le message doit dire quoi faire.
import asyncio, sys, json, numpy as np, base64
from playwright.async_api import async_playwright
import os
R='/tmp/itkref'; refs=json.load(open(R+'/refs.json')); ITKD=os.environ.get('ITK_WASM_DIR','/tmp/oss')+'/node_modules/@itk-wasm/image-io/dist/'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); ok=True
        for mode in ('local','cdn','offline'):
            pg=await (await b.new_context(viewport={'width':1400,'height':900},service_workers='block')).new_page(); errs=[]
            pg.on('pageerror',lambda e:errs.append(str(e)))
            await pg.goto('http://localhost:8788/index.html'); await pg.wait_for_timeout(600)
            if mode=='cdn':
                # le CDN public est simulé à partir du paquet npm installé : mêmes chemins que https://cdn.jsdelivr.net/npm/@itk-wasm/image-io@1.6.1/dist/
                async def route(r):
                    f=ITKD+r.request.url.split('/image-io@1.6.1/dist/')[1].split('?')[0]
                    try: await r.fulfill(status=200,body=open(f,'rb').read(),headers={'Access-Control-Allow-Origin':'*','Content-Type':'text/javascript' if f.endswith('.js') else 'application/octet-stream'})
                    except Exception: await r.fulfill(status=404,body=b'')
                await pg.route('https://cdn.jsdelivr.net/npm/@itk-wasm/**',route)
            for k in (['MR_small_jp2klossless','SC_rgb_jpeg_gdcm','mha_u16','mgz','vtk_u8'] if mode=='local' else ['MR_small_RLE'] if mode=='cdn' else ['MR_small_jpeg_ls_lossless']):
                r=refs[k]; data=base64.b64encode(open(r['file'],'rb').read()).decode(); name=r['file'].split('/')[-1]
                res=await pg.evaluate("""async([b,name,force])=>{ const u=Uint8Array.from(atob(b),c=>c.charCodeAt(0)); const n0=LUMEN.state.images.length; if(force){ /* force le CDN */ } await LUMEN.addFiles([new File([u],name)]); await new Promise(r=>setTimeout(r,600)); const im=LUMEN.cur(); if(LUMEN.state.images.length===n0) return {err:document.querySelector('#toast').textContent}; return {w:im.w,h:im.h,bits:im.bits,nz:im.stack?im.stack.meta.nz:1,scale:im.scale,raw:im.raw?Array.from(im.raw):null,rgba:im.raw?null:Array.from(im.rgba), base:LUMEN.itk.base}; }""",[data,name,mode=='cdn'])
                if 'err' in res:
                    good = mode=='offline' and 'ITK-Wasm' in res['err'] and 'connexion' in res['err']; ok=ok and good; print(('PASS ' if good else 'FAIL ')+('sans fichiers locaux et CDN injoignable : message « %s »'%res['err'][:150] if mode=='offline' else '%s %s'%(k,res['err'][:160]))); continue
                ref=np.fromfile(R+'/'+k+'.bin',dtype='<f8').reshape(r['shape'])
                if res['raw'] is not None: a=np.array(res['raw'],dtype=np.float64).reshape(res['h'],res['w']); want=ref if ref.ndim==2 else ref[0]; bad=int((np.abs(a-want)>1e-6*np.maximum(1,np.abs(want))).sum())
                else: a=np.array(res['rgba'],dtype=np.float64).reshape(res['h'],res['w'],4)[:,:,:3]; bad=int((a!=ref).sum())
                good=bad==0 and not errs; ok=ok and good
                print(('PASS ' if good else 'FAIL ')+"navigateur, ITK-Wasm %s : %s ouvert par dépôt du fichier, %d×%d, %d plan(s), %d valeur(s) différente(s) du lecteur Python, échelle %s [%s]"%('servi avec LUMEN' if 'localhost' in res['base'] else 'chargé depuis jsDelivr',name,res['w'],res['h'],res['nz'],bad,res['scale'],res['base'][:60]), errs[:1])
            await pg.close()
            if mode=='local':
                import shutil, os; shutil.move('/tmp/site/itk','/tmp/site/itk_off')
        import shutil; shutil.move('/tmp/site/itk_off','/tmp/site/itk')
        # DeltaVision réel dans le navigateur : dimensions, échelle lue dans le fichier, vue composite
        pg=await (await b.new_context(viewport={'width':1400,'height':900},service_workers='block')).new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.goto('http://localhost:8788/index.html'); await pg.wait_for_timeout(600); here=os.path.dirname(os.path.abspath(__file__)); dvf=[f for f in (os.path.join(here,'fixtures/dv/toxo.dv'),) if os.path.exists(f)][0]
        r=await pg.evaluate("""async(b)=>{ const u=Uint8Array.from(atob(b),c=>c.charCodeAt(0)); await LUMEN.addFiles([new File([u],'toxo.dv')]); await new Promise(r=>setTimeout(r,900)); const im=LUMEN.cur(), M=im.stack.meta; const g0=im.rgba.slice(); const cb=[...document.querySelectorAll('#stackBox input[type=checkbox]')][0]; cb.click(); await new Promise(r=>setTimeout(r,900)); let col=0; for(let i=0;i<im.w*im.h;i++){ if(im.rgba[i*4]!==im.rgba[i*4+1]) col++; } return [im.w,im.h,M.nz,M.nc,im.scale,M.zstep,col,im.plane.comp, im.raw.length, LUMEN.res()&&LUMEN.res().hist.length]; }""", base64.b64encode(open(dvf,'rb').read()).decode())
        good = r[0]==128 and r[2]==17 and r[3]==2 and abs(1/r[4]['ppu']-0.13262)<1e-4 and r[4]['unit']=='µm' and r[6]>1000 and r[7] and not errs; ok=ok and good
        print(('PASS ' if good else 'FAIL ')+"DeltaVision réel dans le navigateur : %d×%d, %d plans Z, %d canaux, 1 px = %.5f %s, pas Z %.3f ; vue composite : %d pixels colorés, analyse sur le canal choisi"%(r[0],r[1],r[2],r[3],1/r[4]['ppu'],r[4]['unit'],r[5],r[6]), errs[:1]); await pg.close()
        print('ALL PASS' if ok else 'SOME FAIL'); await b.close(); sys.exit(0 if ok else 1)
asyncio.run(main())
