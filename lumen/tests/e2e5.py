import asyncio, os, mimetypes, base64, json
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width':1500,'height':900}); pg = await ctx.new_page(); errs=[]
        pg.on('pageerror', lambda e: errs.append('PE '+str(e))); pg.on('console', lambda m: errs.append('C '+m.text) if m.type=='error' else None)
        async def route(r):
            u=r.request.url
            if 'imjoy-rpc' in u: f='/tmp/ort/node_modules/imjoy-rpc/dist/imjoy-rpc.min.js'
            else: await r.abort(); return
            await r.fulfill(path=f,content_type='text/javascript',headers={'access-control-allow-origin':'*'})
        await pg.route('https://cdn.jsdelivr.net/**', route)
        pipe=json.dumps({'lumen':'x','version':1,'scale':{'ppu':2,'unit':'µm'},'steps':[{'op':'channel','ch':'gray'},{'op':'blur','sigma':1.5},{'op':'threshold','method':'otsu','objects':'bright'},{'op':'analyze','minArea':10}]})
        lz=await pg.evaluate("()=>1")
        await pg.goto('http://localhost:8788/'); await pg.wait_for_timeout(600)
        link=await pg.evaluate("p=>LZString.compressToEncodedURIComponent(p)",pipe)
        await pg.goto('http://localhost:8788/?pipeline='+link+'&open=http://localhost:8777/'+'zlib.zarr'); await pg.wait_for_timeout(2500)
        print('standalone flag',await pg.evaluate("()=>!!window.LX_STANDALONE"),'steps',await pg.evaluate("()=>LUMEN.P().steps.length"),'scale',await pg.evaluate("()=>LUMEN.P().scale"))
        print('zarr via URL',await pg.evaluate("()=>{const i=LUMEN.cur();return i&&{n:i.name,w:i.w,h:i.h,bits:i.bits,stack:i.stack&&i.stack.frames.length,cnt:LUMEN.res()&&LUMEN.res().particles?LUMEN.res().particles.summary.count:null}}"))
        # API
        r=await pg.evaluate("""async()=>{const A=LumenAPI;const w=64,h=48,u=new Uint16Array(w*h);for(let y=10;y<30;y++)for(let x=8;x<30;x++)u[y*w+x]=3000;for(let y=25;y<42;y++)for(let x=40;x<60;x++)u[y*w+x]=3500;
          await A.viewImage({_rtype:'ndarray',_rvalue:u.buffer,_rshape:[h,w],_rdtype:'uint16'},'ext.tif');await A.setPipeline(A.getPipeline());const s=await A.run();const lab=await A.getLabels();const im=await A.getImage();
          return {s,res:A.getResults().length,labmax:Math.max(...lab._rvalue),imshape:im._rshape,imdt:im._rdtype}}""")
        print('API',r)
        print('macro', (await pg.evaluate("()=>LumenAPI.ijMacro()")).split('\n')[3:6])
        # sw
        await pg.wait_for_timeout(1500)
        print('SW',await pg.evaluate("async()=>{const r=await navigator.serviceWorker.getRegistration();return !!r}"), 'caches', await pg.evaluate("async()=>{const k=await caches.keys();const c=await caches.open(k[0]);return [k,(await c.keys()).length]}"))
        await ctx.set_offline(True); await pg.reload(); await pg.wait_for_timeout(800)
        print('offline reload title', await pg.title(), 'ok', await pg.evaluate("()=>typeof LUMEN"))
        # imjoy in iframe mode
        await ctx.set_offline(False)
        await pg.goto('http://localhost:8788/?imjoy=1'); await pg.wait_for_timeout(1500)
        print('imjoyRPC loaded', await pg.evaluate("()=>typeof window.imjoyRPC+' '+typeof (window.imjoyRPC&&window.imjoyRPC.setupRPC)"))
        # menus
        await pg.evaluate("()=>document.querySelectorAll('#menubar button')[0].click()"); await pg.wait_for_timeout(200); await pg.screenshot(path='t5_menu.png')
        print(errs[:6]); await b.close()
asyncio.run(main())
