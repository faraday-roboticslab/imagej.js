import asyncio, json, os, mimetypes, base64, zipfile, io
from playwright.async_api import async_playwright
PYO='/tmp/pyo/pyodide/'; ORT='/tmp/ort/node_modules/onnxruntime-web/dist/'
def b64(p): return base64.b64encode(open(p,'rb').read()).decode()
LOAD="""async ([name,b,type])=>{const bin=Uint8Array.from(atob(b),c=>c.charCodeAt(0));await LUMEN.addFiles([new File([bin],name,{type})]);await new Promise(r=>setTimeout(r,700));const i=LUMEN.cur();return {name:i.name,w:i.w,h:i.h,bits:i.bits,stack:i.stack?i.stack.frames.length:0,meta:i.stack?i.stack.meta:null,scale:LUMEN.P().scale,n:LUMEN.res()&&LUMEN.res().particles?LUMEN.res().particles.summary.count:null,minv:i.minv,maxv:i.maxv}}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width':1500,'height':900}, accept_downloads=True)
        pg = await ctx.new_page(); errs=[]
        pg.on('pageerror', lambda e: errs.append('PAGEERROR '+str(e)))
        pg.on('console', lambda m: errs.append('CONSOLE '+m.text) if m.type=='error' else None)
        async def route(r):
            u=r.request.url
            if '/pyodide/' in u: f=PYO+u.split('/pyodide/v0.27.7/full/')[1].split('?')[0]
            else: f=ORT+u.split('/dist/')[1].split('?')[0]
            if os.path.exists(f):
                ct=mimetypes.guess_type(f)[0] or 'application/octet-stream'
                if f.endswith('.wasm'): ct='application/wasm'
                if f.endswith('.mjs'): ct='text/javascript'
                await r.fulfill(path=f, content_type=ct, headers={'access-control-allow-origin':'*'})
            else: await r.abort()
        await pg.route('https://cdn.jsdelivr.net/pyodide/**', route); await pg.route('https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/**', route)
        await pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'../index.html'))+''); await pg.wait_for_timeout(500)
        await pg.click('#bHeroDemo'); await pg.wait_for_timeout(1500)
        print('demo JS', await pg.evaluate("()=>LUMEN.res().particles.summary.count"))
        # 32 bits
        for f in ['f32_be','f32_le','u32','u16_be']:
            r=await pg.evaluate(LOAD,[f+'.tif',b64('/tmp/fx/'+f+'.tif'),'image/tiff']); print(f,{k:r[k] for k in ['w','h','bits','n','minv','maxv']})
        # pile ImageJ + OME
        r=await pg.evaluate(LOAD,['ome.ome.tif',b64('/tmp/fx/ome.ome.tif'),'image/tiff']); print('OME',r['stack'],r['meta'],r['scale'])
        print('stack panel visible', await pg.evaluate("()=>getComputedStyle(document.querySelector('#secStack')).display"), await pg.evaluate("()=>document.querySelectorAll('#stackBox input[type=range]').length"))
        await pg.screenshot(path='t1_stack.png')
        # volume 3D
        r=await pg.evaluate(LOAD,['vol.tif',b64('/tmp/fx/vol.tif'),'image/tiff']); print('vol',r['stack'],r['meta'],r['scale'])
        await pg.evaluate("()=>{LUMEN.P().steps=[{op:'channel',on:true,ch:'gray'},{op:'blur',on:true,sigma:1},{op:'threshold',on:true,method:'otsu',value:128,radius:25,offset:5,objects:'bright'},{op:'analyze',on:true,minArea:30,maxArea:0,edges:false,minCirc:0}]}")
        await pg.evaluate("()=>LUMEN.refresh()"); await pg.wait_for_timeout(500)
        await pg.click('#stackBox button:has-text("Analyse 3D")'); await pg.wait_for_timeout(2500)
        print('3D modal title', await pg.evaluate("()=>document.querySelector('#modal h2, #modal .mt, #modal')?.innerText.slice(0,120)"))
        await pg.screenshot(path='t2_3d.png'); await pg.click('#modal button:has-text("Fermer")'); await pg.wait_for_timeout(300); print('modal display', await pg.evaluate("()=>document.querySelector('#modal').style.display+' '+document.querySelector('#mTitle').textContent"))
        print('3D count', await pg.evaluate("()=>{const s=LUMEN_state3d();return s}") if False else '')
        await pg.click('#stackBox button:has-text("Compter chaque plan")'); await pg.wait_for_timeout(2500); await pg.screenshot(path='t3_planes.png'); await pg.click('#modal button:has-text("Fermer")')
        # plugins
        await pg.click('#bHeroDemo') if False else None
        await pg.evaluate("()=>LUMEN.loadDemo()"); await pg.wait_for_timeout(1200)
        n0=await pg.evaluate("()=>LUMEN.res().particles.summary.count")
        pr=await pg.evaluate("""async()=>{const X=window.LX;const def=await X.plugins.add("LumenPlugin({id:'k',name:'k-sigma',kind:'segment',params:[{k:'k',l:'k',t:'rng',min:0,max:6,step:0.1,def:2.5}],run(img,w,h,p){let s=0,s2=0;const n=w*h;for(let i=0;i<n;i++){s+=img[i];s2+=img[i]*img[i]}const m=s/n,sd=Math.sqrt(s2/n-m*m),t=m+p.k*sd;const o=new Uint8Array(n);for(let i=0;i<n;i++)o[i]=img[i]>t?1:0;return o}})");
          const P=LUMEN.P(); P.steps=[{op:'channel',on:true,ch:'gray'},{op:'blur',on:true,sigma:1},{op:'plugin',on:true,pid:def.id,src:'',hash:'x',params:{k:2.5}},{op:'fill',on:true},{op:'analyze',on:true,minArea:30,maxArea:0,edges:true,minCirc:0}];
          const r=await LUMEN.execute(LUMEN.cur(),P);return {n:r.particles&&r.particles.summary.count,warn:r.warn,info:r.info.map(x=>x&&x.text)}}""")
        print('plugin',pr,'ref demo',n0)
        # malicious plugin: fetch must be undefined
        ev=await pg.evaluate("""async()=>{try{await window.LX.plugins.add("LumenPlugin({id:'bad',run(i,w,h,p){return new Float32Array(w*h).fill(typeof fetch+typeof XMLHttpRequest==='undefinedundefined'?7:9)}})");const P=LUMEN.P();const o=await window.LX.plugins.run('bad',new Float32Array(4),2,2,{});return Array.from(o)}catch(e){return 'ERR '+e.message}}""")
        print('sandbox (7 = fetch/XHR neutralised)',ev)
        # ONNX
        await pg.evaluate("()=>LUMEN.loadDemo()") 
        r=await pg.evaluate(LOAD,['onnx_in.png',b64('/tmp/fx/onnx_in.png'),'image/png'])
        m=await pg.evaluate("""async(b)=>{const bin=Uint8Array.from(atob(b),c=>c.charCodeAt(0));const m=await window.LX.onnx.addModel(new File([bin],'seg.onnx'));
          const P=LUMEN.P();P.steps=[{op:'channel',on:true,ch:'gray'},{op:'onnx',on:true,model:'seg.onnx',sha:m.sha,norm:'percentile',ch:'1',layout:'nchw',tile:'0',mult:1,outCh:0,act:'auto',prob:0.5},{op:'analyze',on:true,minArea:5,maxArea:0,edges:false,minCirc:0}];
          const r=await LUMEN.execute(LUMEN.cur(),P);let c=0;for(const v of r.mask)c+=v;return {pixels:c,n:r.particles.summary.count,warn:r.warn,info:r.info.map(x=>x&&x.text)}}""",b64('/tmp/fx/seg.onnx'))
        print('ONNX',m,'(attendu 1376 px, 2 objets)')
        # export pack on demo
        await pg.evaluate("()=>{LUMEN.loadDemo()}"); await pg.wait_for_timeout(1500)
        async with pg.expect_download() as dl:
            await pg.evaluate("()=>document.querySelectorAll('#menubar button')[0].click()"); await pg.wait_for_timeout(200)
            await pg.click('.dd .it:has-text("Exporter le pack")')
        d=await dl.value; await d.save_as('/tmp/fx/pack.zip'); print('pack',d.suggested_filename)
        # python engine on f32 image
        await pg.evaluate(LOAD,['f32_le.tif',b64('/tmp/fx/f32_le.tif'),'image/tiff'])
        js=await pg.evaluate("()=>LUMEN.res().particles.summary.count")
        await pg.evaluate("()=>LUMEN.useEngine('py')"); await pg.wait_for_timeout(25000)
        r=await pg.evaluate("async()=>{const r=await LUMEN.execute(LUMEN.cur(),LUMEN.P());return {n:r.particles&&r.particles.summary.count,eng:r.engine}}")
        print('f32 JS vs',r,'JS n',js)
        print('ERRS',errs[:8])
        await b.close()
asyncio.run(main())
