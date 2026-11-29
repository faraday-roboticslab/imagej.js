# Suivi temporel (HeLa réel, StarDist + liaison) et séparation 3D (pile réelle annotée) dans le navigateur
import asyncio, base64, os, json, numpy as np, tifffile
from playwright.async_api import async_playwright
async def up(pg,path):
    b64=base64.b64encode(open(path,'rb').read()).decode()
    await pg.evaluate("""async a=>{const bin=Uint8Array.from(atob(a[0]),c=>c.charCodeAt(0));await LUMEN.addFiles([new File([bin],a[1],{type:'image/tiff'})]);await new Promise(r=>setTimeout(r,800))}""",[b64,os.path.basename(path)])
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); pg=await (await b.new_context(viewport={'width':1500,'height':950})).new_page(); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.goto('http://localhost:8788/index.html'); await pg.wait_for_timeout(600)
        await up(pg,'/tmp/trk/hela_t20.tif')
        print('hela',await pg.evaluate("()=>{const i=LUMEN.cur();return [i.w,i.h,i.bits,i.stack.meta.nt,i.stack.meta.nz]}"))
        await pg.evaluate("async()=>{LUMEN.P().steps=[{op:'channel',on:true,ch:'gray'},{op:'stardist',on:true,kind:'fluo',prob:0,nms:0.3},{op:'analyze',on:true,minArea:10,maxArea:0,edges:false,minCirc:0}];const t=performance.now();await LX3.trackObjects();window.__ms=performance.now()-t}")
        await pg.wait_for_timeout(800)
        r=await pg.evaluate("()=>{const T=LX3.trk();return {dets:T.frames.map(f=>f.length),maxDist:T.maxDist,tracks:T.tracks.length,all:T.all.length,full:T.stats.filter(s=>s.n===20).length,speed:T.stats.reduce((a,s)=>a+s.speed,0)/T.stats.length,ms:window.__ms,csv:LX3.trackTables().spots.split('\\n').slice(0,3)}}")
        print('suivi StarDist+LAP',json.dumps(r,ensure_ascii=False))
        await pg.evaluate("()=>{const s=document.querySelector('#mBody input[type=range]');s.value=19;s.dispatchEvent(new Event('input'))}"); await pg.wait_for_timeout(500); await pg.screenshot(path='t13_track.png')
        await pg.click('#mAct button:last-child')
        await up(pg,'/tmp/trk/nuclei3d.tif')
        print('3d',await pg.evaluate("()=>{const i=LUMEN.cur();return [i.w,i.h,i.stack.meta.nz,i.stack.meta.zstep]}"))
        await pg.evaluate("async()=>{LUMEN.P().steps=[{op:'channel',on:true,ch:'gray'},{op:'threshold',on:true,method:'otsu',value:128,radius:25,offset:5,objects:'bright'},{op:'analyze',on:true,minArea:30,maxArea:0,edges:false,minCirc:0}];await LX3.analyze3D()}"); await pg.wait_for_timeout(500)
        n0=await pg.evaluate("LUMEN.state.stack3d.out.A.rows.length")
        await pg.evaluate("LUMEN.state.stack3d.rerun(true,4)"); await pg.wait_for_timeout(500)
        n1=await pg.evaluate("LUMEN.state.stack3d.out.A.rows.length"); await pg.screenshot(path='t13_3d.png')
        print('objets 3D : composantes connexes',n0,'| après séparation 3D',n1,'| annotés 51'); print('errors',errs); await b.close()
asyncio.run(main())
