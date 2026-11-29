import asyncio, zipfile, io, os
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); ctx=await b.new_context(viewport={'width':1500,'height':900},accept_downloads=True); pg=await ctx.new_page(); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'../index.html'))+''); await pg.wait_for_timeout(400)
        await pg.evaluate("LUMEN.loadRealDemo()"); await pg.wait_for_timeout(1500)
        print('n',await pg.evaluate("LUMEN.res().particles.rows.length"))
        async with pg.expect_download() as dl:
            await pg.evaluate("LX3.exportPack()")
        d=await dl.value; await d.save_as('/tmp/ij/pack.zip'); print('zip',os.path.getsize('/tmp/ij/pack.zip'))
        print(errs); await b.close()
asyncio.run(main())
