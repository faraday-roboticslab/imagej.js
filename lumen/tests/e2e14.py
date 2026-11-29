# StarDist sur lame entière (inférence par tuiles) : 36 vraies images DAPI, 2 656 noyaux annotés
import asyncio, base64, json, glob, numpy as np, tifffile
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); pg=await (await b.new_context(viewport={'width':1500,'height':900})).new_page(); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.goto('http://localhost:8788/index.html'); await pg.wait_for_timeout(600)
        b64=base64.b64encode(open('/tmp/wsi/dapi_pyramid.ome.tif','rb').read()).decode()
        await pg.evaluate("""async a=>{const bin=Uint8Array.from(atob(a),c=>c.charCodeAt(0));window.__f=new File([bin],'dapi_pyramid.ome.tif');}""",b64)
        await pg.evaluate("async()=>{LUMEN.P().steps=[{op:'channel',on:true,ch:'gray'},{op:'stardist',on:true,kind:'fluo',prob:0,nms:0.3},{op:'analyze',on:true,minArea:10,maxArea:0,edges:false,minCirc:0}];await LX3.openSlide(await LX3.WSI.openTiff(window.__f),'dapi_pyramid.ome.tif');await LX3.slideCount(0,false)}")
        r=await pg.evaluate("()=>{const V=LX3.vw();return {n:V.dets.length,secs:V.countInfo.secs,d:V.dets.map(d=>[d.gy,d.gx])}}"); await pg.screenshot(path='t14_slide_sd.png')
        fs=sorted(glob.glob('/tmp/bd/*/images_16bit/*.tif'))[:36]; cen=[]
        for k,f in enumerate(fs):
            y,x=divmod(k,6); m=tifffile.imread(f.replace('images_16bit','label masks')); ids=[i for i in np.unique(m) if i]
            cen+=[(c[0]+y*512,c[1]+x*512) for c in ndi.center_of_mass(m>0,m,ids)]
        d=np.array(r['d']); tr=cKDTree(d); used=set(); tp=0
        for c in cen:
            for dist,j in zip(*tr.query(c,k=5,distance_upper_bound=8)):
                if np.isinf(dist): break
                if j not in used: used.add(j); tp+=1; break
        pr=tp/len(d); rc=tp/len(cen); print('lame StarDist : objets',r['n'],'annotés',len(cen),'précision',round(pr,3),'rappel',round(rc,3),'F1',round(2*pr*rc/(pr+rc),3),'en',round(r['secs'],1),'s | errors',errs); await b.close()
asyncio.run(main())
