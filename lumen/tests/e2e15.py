# Aller-retour QuPath (fichiers exportés par un vrai QuPath 0.6), vue 3D, chaîne Cellpose (architecture officielle, poids aléatoires), divisions
import asyncio, base64, os, json, numpy as np
from playwright.async_api import async_playwright
async def f2js(pg,path,var,name=None):
    b64=base64.b64encode(open(path,'rb').read()).decode()
    await pg.evaluate("a=>{const bin=Uint8Array.from(atob(a[0]),c=>c.charCodeAt(0));window[a[1]]=new File([bin],a[2]);}",[b64,var,name or os.path.basename(path)])
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']); pg=await (await b.new_context(viewport={'width':1500,'height':950})).new_page(); errs=[]; ok=True
        pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.goto('http://localhost:8788/index.html'); await pg.wait_for_timeout(600)
        await pg.evaluate("LUMEN.loadRealDemo()"); await pg.wait_for_timeout(1500)
        # 1. détections revenues de QuPath -> référence : F1 attendu 1,00
        await f2js(pg,'/tmp/ij/qp_detections.geojson','__g'); await pg.evaluate("LX3.importGeoJSON(window.__g)"); await pg.wait_for_timeout(400)
        await pg.evaluate("LX3.geoAsReference()"); await pg.wait_for_timeout(1200)
        q=await pg.evaluate("()=>{const i=LUMEN.cur();const m=LUMEN.matchClicks(i);return [i.clicks.length,m.tp,m.fp,m.fn,m.f1]}"); g=q[0]==44 and q[4]>0.999; ok&=g
        print('PASS' if g else 'FAIL','détections QuPath comme référence : objets',q[0],'vrais positifs',q[1],'F1',q[4]); await pg.screenshot(path='t15_qc.png')
        # 2. annotations dessinées dans QuPath -> mesurées par LUMEN, aires comparées à QuPath
        await f2js(pg,'/tmp/ij/qp_annotations.geojson','__g'); await pg.evaluate("LX3.importGeoJSON(window.__g)"); await pg.wait_for_timeout(400)
        rows=await pg.evaluate("LX3.geoMeasure().map(r=>[r.name,r.areaPx,r.mean,r.cls])"); await pg.wait_for_timeout(300); await pg.screenshot(path='t15_geo.png')
        qa={l.split(';')[0]:float(l.split(';')[1]) for l in open('/tmp/ij/qp_areas.csv').read().strip().split('\n')}
        for r in rows:
            d=abs(r[1]-qa[r[0]])/qa[r[0]]; g=d<0.02; ok&=g; print('PASS' if g else 'FAIL',r[0],'classe',r[3] or '-','aire LUMEN',r[1],'px | QuPath',round(qa[r[0]],1),'px | écart',f'{d*100:.2f} %','| intensité 16 bits',round(r[2],1))
        await pg.click('#mAct button:last-child')
        # 3. vue 3D sur la pile réelle
        await f2js(pg,'/tmp/trk/nuclei3d.tif','__t'); await pg.evaluate("LUMEN.addFiles([window.__t])"); await pg.wait_for_timeout(1000)
        await pg.evaluate("LX3.view3D()"); await pg.wait_for_timeout(500)
        q="()=>{const s=LUMEN.state.view3d,c=document.createElement('canvas');c.width=s.canvas.width;c.height=s.canvas.height;const g=c.getContext('2d');g.drawImage(s.canvas,0,0);return Array.from(g.getImageData(0,0,c.width,c.height).data.filter((_,i)=>i%4===1))}"
        d0=np.array(await pg.evaluate(q)); await pg.evaluate("()=>{const s=LUMEN.state.view3d;s.st.a+=1.2;s.draw()}"); d1=np.array(await pg.evaluate(q)); gl=await pg.evaluate("LUMEN.state.view3d.gl")
        v=[await pg.evaluate("LUMEN.state.view3d.dims"),gl,int((d0>40).sum()),int((np.abs(d0.astype(int)-d1)>30).sum())]
        g=v[2]>500 and v[3]>200; ok&=g; print('PASS' if g else 'FAIL','rendu 3D volumétrique : volume',v[0],'WebGL2',v[1],'pixels éclairés',v[2],'pixels modifiés par la rotation',v[3]); await pg.screenshot(path='t15_3d.png'); await pg.click('#mAct button:last-child')
        # 4. Cellpose : même sortie réseau que onnxruntime Python, puis reconstruction sans erreur
        b64=base64.b64encode(open('/tmp/real/img2d.tif','rb').read()).decode()
        await pg.evaluate("async a=>{const bin=Uint8Array.from(atob(a),c=>c.charCodeAt(0));await LUMEN.addFiles([new File([bin],'dsb.tif',{type:'image/tiff'})]);await new Promise(r=>setTimeout(r,600))}",b64)
        await f2js(pg,'/tmp/cpref/cellpose_aleatoire.onnx','__m')
        r=await pg.evaluate("async()=>{const m=await LX.onnx.addModel(window.__m);const i=LUMEN.cur(),C=LumenCore,g=C.fromRaw(i.raw,i.maxv,i.minv||0);const R=await LX.onnx.cpPredict(g,i.w,i.h,{model:m.name,diam:30,mean:30});LUMEN.P().steps=[{op:'channel',on:true,ch:'gray'},{op:'cellpose',on:true,model:m.name,sha:m.sha,diam:30,mean:'30',cellprob:0,flow:0.4},{op:'analyze',on:true,minArea:15,maxArea:0,edges:false,minCirc:0}];const t=performance.now();const o=await LUMEN.execute(i,LUMEN.P());return {dy:Array.from(R.dY),dx:Array.from(R.dX),cp:Array.from(R.cp),info:o.info.map(x=>x&&x.text),warn:o.warn,ms:performance.now()-t}}")
        ref=np.fromfile('/tmp/cpref/dsb_net.bin','float32').reshape(3,512,512); d=max(np.abs(np.array(r['dy']).reshape(512,512)-ref[0]).max(),np.abs(np.array(r['dx']).reshape(512,512)-ref[1]).max(),np.abs(np.array(r['cp']).reshape(512,512)-ref[2]).max())
        g=d<1e-2 and not r['warn']; ok&=g; print('PASS' if g else 'FAIL','Cellpose : écart max navigateur vs onnxruntime Python',f'{d:.2e}','| étape du pipeline',r['info'][1],'en',round(r['ms']/1000,1),'s | avertissements',r['warn'])
        print('ALL PASS' if ok and not errs else 'SOME FAIL',errs); await b.close()
asyncio.run(main())
