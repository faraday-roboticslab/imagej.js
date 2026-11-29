import asyncio, json
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); ctx=await b.new_context(viewport={'width':1300,'height':900}); pg=await ctx.new_page(); errs=[]
        import os
        async def rpc(r):
            ver=r.request.url.split('imjoy-rpc@')[1].split('/')[0]; f=('/tmp/npm9' if ver=='0.5.9' else '/tmp/npmx')+'/node_modules/imjoy-rpc/dist/'+r.request.url.split('/dist/')[1].split('?')[0]
            if os.path.exists(f): await r.fulfill(path=f,content_type='application/javascript',headers={'access-control-allow-origin':'*'})
            else: await r.abort()
        await ctx.route('https://cdn.jsdelivr.net/npm/imjoy-rpc@*/**',rpc)
        await ctx.route('https://lib.imjoy.io/**',lambda r: r.fulfill(path='/tmp/site/imjoy/'+r.request.url.split('lib.imjoy.io/')[1].split('?')[0]) if os.path.exists('/tmp/site/imjoy/'+r.request.url.split('lib.imjoy.io/')[1].split('?')[0]) else r.abort())
        pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append('console:'+m.text) if m.type=='error' else None)
        await pg.goto('http://localhost:8788/imjoy_host.html')
        for i in range(60):
            await pg.wait_for_timeout(1000); log=await pg.evaluate('LOG')
            if any(l=='done' or l.startswith('ERR') for l in log): break
        print('LOG',log); print(json.dumps(await pg.evaluate('window.R||null'),ensure_ascii=False,indent=1)[:2500])
        await pg.screenshot(path='t11_imjoy.png'); print('errors',errs[:6]); await b.close()
asyncio.run(main())
