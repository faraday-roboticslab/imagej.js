# StarDist dans le navigateur (ONNX Runtime Web local + modèles officiels) : vérité terrain et parité avec la bibliothèque Python
import asyncio, base64, os, json, numpy as np, tifffile
from scipy import ndimage as ndi
from playwright.async_api import async_playwright
R=json.load(open('/tmp/sdref/refs.json'))
GT={'dsb':'/tmp/real/mask2d.tif'}
for d,n in [('20x','heart_20x_2'),('20x','kidney_20x_1'),('20x','liver_20x_1'),('40x air','heart_40x_air_1'),('40x oil','heart_40x_oil_1'),('63x oil','heart_63x_oil_1')]: GT[n]=f'/tmp/bd/{d}/label masks/{n}.tif'
def cents(lab): ids=[i for i in np.unique(lab) if i]; return np.array(ndi.center_of_mass(lab>0,lab,ids))
def f1(cen,det,tol=8):
    det=np.array(det); used=set(); tp=0
    for c in cen:
        if not len(det): break
        d=np.hypot(det[:,0]-c[0],det[:,1]-c[1])
        for j in np.argsort(d):
            if d[j]>tol: break
            if j not in used: used.add(j); tp+=1; break
    p=tp/max(1,len(det)); r=tp/len(cen); return round(2*p*r/max(1e-9,p+r),3)
CL="[{op:'channel',on:true,ch:'gray'},{op:'background',on:true,radius:40},{op:'blur',on:true,sigma:1},{op:'threshold',on:true,method:'otsu',value:128,radius:25,offset:5,objects:'bright'},{op:'fill',on:true},{op:'watershed',on:true,sep:4,tol:1},{op:'analyze',on:true,minArea:30,maxArea:0,edges:false,minCirc:0}]"
SD="[{op:'channel',on:true,ch:'gray'},{op:'stardist',on:true,kind:'%s',prob:0,nms:0.3},{op:'analyze',on:true,minArea:0,maxArea:0,edges:false,minCirc:0}]"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); pg=await (await b.new_context(viewport={'width':1500,'height':900})).new_page(); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.goto('http://localhost:8788/index.html'); await pg.wait_for_timeout(600); tot={'sd':[], 'cl':[], 'py':[]}
        for k,v in R.items():
            b64=base64.b64encode(open(v['file'],'rb').read()).decode()
            await pg.evaluate("""async a=>{const bin=Uint8Array.from(atob(a[0]),c=>c.charCodeAt(0));await LUMEN.addFiles([new File([bin],a[1])]);await new Promise(r=>setTimeout(r,500))}""",[b64,k+os.path.splitext(v['file'])[1]])
            res={}
            for name,steps in [('sd',SD%('he' if v.get('he') else 'fluo'))]+([] if v.get('he') else [('cl',CL)]):
                r=await pg.evaluate("async()=>{LUMEN.P().steps="+steps+";const t=performance.now();const r=await LUMEN.execute(LUMEN.cur(),LUMEN.P());return {rows:r.particles?r.particles.rows.map(x=>[x.y,x.x]):[],ms:performance.now()-t,warn:r.warn,eng:r.engine}}")
                res[name]=r
            pyl=tifffile.imread(f'/tmp/sdref/{k}_sd.tif'); line=[k,'StarDist LUMEN n=%d (%.1f s)'%(len(res['sd']['rows']),res['sd']['ms']/1000),'StarDist Python n=%d'%v['n']]
            if res['sd']['warn']: line.append(str(res['sd']['warn']))
            if k in GT:
                c=cents(tifffile.imread(GT[k])); a=f1(c,res['sd']['rows']); bb=f1(c,res['cl']['rows']); cc=f1(c,cents(pyl)); tot['sd'].append(a); tot['cl'].append(bb); tot['py'].append(cc)
                line+=['| vérité terrain %d'%len(c),'F1 StarDist LUMEN',a,'F1 StarDist Python',cc,'F1 classique',bb]
            print(*line)
        print('MOYENNE F1 : StarDist LUMEN %.3f | StarDist Python %.3f | pipeline classique %.3f'%tuple(np.mean(tot[x]) for x in ['sd','py','cl']))
        await pg.evaluate("LUMEN.loadRealDemo()"); await pg.wait_for_timeout(1200)
        await pg.select_option('#preset','stardist'); await pg.click('#bPreset'); await pg.wait_for_timeout(4000); await pg.screenshot(path='t12_stardist.png')
        print('ort base',await pg.evaluate("LX.onnx.ortBase"),'| demo', await pg.evaluate("LUMEN.res().particles.rows.length"),'| errors',errs); await b.close()
asyncio.run(main())
