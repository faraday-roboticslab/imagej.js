import asyncio, base64, os, mimetypes, numpy as np, tifffile, json
from scipy import ndimage as ndi
from playwright.async_api import async_playwright
PYO='/tmp/pyo/pyodide/'
gt=tifffile.imread('/tmp/real/mask2d.tif'); ids=[i for i in np.unique(gt) if i]; cen=np.array(ndi.center_of_mass(gt>0,gt,ids))  # (y,x)
def f1(rows):
    det=np.array([[r['y'],r['x']] for r in rows]); used=set(); tp=0
    for c in cen:
        d=np.hypot(det[:,0]-c[0],det[:,1]-c[1]) if len(det) else np.array([]); 
        for j in np.argsort(d):
            if d[j]>8: break
            if j not in used: used.add(j); tp+=1; break
    p=tp/max(1,len(det)); r=tp/len(cen); return dict(n=len(det),tp=tp,prec=round(p,3),rec=round(r,3),f1=round(2*p*r/max(1e-9,p+r),3))
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); pg=await (await b.new_context(viewport={'width':1500,'height':900})).new_page(); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        async def route(r):
            f=PYO+r.request.url.split('/pyodide/v0.27.7/full/')[1].split('?')[0]
            if os.path.exists(f):
                ct=mimetypes.guess_type(f)[0] or 'application/octet-stream'
                if f.endswith('.wasm'): ct='application/wasm'
                await r.fulfill(path=f,content_type=ct,headers={'access-control-allow-origin':'*'})
            else: await r.abort()
        await pg.route('https://cdn.jsdelivr.net/pyodide/**',route)
        await pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'../index.html'))+''); await pg.wait_for_timeout(400)
        b64=base64.b64encode(open('/tmp/real/img2d.tif','rb').read()).decode()
        await pg.evaluate("""async b=>{const bin=Uint8Array.from(atob(b),c=>c.charCodeAt(0));await LUMEN.addFiles([new File([bin],'dsb2018_nuclei_16bit.tif',{type:'image/tiff'})]);await new Promise(r=>setTimeout(r,1000))}""",b64)
        print('image',await pg.evaluate("()=>{const i=LUMEN.cur();return [i.bits,i.minv,i.maxv,i.satv,i.w,i.h]}"))
        steps={'nuclei':"[{op:'channel',on:true,ch:'gray'},{op:'background',on:true,radius:40},{op:'blur',on:true,sigma:1},{op:'threshold',on:true,method:'otsu',value:128,radius:25,offset:5,objects:'bright'},{op:'fill',on:true},{op:'watershed',on:true,sep:4,tol:1},{op:'analyze',on:true,minArea:30,maxArea:0,edges:false,minCirc:0}]"}
        for eng in ['js','py']:
            if eng=='py': await pg.evaluate("()=>LUMEN.useEngine('py')"); await pg.wait_for_timeout(22000)
            r=await pg.evaluate("async()=>{LUMEN.P().steps="+steps['nuclei']+";const r=await LUMEN.execute(LUMEN.cur(),LUMEN.P());return {rows:r.particles.rows.map(x=>({x:x.x,y:x.y})),thr:r.thr,eng:r.engine,info:r.info.map(x=>x&&x.text)}}")
            print(eng,r['eng'],r['thr'],r['info'][3],f1(r['rows']))
        print(errs); await pg.screenshot(path='t6_real.png'); await b.close()
asyncio.run(main())
