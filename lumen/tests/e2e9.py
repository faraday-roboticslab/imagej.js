import asyncio, base64, os, json, numpy as np
from playwright.async_api import async_playwright
FILES=[('/tmp/gh/AllenCellModeling_aicspylibczi/c_tests/resources/CD_s_1_t_3_c_2_z_5.czi','czi'),('/tmp/gh/AllenCellModeling_aicspylibczi/c_tests/resources/s_3_t_1_c_3_z_5.czi','czi'),('/tmp/fref/zstd1.czi','czi'),
       ('/tmp/gh/nimne_readlif/tests/artifacts/xyzt-example/xyzt-example.lif','lif'),('/tmp/gh/soft-matter_pims_nd2/pims_nd2/cluster.nd2','nd2')]
async def upload(pg,path,name=None):
    b64=base64.b64encode(open(path,'rb').read()).decode()
    await pg.evaluate("""async a=>{const bin=Uint8Array.from(atob(a[0]),c=>c.charCodeAt(0));window.__f=new File([bin],a[1]);}""",[b64,name or os.path.basename(path)])
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); pg=await (await b.new_context(viewport={'width':1500,'height':900})).new_page(); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'../index.html'))+''); await pg.wait_for_timeout(400)
        for path,k in FILES:
            n0=await pg.evaluate("LUMEN.state.images.length")
            await upload(pg,path); await pg.evaluate("LUMEN.addFiles([window.__f])"); await pg.wait_for_timeout(600)
            r=await pg.evaluate("()=>LUMEN.state.images.slice(%d).map(i=>[i.name,i.w,i.h,i.bits,i.stack?i.stack.frames.length:1,i.stack?JSON.stringify([i.stack.meta.nz,i.stack.meta.nc,i.stack.meta.nt,i.stack.meta.source]):''])"%n0)
            print(k,r)
        await pg.screenshot(path='t9_formats.png')
        # lame Aperio JPEG RGB (pré-encodée) + vraie small.svs
        for f in ['/tmp/wsi/aperio_rgb.svs','/tmp/gh/openslide_openslide-python/tests/fixtures/small.svs']:
            await upload(pg,f); await pg.evaluate("async()=>{await LX3.openSlide(await LX3.WSI.openTiff(window.__f),window.__f.name)}"); await pg.wait_for_timeout(1500)
            ref=np.load('/tmp/wsi/ihc_big.npy') if 'aperio' in f else np.load('/tmp/wsi/small_ref.npy')
            R=await pg.evaluate("async()=>{const R=await LX3.WSI.region(LX3.vw().S,0,0,0,Math.min(LX3.vw().S.w,600),Math.min(LX3.vw().S.h,400));return Array.from(R.rgba)}")
            w=min(ref.shape[1],600); h=min(ref.shape[0],400); a=np.array(R,dtype=np.int16).reshape(h,w,4)[...,:3]
            print('slide',os.path.basename(f),'mean abs err vs ref',np.abs(a-ref[:h,:w].astype(int)).mean().round(2))
            await pg.screenshot(path='t9_'+os.path.basename(f)+'.png'); await pg.evaluate("LX3.closeSlide()")
        # lame DAPI 16 bits pyramidale : comptage sur toute la lame
        await upload(pg,'/tmp/wsi/dapi_pyramid.ome.tif')
        await pg.evaluate("async()=>{LUMEN.P().steps=[{op:'channel',on:true,ch:'gray'},{op:'background',on:true,radius:40},{op:'blur',on:true,sigma:1},{op:'threshold',on:true,method:'otsu',value:128,radius:25,offset:5,objects:'bright'},{op:'fill',on:true},{op:'watershed',on:true,sep:4,tol:1},{op:'analyze',on:true,minArea:30,maxArea:0,edges:false,minCirc:0}];await LX3.openSlide(await LX3.WSI.openTiff(window.__f),'dapi_pyramid.ome.tif')}")
        await pg.wait_for_timeout(1500); await pg.evaluate("LX3.zoomBy(3)"); await pg.wait_for_timeout(1500); await pg.screenshot(path='t9_dapi_zoom.png')
        for gl in [True,False]:
            await pg.evaluate("async g=>{await LX3.slideCount(0,g)}",gl); await pg.wait_for_timeout(300)
            print('slidecount global' if gl else 'slidecount per-tile',await pg.evaluate("()=>{const VW=LX3.vw();return [VW.dets.length,VW.countInfo.thr,VW.countInfo.secs.toFixed(1)]}"))
            dets=await pg.evaluate("()=>LX3.vw().dets.map(d=>[d.gx,d.gy])"); json.dump(dets,open('/tmp/wsi/dets_%s.json'%('g' if gl else 't'),'w'))
            await pg.click('#mAct button:last-child')
        await pg.screenshot(path='t9_dapi_count.png')
        await pg.evaluate("LX3.fit()"); await pg.wait_for_timeout(600); await pg.screenshot(path='t9_dapi_fit.png')
        await pg.evaluate("LX3.zoomBy(4)"); await pg.wait_for_timeout(800)
        await pg.evaluate("LX3.extractView()"); await pg.wait_for_timeout(800)
        print('extract',await pg.evaluate("()=>{const i=LUMEN.cur();return [i.name,i.w,i.h,i.bits,i.minv,i.maxv]}"))
        # OME-Zarr v3 multiéchelle volumineuse par URL
        await pg.evaluate("LX3.openUrl('http://localhost:8777/z3/slide.zarr')"); await pg.wait_for_timeout(3000)
        print('zarr slide', await pg.evaluate("()=>{const VW=LX3.vw();return VW?[VW.S.kind,VW.S.w,VW.S.h,VW.S.levels.length,VW.S.mpp,VW.S.dmin,VW.S.dmax]:null}"))
        await pg.evaluate("LX3.zoomBy(6)"); await pg.wait_for_timeout(2500); await pg.screenshot(path='t9_zarr.png')
        print('errors',errs); await b.close()
asyncio.run(main())
