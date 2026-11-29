# parcourt l'interface en anglais et relève les textes restés en français
import asyncio, sys, json, re
LANG=sys.argv[1] if len(sys.argv)>1 else 'en'
from playwright.async_api import async_playwright
JS_MENUS = """async()=>{ const out=[]; const bs=[...document.querySelectorAll('#menubar button')]; for(const b of bs){ b.click(); await new Promise(r=>setTimeout(r,60)); const dd=document.querySelector('.dd'); if(dd) out.push(dd.innerText); document.body.click(); } return out.join('\\n'); }"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); pg=await (await b.new_context(viewport={'width':1500,'height':950},service_workers='block')).new_page(); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.goto('http://localhost:8788/index.html?lang='+LANG); await pg.wait_for_timeout(700)
        await pg.evaluate("LX.i18nDebug=true")
        texts=[]
        async def grab(tag):
            t=await pg.evaluate("()=>{const o=[];const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;while((n=w.nextNode())){const p=n.parentElement;if(!p||p.closest('script,style,textarea,pre,code,[data-notr]'))continue;const v=n.nodeValue.trim();if(v)o.push(v);}document.querySelectorAll('[title],[placeholder],[aria-label]').forEach(e=>{['title','placeholder','aria-label'].forEach(a=>{const v=e.getAttribute(a);if(v)o.push(v)})});return o}")
            texts.extend((tag,x) for x in t)
        async def closem():
            await pg.evaluate("()=>{const m=document.querySelector('#modal'); if(m.style.display!=='none'){ const bs=[...m.querySelectorAll('#mAct button')]; const b=bs[bs.length-1]; if(b) b.click(); m.style.display='none'; } const t=document.querySelector('#tour'); if(t) t.style.display='none'; document.querySelectorAll('[style*=\"z-index:130\"],[style*=\"z-index: 130\"]').forEach(e=>e.remove()); }")
        await grab('accueil')
        await pg.evaluate("LUMEN.welcome(true)"); await pg.wait_for_timeout(200); await grab('bienvenue'); await closem()
        await pg.evaluate("LUMEN.loadDemo()"); await pg.wait_for_timeout(1500); await grab('demo')
        # menus : ouvrir chacun et relever
        n=await pg.evaluate("document.querySelectorAll('#menubar button').length")
        for i in range(n):
            await pg.evaluate("i=>document.querySelectorAll('#menubar button')[i].click()",i); await pg.wait_for_timeout(120); await grab('menu%d'%i); await pg.evaluate("document.body.click()")
        # chaque entrée de menu qui ouvre une fenêtre
        labels=await pg.evaluate("""async()=>{const out=[];const bs=[...document.querySelectorAll('#menubar button')];for(let i=0;i<bs.length;i++){bs[i].click();await new Promise(r=>setTimeout(r,50));const its=[...document.querySelectorAll('.dd .it')].map(e=>e.innerText.split('\\n')[0]);out.push(its);document.body.click();}return out}""")
        skip=re.compile(r'Ouvrir des images|Ouvrir un projet|Ouvrir une lame|Importer des objets|Importer un fichier brut|Ouvrir un script|Enregistrer le projet|Exporter|Copier|Charger un autre|clair / sombre|Texte plus|Taille du texte|Visite guid|Annuler|Rétablir|Effacer|Compte rendu|Reprendre|Pile 3D|Série FRAP|Jeu d|Image réelle|Image de démo|Rejouer|Lancer le lot|Suivre|Compter chaque|Déconv|Pipeline vide|Particules sombres|inégal|Noyaux|Compatibilité|aveugle|Numéros|Originale|Traitée|Masque|Ajuster|Open images|Open a project|Open a whole slide|Import QuPath|Import a raw|Open a script|Save the project|Export|Copy|Load another ONNX|Light / dark|English|français|Larger|Smaller|Normal text|Python|Guided tour|Undo|Redo|Clear|Session report|Resume|Demo 3D|FRAP series|Example set|Real 16|Demo image|Replay|Run the batch|3D|Track|Count each|deconv|Cellpose|StarDist|Empty pipeline|Dark particles|uneven|Nuclei|Fiji|Bright|script|Blind|Numbers|Particle numbers|Original|Processed|Mask|Analysis|Fit|Zoom|Missions|JavaScript .instant',re.I)
        for mi,its in enumerate(labels):
            if mi==3: continue
            for ii,lab in enumerate(its):
                if skip.search(lab): continue
                try:
                    print('item',lab,flush=True)
                    await pg.evaluate("([mi,ii])=>{document.querySelectorAll('#menubar button')[mi].click(); const it=document.querySelectorAll('.dd .it')[ii]; if(it&&!it.classList.contains('dis')) it.click(); else document.body.click();}",[mi,ii]); await pg.wait_for_timeout(350); await grab('item:'+lab); await closem(); await pg.evaluate("LUMEN.setTool('pan')")
                except Exception as e: print('ERR',lab,e)
        print('etapes',flush=True)
        # toutes les étapes
        await pg.evaluate("""async()=>{const P=LUMEN.P(); const sel=document.querySelector('#addop'); for(const o of [...sel.options]){ sel.value=o.value; document.querySelector('#bAdd').click(); await new Promise(r=>setTimeout(r,30)); }}"""); await pg.wait_for_timeout(2500); await grab('etapes')
        await pg.evaluate("()=>{document.querySelector('#preset').value='fiji'; document.querySelector('#bPreset').click()}"); await pg.wait_for_timeout(900); await grab('fiji')
        await pg.evaluate("()=>{document.querySelector('#preset').value='uneven'; document.querySelector('#bPreset').click()}"); await pg.wait_for_timeout(900); await grab('uneven')
        await pg.evaluate("()=>{document.querySelector('#preset').value='nuclei'; document.querySelector('#bPreset').click()}"); await pg.wait_for_timeout(900)
        print('tabs',flush=True)
        for tab in ['qc','meth','mis','res']:
            await pg.click('#tabbtn-'+tab); await pg.wait_for_timeout(150); await grab('tab-'+tab)
        await pg.evaluate("LUMEN.runSweep()"); await pg.wait_for_timeout(3000); await pg.click('#tabbtn-qc'); await grab('sweep')
        await pg.evaluate("document.querySelector('#bBP').click()"); await pg.wait_for_timeout(200); await grab('bp'); await closem()
        await pg.evaluate("document.querySelector('#bReport').click()"); await pg.wait_for_timeout(200); await grab('report'); rep=await pg.evaluate("document.querySelector('#modal textarea').value"); await closem()
        for tool in ['measure','calib','train','class','region','count','pan']:
            await pg.click('button[data-tool="%s"]'%tool); await pg.wait_for_timeout(250); await grab('tool-'+tool)
        # mesures, clics, région, classes, pinceau
        await pg.evaluate("""async()=>{const img=LUMEN.cur(); img.meas.push({x1:10,y1:10,x2:80,y2:60}); for(let i=0;i<6;i++){const o=LUMEN.res().particles.rows[i]; img.clicks.push({x:o.x,y:o.y});} img.regions=[[[50,50],[500,50],[500,400],[50,400]],[[100,100],[300,100],[300,300],[100,300]]]; const r=LUMEN.res().particles.rows; img.picks=[{x:r[0].x,y:r[0].y,c:0},{x:r[1].x,y:r[1].y,c:1},{x:r[2].x,y:r[2].y,c:1},{x:r[3].x,y:r[3].y,c:0}]; await LUMEN.refresh(); }"""); await pg.wait_for_timeout(1200)
        for tool in ['region','class','pan']:
            await pg.click('button[data-tool="%s"]'%tool); await pg.wait_for_timeout(300); await grab('tool2-'+tool)
        for tab in ['qc','res']:
            await pg.click('#tabbtn-'+tab); await pg.wait_for_timeout(150); await grab('tab2-'+tab)
        await pg.evaluate("LUMEN.loadSet()"); await pg.wait_for_timeout(1500); await pg.evaluate("LUMEN.runBatch()"); await pg.wait_for_timeout(4000); await grab('lot')
        await pg.evaluate("LUMEN.undo()"); await pg.wait_for_timeout(300); await grab('undo')
        # tutoriels, TP
        await pg.evaluate("LUMEN.tutoStart('echelle')"); await pg.wait_for_timeout(1200); await grab('tuto')
        await pg.evaluate("LUMEN.tpEditor()"); await pg.wait_for_timeout(300); await grab('tped'); await closem()
        await pg.evaluate("LUMEN.tpStart(LUMEN.tpDefault())"); await pg.wait_for_timeout(400); await grab('tpstart'); await pg.evaluate("document.querySelector('#mAct button').click()"); await pg.wait_for_timeout(1500); await grab('tp')
        await pg.evaluate("LUMEN.guide.tp=null")
        await pg.evaluate("document.querySelectorAll('#menubar button')[0].click()"); await pg.wait_for_timeout(100)
        await pg.evaluate("()=>{const it=[...document.querySelectorAll('.dd .it')].find(e=>/FRAP/.test(e.innerText)); it.click()}"); await pg.wait_for_timeout(2500); await grab('frap'); await closem()
        await pg.evaluate("document.querySelectorAll('#menubar button')[0].click()"); await pg.wait_for_timeout(100)
        await pg.evaluate("()=>{const it=[...document.querySelectorAll('.dd .it')].find(e=>/3D/.test(e.innerText)); it.click()}"); await pg.wait_for_timeout(3500); await grab('3d'); await pg.evaluate("()=>{document.querySelectorAll('button').forEach(b=>{if(/^(Fermer|Close)$/.test(b.innerText))b.click()})}"); await pg.wait_for_timeout(300); await grab('pile')
        # pile 3D, FRAP
        await pg.evaluate("document.querySelector('#menubar').dispatchEvent(new Event('x'))")
        miss=await pg.evaluate("Object.keys(LX.i18nMiss)")
        json.dump({'miss':miss,'texts':texts,'report':rep,'errs':errs},open('/tmp/crawl_'+LANG+'.json','w'),ensure_ascii=False)
        print('errs',errs[:5]); await b.close()
asyncio.run(main())
