import asyncio, base64, os, mimetypes, numpy as np, tifffile, json, sys
from scipy import ndimage as ndi
from playwright.async_api import async_playwright
PYO='/tmp/pyo/pyodide/'; B='/tmp/bd/'
SETS=[('20x','heart_20x_2'),('20x','kidney_20x_1'),('20x','liver_20x_1'),('40x air','heart_40x_air_1'),('40x oil','heart_40x_oil_1'),('63x oil','heart_63x_oil_1')]
SETS=[(d,n) for d,n in SETS if os.path.exists(f'{B}{d}/images_16bit/{n}.tif')]
def f1(cen,rows,tol=8):
    det=np.array([[r['y'],r['x']] for r in rows]); used=set(); tp=0
    for c in cen:
        if not len(det): break
        d=np.hypot(det[:,0]-c[0],det[:,1]-c[1])
        for j in np.argsort(d):
            if d[j]>tol: break
            if j not in used: used.add(j); tp+=1; break
    p=tp/max(1,len(det)); r=tp/len(cen); return dict(n=len(det),gt=len(cen),prec=round(p,3),rec=round(r,3),f1=round(2*p*r/max(1e-9,p+r),3))
STEP="[{op:'channel',on:true,ch:'gray'},{op:'background',on:true,radius:40},{op:'blur',on:true,sigma:1},{op:'threshold',on:true,method:'otsu',value:128,radius:25,offset:5,objects:'bright'},{op:'fill',on:true},{op:'watershed',on:true,sep:4,tol:1},{op:'analyze',on:true,minArea:30,maxArea:0,edges:false,minCirc:0}]"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); pg=await (await b.new_context(viewport={'width':1500,'height':900})).new_page(); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'../index.html'))+''); await pg.wait_for_timeout(400)
        for d,n in SETS:
            gt=tifffile.imread(f'{B}{d}/label masks/{n}.tif'); ids=[i for i in np.unique(gt) if i]; cen=np.array(ndi.center_of_mass(gt>0,gt,ids))
            for kind in ['images_16bit','images_8bit_raw']:
                b64=base64.b64encode(open(f'{B}{d}/{kind}/{n}.tif','rb').read()).decode()
                await pg.evaluate("""async a=>{const bin=Uint8Array.from(atob(a[0]),c=>c.charCodeAt(0));await LUMEN.addFiles([new File([bin],a[1],{type:'image/tiff'})]);await new Promise(r=>setTimeout(r,700))}""",[b64,n+'_'+kind+'.tif'])
                info=await pg.evaluate("()=>{const i=LUMEN.cur();return [i.bits,i.minv,i.maxv,i.satv]}")
                r=await pg.evaluate("async()=>{LUMEN.P().steps="+STEP+";const r=await LUMEN.execute(LUMEN.cur(),LUMEN.P());return {rows:r.particles.rows.map(x=>({x:x.x,y:x.y,mean:x.mean})),thr:r.thr}}")
                means=[x['mean'] for x in r['rows']]
                print(d,n,kind,info,'thr',r['thr'],'mean[min,max]',(round(min(means),1),round(max(means),1)) if means else None,f1(cen,r['rows']))
        print('errors',errs); await b.close()
asyncio.run(main())
