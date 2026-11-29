import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); pg=await (await b.new_context(viewport={'width':1500,'height':900})).new_page(); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'../index.html'))+''); await pg.wait_for_timeout(400)
        await pg.evaluate("LUMEN.loadRealDemo()"); await pg.wait_for_timeout(1500)
        print(await pg.evaluate("()=>{const i=LUMEN.cur();return [i.name,i.bits,i.minv,i.maxv,i.w,i.h]}"))
        r=await pg.evaluate("async()=>{const r=await LUMEN.execute(LUMEN.cur(),LUMEN.P());return [r.particles.rows.length,r.thr]}"); print(r)
        await pg.screenshot(path='t8.png'); 
        await pg.evaluate("LUMEN.showCompare()"); await pg.wait_for_timeout(500); await pg.screenshot(path='t8c.png')
        print(errs); await b.close()
asyncio.run(main())
