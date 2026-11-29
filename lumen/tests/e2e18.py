# v1.1 : classifieur de pixels au pinceau, classification d'objets, régions, séparation des colorants (dans le navigateur)
import asyncio, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); pg=await (await b.new_context(viewport={'width':1500,'height':950},service_workers='block')).new_page(); errs=[]; ok=True
        pg.on('pageerror',lambda e:errs.append(str(e)))
        def rep(c,msg):
            nonlocal ok; ok=ok and bool(c); print(('PASS ' if c else 'FAIL ')+msg)
        await pg.goto('http://localhost:8788/index.html'); await pg.wait_for_timeout(500); await pg.evaluate("LUMEN.loadRealDemo()"); await pg.wait_for_timeout(1500)
        n0=await pg.evaluate("LUMEN.res().particles.rows.length")
        # pinceau à la souris : un trait réel sur le canevas
        await pg.click('button[data-tool="train"]'); await pg.wait_for_timeout(200); box=await pg.eval_on_selector('#cv','e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.width,r.height]}')
        await pg.mouse.move(box[0]+box[2]*0.5,box[1]+box[3]*0.5); await pg.mouse.down(); await pg.mouse.move(box[0]+box[2]*0.55,box[1]+box[3]*0.52,steps=6); await pg.mouse.up(); await pg.wait_for_timeout(300)
        c=await pg.evaluate("()=>{const L=LUMEN.cur().train;let s=0;for(const v of L)if(v)s++;return s}"); rep(c>50,'pinceau à la souris : %d pixels annotés'%c)
        # annotations ciblées : 10 noyaux et 10 points de fond, puis entraînement et ajout au pipeline
        r=await pg.evaluate("""async()=>{ const img=LUMEN.cur(), res=LUMEN.res(), S=LXT.state; img.train=null; S.brush=3; const rows=res.particles.rows.slice().sort((a,b)=>b.area-a.area).slice(0,10); rows.forEach(o=>LXT.paint(img,o.x,o.y,o.x,o.y,2));
          let k=0, seed=5; const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}; while(k<14){ const x=Math.floor(rnd()*img.w), y=Math.floor(rnd()*img.h); let far=true; for(let dy=-12;dy<=12&&far;dy+=4)for(let dx=-12;dx<=12;dx+=4){const xx=x+dx,yy=y+dy; if(xx>=0&&yy>=0&&xx<img.w&&yy<img.h&&res.particles.labels[yy*img.w+xx]){far=false;break;}} if(far){LXT.paint(img,x,y,x,y,1);k++;} }
          await LXT.train(false); const t=S.ms; LXT.apply(); await new Promise(r=>setTimeout(r,2500)); const r2=LUMEN.res(); return [r2.particles?r2.particles.rows.length:-1, LUMEN.P().steps.map(s=>s.op), Math.round(t), r2.warn, r2.info.map(x=>x&&x.text)[0]] }""")
        rep(r[0]>n0*0.6 and r[0]<n0*1.6 and not r[3],'classifieur entraîné sur 10 noyaux et 14 points de fond puis ajouté au pipeline : %d objets (pipeline classique : %d), appris en %d ms, %s'%(r[0],n0,r[2],r[4]))
        await pg.click('button[data-tool="train"]'); await pg.wait_for_timeout(1500); await pg.screenshot(path='/tmp/t18a.png')
        # région : moitié gauche
        r=await pg.evaluate("""async()=>{ const img=LUMEN.cur(); img.regions=[[[0,0],[img.w/2,0],[img.w/2,img.h],[0,img.h]]]; const r=await LUMEN.execute(img,LUMEN.P()); const inside=r.particles.rows.every(o=>o.x<=img.w/2+1); img.regions=[]; return [r.particles.rows.length, inside] }""")
        rep(r[1] and r[0]>0,'région d\'intérêt : %d objets, tous dans la région'%r[0])
        # IHC : séparation des colorants, détection, classification d'objets
        await pg.evaluate("async(u)=>{const b=await (await fetch(u)).blob(); await LUMEN.addFiles([new File([b],'ihc.png')]);}", 'http://localhost:8777/v10/ihc.png'); await pg.wait_for_timeout(600)
        await pg.select_option('#preset','ihc'); await pg.click('#bPreset'); await pg.wait_for_timeout(2500)
        r=await pg.evaluate("""async()=>{ const img=LUMEN.cur(), res=LUMEN.res(), n=img.w*img.h, dab=MLX.separate(img.rgba,n,'H-DAB')[1], rows=res.particles.rows, sum=new Float64Array(rows.length+1), cnt=new Float64Array(rows.length+1);
          for(let i=0;i<n;i++){const L=res.particles.labels[i]; if(L){sum[L]+=dab[i];cnt[L]++;}} const m=rows.map(o=>({o,d:sum[o.id]/cnt[o.id]})).sort((a,b)=>a.d-b.d); const med=m[Math.floor(m.length*0.5)].d;
          img.picks=[]; m.slice(0,8).forEach(q=>img.picks.push({x:q.o.x,y:q.o.y,c:0})); m.slice(-8).forEach(q=>img.picks.push({x:q.o.x,y:q.o.y,c:1}));
          const ok0=m.slice(0,8).concat(m.slice(-8)).every(q=>res.particles.labels[Math.floor(q.o.y)*img.w+Math.floor(q.o.x)]===q.o.id);
          LXT.afterRun(img,res); let agree=0, pos=0; const thr=(m[3].d+m[m.length-4].d)/2; m.forEach(q=>{ if(q.o.cls===1)pos++; if((q.d>thr?1:0)===q.o.cls)agree++; }); return [rows.length,pos,agree/rows.length,res.ocOk,ok0,res.info.map(x=>x&&x.text)[0]] }""")
        rep(r[3] and r[2]>0.85,'lame IHC réelle : %d noyaux détectés sur l\'hématoxyline (%s), 16 exemples cliqués, %d classés positifs, accord avec un seuil sur le DAB %.2f'%(r[0],r[5],r[1],r[2]))
        await pg.click('button[data-tool="class"]'); await pg.wait_for_timeout(500); await pg.screenshot(path='/tmp/t18b.png')
        print(errs); print('ALL PASS' if ok and not errs else 'SOME FAIL'); await b.close(); sys.exit(0 if ok and not errs else 1)
asyncio.run(main())
