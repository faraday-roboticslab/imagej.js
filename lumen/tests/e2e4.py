import asyncio, os, mimetypes
from playwright.async_api import async_playwright
PYO='/tmp/pyo/pyodide/'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await (await b.new_context(viewport={'width':1500,'height':900})).new_page(); errs=[]
        pg.on('pageerror', lambda e: errs.append(str(e)))
        async def route(r):
            f=PYO+r.request.url.split('/pyodide/v0.27.7/full/')[1].split('?')[0]
            if os.path.exists(f):
                ct=mimetypes.guess_type(f)[0] or 'application/octet-stream'
                if f.endswith('.wasm'): ct='application/wasm'
                await r.fulfill(path=f, content_type=ct, headers={'access-control-allow-origin':'*'})
            else: await r.abort()
        await pg.route('https://cdn.jsdelivr.net/pyodide/**', route)
        await pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'../index.html'))+''); await pg.wait_for_timeout(400)
        await pg.evaluate("()=>LUMEN.loadDemo()"); await pg.wait_for_timeout(1200)
        print('8bit JS', await pg.evaluate("()=>LUMEN.res().particles.summary.count"))
        await pg.evaluate("""async()=>{const d=LUMEN.makeDemo(20260815,58,14),n=d.w*d.h,f=new Float32Array(n);for(let i=0;i<n;i++)f[i]=d.rgba[i*4+1]/255*3.2-1.1;
          const t=LumenIO.writeTiff([f],d.w,d.h,{});await LUMEN.addFiles([new File([t],'demo_f32.tif',{type:'image/tiff'})]);await new Promise(r=>setTimeout(r,1200))}""")
        print('f32 JS', await pg.evaluate("()=>[LUMEN.res().particles.summary.count,LUMEN.cur().bits,LUMEN.cur().minv,LUMEN.cur().maxv]"))
        await pg.evaluate("()=>LUMEN.useEngine('py')"); await pg.wait_for_timeout(22000)
        print('f32 PY', await pg.evaluate("async()=>{const r=await LUMEN.execute(LUMEN.cur(),LUMEN.P());return [r.particles.summary.count,r.engine,r.thr&&r.thr.t]}"))
        print('mean intensity row1 (orig units)', await pg.evaluate("()=>{const r=LUMEN.res().particles.rows[0];const i=LUMEN.cur();return [r.mean*i.kint+i.minv]}"))
        # plugin step in py mode -> JS routing
        print('plugin in py mode', await pg.evaluate("""async()=>{await LX.plugins.add("LumenPlugin({id:'inv',kind:'gray',run(a,w,h){return a.map(v=>255-v)}})");const P=LUMEN.P();P.steps=[{op:'channel',on:true,ch:'gray'},{op:'plugin',on:true,pid:'inv',src:'',hash:'x',params:{}},{op:'threshold',on:true,method:'otsu',value:1,radius:1,offset:1,objects:'bright'},{op:'analyze',on:true,minArea:30,maxArea:0,edges:false,minCirc:0}];const r=await LUMEN.execute(LUMEN.cur(),P);return [r.engine,r.warn]}"""))
        await pg.screenshot(path='t4.png'); print(errs); await b.close()
asyncio.run(main())
