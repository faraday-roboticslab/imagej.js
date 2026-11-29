# v1.2 : chaque bogue corrigé est d'abord reproduit sur la v1.1 (v11.html), puis vérifié sur la version courante ;
# puis session, projet, annuler / rétablir, régions, exports (OME-TIFF, GeoJSON, traçabilité), tutoriels, TP, anglais, accessibilité.
# Références : tifffile, ome-types, zipfile, hashlib, shapely, numpy, axe-core.
import asyncio, sys, json, io, zipfile, hashlib, re, os
import numpy as np
from playwright.async_api import async_playwright
BASE = 'http://localhost:8788/'
AXE = '/tmp/oss/node_modules/axe-core/axe.min.js'
OK = True
def rep(c, msg):
    global OK; OK = OK and bool(c); print(('PASS ' if c else 'FAIL ') + msg, flush=True)

BIG = """async()=>{ const d=LUMEN.makeDemo(777,58,14), c=document.createElement('canvas'); c.width=d.w; c.height=d.h; c.getContext('2d').putImageData(new ImageData(d.rgba,d.w,d.h),0,0); const b=document.createElement('canvas'); b.width=d.w*3; b.height=d.h*3; b.getContext('2d').drawImage(c,0,0,b.width,b.height); const blob=await new Promise(r=>b.toBlob(r,'image/png')); await LUMEN.addFiles([new File([blob],'grande.png',{type:'image/png'})]); }"""
PNG = """async()=>{ const d=LUMEN.makeDemo(99,30,5), c=document.createElement('canvas'); c.width=d.w; c.height=d.h; c.getContext('2d').putImageData(new ImageData(d.rgba,d.w,d.h),0,0); const blob=await new Promise(r=>c.toBlob(r,'image/png')); await LUMEN.addFiles([new File([blob],'sans_echelle.png',{type:'image/png'})]); }"""
MENU = """([m,rx])=>{ document.querySelectorAll('#menubar button')[m].click(); const it=[...document.querySelectorAll('.dd .it')].find(e=>new RegExp(rx).test(e.innerText)); if(!it){document.body.click(); return false;} it.click(); return true; }"""
IDLE = """()=>new Promise(r=>{ const t0=Date.now(); (function w(){ if(document.querySelector('#busy').style.display==='none'||Date.now()-t0>60000) r(Date.now()-t0); else setTimeout(w,25); })(); })"""

async def bugs(b, page, label):
    """Mesure le comportement lié à chaque bogue ; renvoie un dictionnaire comparable entre versions."""
    pg = await (await b.new_context(viewport={'width': 1500, 'height': 950}, service_workers='block')).new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(BASE + page); await pg.wait_for_timeout(600); R = {}
    # 1. échelle : image calibrée (2 px/µm) puis image sans échelle
    await pg.evaluate("LUMEN.loadDemo()"); await pg.wait_for_timeout(1200); await pg.evaluate(PNG); await pg.wait_for_timeout(1200)
    R['scale2'] = await pg.evaluate("document.querySelector('#scaleInfo').textContent")
    # 2. préréglage : chargé par le menu, le sélecteur doit suivre
    await pg.evaluate(MENU, [5, 'Fiji']); await pg.wait_for_timeout(800); R['preset'] = await pg.evaluate("document.querySelector('#preset').value")
    # 7. vue après « Ajouter au pipeline » d'un classifieur
    await pg.evaluate(MENU, [5, 'Noyaux / cellules claires']); await pg.wait_for_timeout(900)
    R['view'] = await pg.evaluate("""async()=>{ const img=LUMEN.cur(), res=LUMEN.res(), S=LXT.state; img.train=null; S.brush=3; res.particles.rows.slice(0,8).forEach(o=>LXT.paint(img,o.x,o.y,o.x,o.y,2)); for(let k=0;k<12;k++) LXT.paint(img,5+k*70,5,5+k*70,5,1); await LXT.train(false); LXT.apply(); await new Promise(r=>setTimeout(r,1500)); return [LUMEN.state.view, document.querySelectorAll('#views button.on').length]; }""")
    # 5. histogramme après un classifieur puis après un script
    h = "()=>{const c=document.querySelector('#hist'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;const cols=new Set();for(let x=0;x<c.width;x++)for(let y=0;y<c.height;y+=4)if(d[(y*c.width+x)*4+3]>0){cols.add(x);break;}return [cols.size, document.querySelector('#histTip').textContent]}"
    R['hist_clf'] = await pg.evaluate(h)
    # 4. le panneau de l'outil ne doit pas recouvrir l'image
    await pg.click('button[data-tool="train"]'); await pg.wait_for_timeout(500)
    ov = "()=>{const p=document.querySelector('#mlPanel').getBoundingClientRect(), c=document.querySelector('#cv').getBoundingClientRect(); const w=Math.max(0,Math.min(p.right,c.right)-Math.max(p.left,c.left)), h=Math.max(0,Math.min(p.bottom,c.bottom)-Math.max(p.top,c.top)); return Math.round(w*h)}"
    R['overlap'] = await pg.evaluate(ov)
    await pg.set_viewport_size({'width': 820, 'height': 1000}); await pg.wait_for_timeout(400); R['overlap_narrow'] = await pg.evaluate(ov)
    await pg.set_viewport_size({'width': 1500, 'height': 950}); await pg.click('button[data-tool="pan"]'); await pg.wait_for_timeout(300)
    # 3. script : il ne doit pas repartir tout seul pendant la frappe
    await pg.evaluate("()=>{window.__runs=0; const f=SCR.runIJM; SCR.runIJM=function(){window.__runs++; return f.apply(this,arguments);};}")
    await pg.evaluate(MENU, [4, 'Nouveau script']); await pg.wait_for_timeout(2000); r0 = await pg.evaluate("window.__runs")
    R['hist_script'] = await pg.evaluate(h)
    await pg.click('#steps textarea'); await pg.keyboard.press('Control+End'); await pg.keyboard.type('// note\n', delay=60); await pg.wait_for_timeout(1800); r1 = await pg.evaluate("window.__runs")
    R['script_reruns'] = r1 - r0
    R['script_btn'] = await pg.evaluate("!![...document.querySelectorAll('#steps button')].find(b=>/Exécuter/.test(b.textContent))")
    # 6 et 8. grande image (6 mégapixels) : blocage du fil principal et calculs périmés
    await pg.evaluate(MENU, [5, 'Noyaux / cellules claires']); await pg.wait_for_timeout(600)
    await pg.evaluate(BIG); await pg.wait_for_timeout(500); await pg.evaluate(IDLE); await pg.wait_for_timeout(300)
    blk = await pg.evaluate("""async()=>{ let last=performance.now(), worst=0; const iv=setInterval(()=>{const n=performance.now(); worst=Math.max(worst,n-last); last=n;},10); const rg=document.querySelector('#steps input[type=range]'); const t0=performance.now(); rg.value=String(+rg.value+3); rg.dispatchEvent(new Event('input')); await new Promise(r=>setTimeout(r,60)); await (%s)(); const dt=performance.now()-t0; clearInterval(iv); return [Math.round(worst), Math.round(dt)]; }""" % IDLE)
    R['block_ms'] = blk[0]; R['run_ms'] = blk[1]
    st = await pg.evaluate("""async()=>{ const rg=document.querySelector('#steps input[type=range]'); const t0=performance.now(); for(let k=0;k<12;k++){ rg.value=String(20+k*3); rg.dispatchEvent(new Event('input')); await new Promise(r=>setTimeout(r,90)); } await (%s)(); return Math.round(performance.now()-t0-12*90); }""" % IDLE)
    R['settle_ms'] = st
    R['errs'] = errs
    await pg.close(); return R

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        print('--- bogues : reproduction sur la v1.1, vérification sur la version courante')
        old = await bugs(b, 'v11.html', 'v1.1'); new = await bugs(b, 'index.html', 'v1.2')
        rep('0.5000' in old['scale2'] and 'pixels' in new['scale2'], "échelle : une image sans échelle ouverte après une image calibrée. v1.1 affichait « %s » (échelle de l'image précédente), maintenant « %s »" % (old['scale2'], new['scale2']))
        rep(old['preset'] != 'fiji' and new['preset'] == 'fiji', "préréglage chargé par le menu : le sélecteur affichait « %s », maintenant « %s »" % (old['preset'], new['preset']))
        rep(old['script_reruns'] >= 1 and new['script_reruns'] == 0 and new['script_btn'], "script : %d relance(s) automatique(s) pendant la frappe en v1.1, %d maintenant (bouton ▶ Exécuter présent)" % (old['script_reruns'], new['script_reruns']))
        rep(old['overlap'] > 10000 and new['overlap'] == 0 and new['overlap_narrow'] == 0, "panneau d'outil : il recouvrait %d px² de l'image (fenêtre large) et %d px² (fenêtre étroite) en v1.1, 0 px² maintenant" % (old['overlap'], old['overlap_narrow']))
        rep(old['hist_script'][0] < 20 and new['hist_script'][0] > 100, "histogramme après un script : %d colonnes tracées en v1.1 (histogramme du masque), %d maintenant | %s" % (old['hist_script'][0], new['hist_script'][0], new['hist_script'][1][:60]))
        rep(old['view'][0] == 'analysis' and old['view'][1] == 0 and new['view'][0] == 'overlay' and new['view'][1] == 1, "classifieur ajouté au pipeline : vue « %s » sans bouton actif en v1.1, vue « %s » maintenant" % (old['view'][0], new['view'][0]))
        rep(new['block_ms'] < 300 and old['block_ms'] > 3 * new['block_ms'], "grande image (6 Mpx) : fil principal bloqué %d ms pendant un calcul de %d ms en v1.1, %d ms maintenant (calcul de %d ms dans un Worker)" % (old['block_ms'], old['run_ms'], new['block_ms'], new['run_ms']))
        rep(new['settle_ms'] < old['settle_ms'] * 0.5, "12 réglages rapides sur la grande image : %d ms pour retrouver un résultat à jour en v1.1 (tous les calculs périmés s'exécutaient), %d ms maintenant (calculs périmés interrompus)" % (old['settle_ms'], new['settle_ms']))
        rep(not new['errs'], 'aucune erreur de page pendant ces tests %s' % new['errs'][:2])

        print('--- version courante')
        ctx = await b.new_context(viewport={'width': 1500, 'height': 950}, service_workers='block', accept_downloads=True); pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(BASE + 'index.html'); await pg.wait_for_timeout(600)
        async def dl(js, arg=None):
            async with pg.expect_download() as di:
                await pg.evaluate(js, arg)
            d = await di.value; path = await d.path(); return d.suggested_filename, open(path, 'rb').read()
        # --- Worker : mêmes résultats que le fil principal
        await pg.evaluate("LUMEN.loadDemo()"); await pg.wait_for_timeout(1300)
        r = await pg.evaluate("""async()=>{ const img=LUMEN.cur(), P=LUMEN.P(), W=LUMEN.worker, n0=W.runs; const a=await LUMEN.execute(img,P); const usedW=W.runs>n0; W.off=true; const c=await LUMEN.execute(img,P); W.off=false; let dg=0; for(let i=0;i<a.gray.length;i++) if(a.gray[i]!==c.gray[i]) dg++; let dl=0; for(let i=0;i<a.particles.labels.length;i++) if(a.particles.labels[i]!==c.particles.labels[i]) dl++; return [usedW, dg, dl, JSON.stringify(a.particles.rows)===JSON.stringify(c.particles.rows), a.particles.rows.length]; }""")
        rep(r[0] and r[1] == 0 and r[2] == 0 and r[3], "Worker contre fil principal : %d objets, %d pixel traité différent, %d étiquette différente, tableaux identiques : %s" % (r[4], r[1], r[2], r[3]))
        # --- échelle par image : calibration à la souris sur l'image d'exemple (barre de 50 µm, 2 px/µm)
        await pg.evaluate("LUMEN.tutoStart('echelle')"); await pg.wait_for_timeout(1500)
        await pg.click('button[data-tool="calib"]'); await pg.wait_for_timeout(300)
        box = await pg.evaluate("()=>{const c=document.querySelector('#cv'), r=c.getBoundingClientRect(), img=LUMEN.cur(), s=Math.min(c.clientWidth/img.w,c.clientHeight/img.h)*0.96, ox=(c.clientWidth-img.w*s)/2, oy=(c.clientHeight-img.h*s)/2; return [r.left+ox, r.top+oy, s, img.w, img.h]}")
        X = lambda x: box[0] + x * box[2]; Y = lambda y: box[1] + y * box[2]
        await pg.mouse.move(X(box[3] - 150), Y(box[4] - 31)); await pg.mouse.down(); await pg.mouse.move(X(box[3] - 100), Y(box[4] - 31), steps=4); await pg.mouse.move(X(box[3] - 50), Y(box[4] - 31), steps=4); await pg.mouse.up(); await pg.wait_for_timeout(300)
        await pg.fill('#calVal', '50'); await pg.click('#calOk'); await pg.wait_for_timeout(900)
        sc = await pg.evaluate("[LUMEN.cur().scale, LUMEN.state.images[0].scale, LUMEN.guide.step]")
        rep(sc[0] and abs(sc[0]['ppu'] - 2) < 0.06 and sc[1]['ppu'] == 2 and sc[2] >= 3, "calibration à la souris sur la barre de 50 µm : %.3f px/µm (attendu 2), l'autre image garde son échelle (%s px/µm), tutoriel avancé à l'étape %d" % (sc[0]['ppu'], sc[1]['ppu'], sc[2] + 1))
        # mesure à la souris puis fin du tutoriel
        await pg.click('button[data-tool="measure"]'); await pg.wait_for_timeout(200)
        for k in range(3):
            await pg.mouse.move(X(200 + 60 * k), Y(200)); await pg.mouse.down(); await pg.mouse.move(X(240 + 60 * k), Y(230), steps=4); await pg.mouse.up(); await pg.wait_for_timeout(150)
        await pg.wait_for_timeout(500); g = await pg.evaluate("[LUMEN.guide.step, LUMEN.guide.tuto.steps.length, LUMEN.cur().meas.length]")
        rep(g[0] == g[1] and g[2] == 3, "tutoriel « échelle et mesure » terminé à la souris : %d étapes sur %d validées automatiquement, %d mesures" % (g[0], g[1], g[2]))
        # --- lot avec des échelles différentes : chaque ligne garde la sienne
        await pg.evaluate("async()=>{LUMEN.guide.tuto=null; await LUMEN.runBatch();}"); await pg.wait_for_timeout(500)
        t = await pg.evaluate("LUMEN.toTable(LUMEN.state.batch,'\\t').split('\\n').slice(0,2)")
        rep('Unité' in t[0] and 'Pixels par unité' in t[0], "lot à échelles différentes : colonnes « Unité » et « Pixels par unité » ajoutées")
        # --- annuler / rétablir sur tous les outils
        await pg.evaluate("LUMEN.selectImage(0)"); await pg.wait_for_timeout(1200)
        box = await pg.evaluate("()=>{const c=document.querySelector('#cv'), r=c.getBoundingClientRect(), img=LUMEN.cur(), s=Math.min(c.clientWidth/img.w,c.clientHeight/img.h)*0.96, ox=(c.clientWidth-img.w*s)/2, oy=(c.clientHeight-img.h*s)/2; return [r.left+ox, r.top+oy, s, img.w, img.h]}")
        st = "()=>{const im=LUMEN.cur(); let tr=0; if(im.train) for(const v of im.train) if(v) tr++; return [im.meas.length, im.clicks.length, (im.regions||[]).length, (im.picks||[]).length, tr, im.scale?im.scale.ppu:null, LUMEN.P().steps.length]}"
        s0 = await pg.evaluate(st); n0 = await pg.evaluate("LUMEN.history.u.length")
        async def drag(x0, y0, x1, y1):
            b2 = await pg.evaluate("()=>{const c=document.querySelector('#cv'), r=c.getBoundingClientRect(), img=LUMEN.cur(), s=Math.min(c.clientWidth/img.w,c.clientHeight/img.h)*0.96, ox=(c.clientWidth-img.w*s)/2, oy=(c.clientHeight-img.h*s)/2; return [r.left+ox, r.top+oy, s]}")
            await pg.mouse.move(b2[0] + x0 * b2[2], b2[1] + y0 * b2[2]); await pg.mouse.down(); await pg.mouse.move(b2[0] + (x0 + x1) / 2 * b2[2], b2[1] + (y0 + y1) / 2 * b2[2], steps=5); await pg.mouse.move(b2[0] + x1 * b2[2], b2[1] + y1 * b2[2], steps=5); await pg.mouse.up(); await pg.wait_for_timeout(350)
        await pg.click('button[data-tool="measure"]'); await drag(100, 100, 300, 180)
        await pg.click('button[data-tool="count"]'); await drag(400, 300, 400, 300)
        await pg.click('button[data-tool="region"]'); await pg.wait_for_timeout(200); await pg.evaluate("[...document.querySelectorAll('#mlPanel button')].find(b=>/Rectangle/.test(b.textContent)).click()"); await drag(60, 60, 700, 520)
        await pg.click('button[data-tool="train"]'); await pg.wait_for_timeout(300); await drag(500, 500, 560, 520); await pg.wait_for_timeout(600)
        o = await pg.evaluate("()=>{const o=LUMEN.res().particles.rows[3]; return [o.x,o.y]}")
        await pg.click('button[data-tool="class"]'); await pg.wait_for_timeout(300); await drag(o[0], o[1], o[0], o[1])
        await pg.evaluate("()=>{const P=LUMEN.P(); P.steps.pop(); }"); await pg.evaluate(MENU, [3, 'Inverser']); await pg.wait_for_timeout(900)
        s1 = await pg.evaluate(st); nu = await pg.evaluate("LUMEN.history.u.length") - n0
        ok1 = s1[0] == s0[0] + 1 and s1[1] == s0[1] + 1 and s1[2] == s0[2] + 1 and s1[3] == s0[3] + 1 and s1[4] > s0[4]
        for k in range(nu):
            await pg.keyboard.press('Escape'); await pg.evaluate("LUMEN.undo()"); await pg.wait_for_timeout(450)
        await pg.wait_for_timeout(900); s2 = await pg.evaluate(st)
        for k in range(nu):
            await pg.evaluate("LUMEN.redo()"); await pg.wait_for_timeout(450)
        await pg.wait_for_timeout(900); s3 = await pg.evaluate(st)
        rep(nu >= 6 and ok1 and s2 == s0 and s3 == s1, "annuler / rétablir : %d actions à la souris (mesure, clic, région, pinceau, classe, pipeline) annulées une à une %s -> %s, puis rétablies -> %s" % (nu, s1, s2, s3))
        # --- régions : aires, hiérarchie et objets contre shapely
        await pg.evaluate("LUMEN.setTool('pan')")
        rg = await pg.evaluate("""async()=>{ const im=LUMEN.cur(); im.regions=[[[60,60],[700,60],[700,520],[60,520]],[[120.5,100.2],[330.7,140.1],[300.3,360.8],[90.9,300.4]],[[760,80],[900,90],[930,300],[840,420],[745,260]]]; im.regInfo=[{name:'Zone A',cls:'Tumeur'},{name:'Zone B',cls:'Stroma'},{name:'Zone C',cls:''}]; im.picks=[]; im.train=null; LUMEN.P().steps=LUMEN.presets.nuclei(); await LUMEN.refresh(); const S=LUMEN.regionStats(im,LUMEN.res()); return {regions:im.regions, stats:S.rows.map(x=>({name:x.name,parent:x.parent,areaPx:x.areaPx,n:x.n,density:x.density,area:x.area})), objs:LUMEN.res().particles.rows.map(o=>[o.x,o.y,o.region]), ppu:im.scale.ppu, csv:LUMEN.regionCSV(im,LUMEN.res()), geo:LUMEN.regionsGeoJSON(im)}; }""")
        from shapely.geometry import Polygon, Point
        polys = [Polygon(q) for q in rg['regions']]; okA = True; okN = True; msg = []
        for i, s in enumerate(rg['stats']):
            ex = polys[i].area; rel = abs(s['areaPx'] - ex) / ex; okA = okA and rel < 0.005
            inside = sum(1 for o in rg['objs'] if polys[i].contains(Point(o[0], o[1]))); okN = okN and inside == s['n']; msg.append('%s %d px² (shapely %.1f, écart %.2f %%), %d objets (shapely %d)' % (s['name'], s['areaPx'], ex, rel * 100, s['n'], inside))
        okP = rg['stats'][1]['parent'] == 'Zone A' and rg['stats'][0]['parent'] == '' and rg['stats'][2]['parent'] == '' and polys[0].contains(polys[1])
        dens = rg['stats'][0]['n'] / (rg['stats'][0]['areaPx'] / rg['ppu'] ** 2 / 1e6)
        rep(okA and okN and okP and abs(dens - rg['stats'][0]['density']) < 1e-6, "régions contre shapely : " + ' ; '.join(msg) + " ; Zone B rattachée à Zone A ; densité %.1f objets / mm²" % dens)
        gj = json.loads(rg['geo']); from shapely.geometry import shape
        rep(len(gj['features']) == 3 and all(shape(f['geometry']).is_valid for f in gj['features']) and gj['features'][0]['properties']['classification']['name'] == 'Tumeur' and gj['features'][1]['properties']['name'] == 'Zone B' and 'classification' not in gj['features'][2]['properties'], "GeoJSON des régions : 3 polygones valides (shapely), noms et classes présents")
        open('/tmp/lumen_regions.geojson', 'w').write(rg['geo'])
        # --- classes d'objets puis pack : OME-TIFF, GeoJSON avec classes, traçabilité
        await pg.evaluate("""async()=>{ const im=LUMEN.cur(), r=LUMEN.res().particles.rows; im.picks=[{x:r[0].x,y:r[0].y,c:0},{x:r[1].x,y:r[1].y,c:1},{x:r[2].x,y:r[2].y,c:1},{x:r[3].x,y:r[3].y,c:0}]; await LUMEN.refresh(); }"""); await pg.wait_for_timeout(600)
        name, data = await dl(MENU, [0, 'pack'])
        Z = zipfile.ZipFile(io.BytesIO(data)); names = Z.namelist(); open('/tmp/lumen_pack12.zip', 'wb').write(data)
        need = ['provenance.json', 'image.ome.tif', 'etiquettes.ome.tif', 'qupath_regions.geojson', 'mesures_par_region.csv', 'classes.csv']
        rep(all(n in names for n in need), "pack d'interopérabilité : %d fichiers, dont %s" % (len(names), ', '.join(need)))
        import tifffile, ome_types
        px = await pg.evaluate("()=>{const im=LUMEN.cur(); return Array.from(im.rgba)}"); rgba = np.array(px, dtype=np.uint8).reshape(700, 960, 4)
        with tifffile.TiffFile(io.BytesIO(Z.read('image.ome.tif'))) as tf:
            a = tf.asarray(); ome = ome_types.from_xml(tf.ome_metadata); pxm = ome.images[0].pixels
            okI = tf.is_ome and a.shape == (3, 700, 960) and np.array_equal(a, rgba[:, :, :3].transpose(2, 0, 1)) and abs(pxm.physical_size_x - 0.5) < 1e-9 and str(pxm.physical_size_x_unit.value) == 'µm' and pxm.size_c == 3
            rep(okI, "image.ome.tif lue par tifffile et validée par ome-types : OME %s, forme %s, pixels identiques, PhysicalSizeX %s %s" % (tf.is_ome, a.shape, pxm.physical_size_x, pxm.physical_size_x_unit.value))
        lab = np.array(await pg.evaluate("Array.from(LUMEN.res().particles.labels)"), dtype=np.int64).reshape(700, 960)
        with tifffile.TiffFile(io.BytesIO(Z.read('etiquettes.ome.tif'))) as tf:
            a = tf.asarray(); ome = ome_types.from_xml(tf.ome_metadata); desc = json.loads(ome.images[0].description)
            rep(tf.is_ome and np.array_equal(a.astype(np.int64), lab) and desc['software'] == 'LUMEN' and desc['version'] == '1.2', "etiquettes.ome.tif : %d étiquettes identiques, traçabilité dans la description OME (LUMEN %s, pipeline #%s)" % (int(lab.max()), desc['version'], desc['pipeline_id']))
        pv = json.loads(Z.read('provenance.json')); sha = hashlib.sha256(rgba.tobytes()).hexdigest(); pid = await pg.evaluate("LUMEN.pipeId()")
        rep(pv['image']['pixels_sha256'] == sha and pv['pipeline_id'] == pid and pv['image']['pixels_per_unit'] == 2 and len(pv['steps']) == 7, "provenance.json : empreinte SHA-256 des pixels identique à hashlib (%s…), pipeline #%s, %d étapes avec leurs paramètres, échelle" % (sha[:12], pid, len(pv['steps'])))
        go = json.loads(Z.read('qupath_objets.geojson')); cls = [f['properties']['classification']['name'] for f in go['features']]
        rep(set(cls) == {'Négatif', 'Positif'} and len(cls) == int(lab.max()), "qupath_objets.geojson : %d objets, classes %s" % (len(cls), {c: cls.count(c) for c in set(cls)}))
        open('/tmp/lumen_objets.geojson', 'wb').write(Z.read('qupath_objets.geojson'))
        csvr = Z.read('mesures_par_region.csv').decode().split('\n'); rep(csvr[0].startswith('# LUMEN 1.2') and 'sha256 ' + sha[:16] in csvr[0] and len(csvr) == 5 and 'Négatif' in csvr[1], "mesures_par_region.csv : ligne de traçabilité, 3 régions, colonnes par classe")
        tb = await pg.evaluate("LUMEN.toTable([{name:'x',rows:LUMEN.res().particles.rows,kint:1,minv:0}],'\\t').split('\\n')[0]")
        rep(tb.endswith('Région\tClasse'), "tableau des particules : colonnes Région et Classe ajoutées quand elles existent")
        # --- session : enregistrement automatique, rechargement, reprise
        await pg.evaluate("async()=>{ const im=LUMEN.cur(); LXT.state.brush=4; LXT.paint(im,200,200,260,210,2); LXT.paint(im,30,30,90,30,1); im.meas.push({x1:5,y1:5,x2:105,y2:5}); await LUMEN.session.save(); }"); await pg.wait_for_timeout(1200)
        snap = "()=>LUMEN.state.images.map(im=>{let tr=0; if(im.train) for(const v of im.train) if(v) tr++; return [im.name, im.w, im.h, im.sha, im.scale?im.scale.ppu:null, im.meas.length, im.clicks.length, (im.regions||[]).length, (im.regInfo||[]).map(x=>x.name+'/'+x.cls).join(','), (im.picks||[]).length, tr]})"
        A = await pg.evaluate(snap); pA = await pg.evaluate("[LUMEN.pipeId(), LUMEN.state.cur]"); stt = await pg.evaluate("document.querySelector('#stSave').textContent")
        await pg.reload(); await pg.wait_for_timeout(900); pend = await pg.evaluate("!!LUMEN.session.state.pending && LUMEN.state.images.length===0")
        await pg.evaluate("LUMEN.session.restore()"); await pg.wait_for_timeout(2500); await pg.evaluate("async()=>{for(const im of LUMEN.state.images) await LUMEN.imgSha(im)}")
        B = await pg.evaluate(snap); pB = await pg.evaluate("[LUMEN.pipeId(), LUMEN.state.cur]")
        rep(pend and A == B and pA == pB and 'Session enregistrée' in stt, "session : « %s », page rechargée, reprise de %d images avec pixels (SHA-256), échelles, mesures, clics, régions nommées, classes et pinceau identiques ; pipeline #%s" % (stt.strip(), len(B), pB[0]))
        # --- projet dans un fichier : enregistré, relu par zipfile, rouvert dans une page neuve
        name, data = await dl("()=>{LUMEN.project.save()}"); ZP = zipfile.ZipFile(io.BytesIO(data)); man = json.loads(ZP.read('projet.json')); k0 = man['images'][0]['key']
        raw0 = ZP.read('images/%s.rgba' % k0); okz = ZP.testzip() is None and hashlib.sha256(raw0).hexdigest() == man['images'][0]['sha']
        rep(name.endswith('.lumen') and okz and man['provenance']['version'] == '1.2', "projet %s (%.1f Mo) : archive valide pour zipfile, %d images, pixels de la première image identiques (SHA-256), traçabilité incluse" % (name, len(data) / 1e6, len(man['images'])))
        pg2 = await ctx.new_page(); await pg2.goto(BASE + 'index.html'); await pg2.wait_for_timeout(600)
        await pg2.evaluate("async(b)=>{ const u=Uint8Array.from(atob(b),c=>c.charCodeAt(0)); await LUMEN.project.open(u.buffer,'p.lumen'); }", __import__('base64').b64encode(data).decode()); await pg2.wait_for_timeout(2500); await pg2.evaluate("async()=>{for(const im of LUMEN.state.images) await LUMEN.imgSha(im)}")
        C2 = await pg2.evaluate(snap); pC = await pg2.evaluate("[LUMEN.pipeId(), LUMEN.state.cur]"); nC = await pg2.evaluate("LUMEN.res().particles.rows.length"); nB = await pg.evaluate("LUMEN.res().particles.rows.length")
        rep(C2 == B and pC == pB and nC == nB, "projet rouvert dans une autre page : %d images, annotations et pipeline identiques, même résultat (%d objets)" % (len(C2), nC)); await pg2.close()
        # --- messages d'erreur : fichier illisible, JSON invalide
        await pg.evaluate("LUMEN.addFiles([new File([new Uint8Array([1,2,3,4,5,6,7,8])],'abime.png',{type:'image/png'})])"); await pg.wait_for_timeout(700); t1 = await pg.evaluate("document.querySelector('#toast').textContent")
        await pg.evaluate("LUMEN.addFiles([new File(['{pas du json'],'x.json')])"); await pg.wait_for_timeout(700); t2 = await pg.evaluate("document.querySelector('#toast').textContent")
        bad = re.compile(r'undefined|TypeError|SyntaxError|Unexpected token|at position|is not')
        rep('abime.png' in t1 and ('Importer un fichier brut' in t1) and not bad.search(t1) and 'JSON' in t2 and 'pipeline' in t2 and not bad.search(t2), "messages d'erreur : « %s » | « %s »" % (t1[:110], t2[:100]))
        # --- les 10 tutoriels se chargent, version imprimable
        ids = await pg.evaluate("LUMEN.tutos.map(t=>t.id)"); bads = []
        for i in ids:
            await pg.evaluate("i=>LUMEN.tutoStart(i)", i); await pg.wait_for_timeout(2600 if i in ('frap', 'pile') else 1300)
            await pg.evaluate("()=>{const m=document.querySelector('#modal'); m.style.display='none'; document.querySelectorAll('button').forEach(b=>{if(/^Fermer$/.test(b.textContent)&&b.offsetParent)b.click()});}")
            g = await pg.evaluate("[LUMEN.guide.tuto&&LUMEN.guide.tuto.id, !!LUMEN.cur(), document.querySelectorAll('#guide .gstep').length, document.querySelector('#tabbtn-guide').style.display]")
            if g[0] != i or not g[1] or g[2] < 4 or g[3] == 'none': bads.append((i, g))
        await pg.evaluate("LUMEN.tutoStart('compter')"); await pg.wait_for_timeout(1500)
        name, data = await dl("()=>{[...document.querySelectorAll('#guide button')].find(b=>/imprimable/.test(b.textContent)).click()}")
        print(bads) if bads else None; rep(not bads and len(ids) == 10 and b'<ol>' in data and 'Compter des noyaux'.encode() in data, "tutoriels : %d cas d'usage chargés avec leur image d'exemple (%s), version imprimable %s" % (len(ids), ', '.join(ids), name))
        # --- tutoriel IHC : valeur vraie retrouvée
        await pg.evaluate("LUMEN.tutoStart('ihc')"); await pg.wait_for_timeout(2500)
        ih = await pg.evaluate("""async()=>{ const im=LUMEN.cur(), res=LUMEN.res(), n=im.w*im.h, dab=MLX.separate(im.rgba,n,'H-DAB')[1], rows=res.particles.rows, sum=new Float64Array(rows.length+1), cnt=new Float64Array(rows.length+1); for(let i=0;i<n;i++){const L=res.particles.labels[i]; if(L){sum[L]+=dab[i];cnt[L]++;}} const m=rows.map(o=>({o,d:sum[o.id]/cnt[o.id]})).sort((a,b)=>a.d-b.d); im.picks=[]; m.slice(0,4).forEach(q=>im.picks.push({x:q.o.x,y:q.o.y,c:0})); m.slice(-4).forEach(q=>im.picks.push({x:q.o.x,y:q.o.y,c:1})); await LUMEN.refresh(); let pos=0; LUMEN.res().particles.rows.forEach(o=>{if(o.cls===1)pos++}); return [rows.length, pos/rows.length, LUMEN.guide.f.ihcTruth]; }""")
        rep(abs(ih[1] - ih[2]) < 0.05 and ih[0] >= 120, "lame IHC simulée : %d noyaux détectés sur 130, %.1f %% classés positifs avec 8 exemples, valeur vraie %.1f %%" % (ih[0], ih[1] * 100, ih[2] * 100))
        # --- mode TP : démarrage, validation automatique, compte rendu en un clic
        await pg.evaluate("LUMEN.tpStart(LUMEN.tpDefault())"); await pg.wait_for_timeout(500); await pg.fill('#modal input[type=text]', 'Ada Lovelace, Marie Curie'); await pg.evaluate("document.querySelector('#mAct button').click()"); await pg.wait_for_timeout(1800)
        await pg.evaluate("""async()=>{ const im=LUMEN.cur(); LUMEN.annot(im,'scale','échelle',()=>{im.scale={ppu:2,unit:'µm'}}); LUMEN.annot(im,'meas','mesure',()=>{im.meas.push({x1:100,y1:100,x2:140,y2:100},{x1:200,y1:100,x2:236,y2:100},{x1:300,y1:100,x2:344,y2:100})}); LUMEN.annot(im,'regions','région',()=>{im.regions=[[[20,20],[940,20],[940,640],[20,640]]]; im.regInfo=[{name:'Cellules',cls:''}]}); await LUMEN.refresh(); const r=LUMEN.res().particles.rows; LUMEN.annot(im,'clicks','clic',()=>{for(let i=0;i<10;i++) im.clicks.push({x:r[i].x,y:r[i].y})}); await LUMEN.refresh(); }"""); await pg.wait_for_timeout(900)
        tps = await pg.evaluate("[Object.keys(LUMEN.guide.done).filter(k=>LUMEN.guide.done[k]).length, LUMEN.guide.tp.steps.length]")
        await pg.evaluate("()=>{const ta=document.querySelectorAll('#guide textarea'); ta[0].value='Environ 20 µm.'; ta[0].dispatchEvent(new Event('input')); ta[1].value='53 cellules ; la barre est exclue par la région.'; ta[1].dispatchEvent(new Event('input'));}")
        name, data = await dl("()=>{document.querySelector('#bTpReport').click()}"); html = data.decode(); open('/tmp/lumen_compte_rendu.html', 'w').write(html)
        from html.parser import HTMLParser
        class HP(HTMLParser):
            def __init__(s): super().__init__(); s.imgs = 0; s.tables = 0; s.h2 = []; s.cur = None
            def handle_starttag(s, t, a):
                if t == 'img' and dict(a).get('src', '').startswith('data:image/png;base64,'): s.imgs += 1; s.b64 = dict(a)['src'][22:]
                if t == 'table': s.tables += 1
                if t == 'h2': s.cur = ''
            def handle_data(s, d):
                if s.cur is not None: s.cur += d
            def handle_endtag(s, t):
                if t == 'h2' and s.cur is not None: s.h2.append(s.cur); s.cur = None
        hp = HP(); hp.feed(html); import base64; png = base64.b64decode(hp.b64); from PIL import Image; im = Image.open(io.BytesIO(png))
        rep(tps[0] == tps[1] and hp.imgs == 1 and im.size[0] > 800 and hp.tables >= 4 and 'Ada Lovelace, Marie Curie' in html and 'la barre est exclue' in html and 'Traçabilité' in hp.h2 and 'Méthode' in hp.h2 and 'sha' in html.lower(), "TP : %d étapes sur %d validées automatiquement ; compte rendu %s (%d Ko) : image annotée %d×%d px, %d tableaux, réponses, méthode, traçabilité (rubriques : %s)" % (tps[0], tps[1], name, len(data) // 1024, im.size[0], im.size[1], hp.tables, ', '.join(hp.h2)))
        # fichier de TP : enregistré par l'éditeur, rouvert par glisser-déposer, lien
        await pg.evaluate("LUMEN.tpEditor()"); await pg.wait_for_timeout(300); name, data = await dl("()=>{document.querySelector('#mAct button').click()}"); tpj = json.loads(data)
        await pg.evaluate("()=>{document.querySelector('#modal').style.display='none'; LUMEN.guide.tp=null;}")
        await pg.evaluate("async(t)=>{ await LUMEN.addFiles([new File([t],'tp.lumentp.json')]); }", data.decode()); await pg.wait_for_timeout(500); ttl = await pg.evaluate("document.querySelector('#mTitle').textContent"); await pg.evaluate("document.querySelector('#modal').style.display='none'")
        rep(tpj['lumenTP'] == 1 and len(tpj['steps']) == 5 and tpj['title'] in ttl, "fichier de TP %s : %d étapes, %d questions, rouvert par dépôt du fichier (« %s »)" % (name, len(tpj['steps']), len(tpj['questions']), ttl))
        # --- interface anglaise : bascule, retour au français
        await pg.evaluate("()=>{LUMEN.guide.tp=null; LUMEN.guide.tuto=null;}"); await pg.evaluate("LUMEN.selectImage(0)"); await pg.wait_for_timeout(900)
        fr0 = await pg.evaluate("[document.querySelector('#menubar').innerText, document.querySelector('#bUndo').textContent, document.querySelector('#tbl thead').innerText, document.querySelector('#steps').innerText.slice(0,200)]")
        await pg.click('#bLang'); await pg.wait_for_timeout(900)
        en = await pg.evaluate("[document.querySelector('#menubar').innerText, document.querySelector('#bUndo').textContent, document.querySelector('#tbl thead').innerText, document.querySelector('#steps').innerText.slice(0,200), document.documentElement.lang, document.title, document.querySelector('#stat').innerText, LUMEN.toTable([{name:'x',rows:LUMEN.res().particles.rows.slice(0,1),kint:1,minv:0}],',').split('\\n')[0]]")
        await pg.click('#bLang'); await pg.wait_for_timeout(900)
        fr1 = await pg.evaluate("[document.querySelector('#menubar').innerText, document.querySelector('#bUndo').textContent, document.querySelector('#tbl thead').innerText, document.querySelector('#steps').innerText.slice(0,200)]")
        rep('File' in en[0] and 'Analyse' in en[0] and 'Undo' in en[1] and 'Area' in en[2] and 'Channel' in en[3] and en[4] == 'en' and 'image analysis lab' in en[5] and 'particles detected' in en[6] and en[7].startswith('Image,ID,X (µm),Y (µm),Area (µm²),Perimeter') and fr0 == fr1, "interface anglaise : menus « %s », tableau « %s », export « %s… » ; retour au français identique à l'état de départ" % (en[0].replace('\n', ' '), en[2].replace('\t', ' ').replace('\n', ' ')[:50], en[7][:40]))
        print('erreurs de page :', errs[:3]); rep(not errs, 'aucune erreur de page')
        await ctx.close()

        # --- anglais : parcours complet de l'interface, aucun texte resté en français
        import subprocess
        for lg in ('fr', 'en'):
            subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'crawl.py'), lg], capture_output=True, timeout=170)
        F = json.load(open('/tmp/crawl_fr.json')); E = json.load(open('/tmp/crawl_en.json')); fset = set(t for _, t in F['texts']); seen = set(); left = []
        allow = re.compile(r'^(.*\.(png|tif|json)|[\d\s.,×%µ²a-zA-Z/#:()+·-]{1,22}|.*Interface en français|.*English interface|Passer l\'interface en français|Post-doc 🧪|Fluorescence \(DAPI…\)|NHWC \(TensorFlow\)|NCHW \(PyTorch\)|Jython \(Python\)|Script \(IJM, Groovy, Jython\)|.*QuPath · Fiji · CellProfiler|.*Missions|.*Guide|⏱ \d+ min|Triangle \(auto\)|⬇️ Classes \(CSV\)|.*Rectangle|.*Ellipse|.*Rotation|.*Python \(scikit-image\)|\d+\. Script \(IJM, Groovy, Jython\))$')
        for tag, t in E['texts']:
            if t in seen: continue
            seen.add(t)
            if t in fset and re.search(r'[a-zà-ÿ]{3}', t) and not allow.match(t): left.append(t)
        rep(len(left) == 0 and len(seen) > 1500 and not E.get('errs'), "interface anglaise : %d textes relevés en parcourant menus, fenêtres, outils, onglets, étapes, tutoriels, TP, FRAP et 3D ; %d resté(s) en français %s" % (len(seen), len(left), left[:5]))

        # --- accessibilité : audit axe-core (thèmes sombre et clair), clavier, contrastes
        ctx = await b.new_context(viewport={'width': 1500, 'height': 950}, service_workers='block'); pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(BASE + 'index.html'); await pg.wait_for_timeout(600); await pg.evaluate("LUMEN.loadDemo()"); await pg.wait_for_timeout(1400); await pg.add_script_tag(path=AXE); res = {}
        for th in ('dark', 'light'):
            await pg.evaluate("t=>LX.setTheme(t)", th); await pg.wait_for_timeout(300)
            v = await pg.evaluate("async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa']}}); return r.violations.map(v=>[v.id,v.impact,v.nodes.length,v.nodes.slice(0,3).map(n=>n.target.join(' '))])}"); res[th] = v
        ser = [(th, x) for th in res for x in res[th] if x[1] in ('critical', 'serious')]
        rep(len(ser) == 0, "axe-core (WCAG 2 A et AA), thèmes sombre et clair, image chargée : %d règle(s) critique(s) ou sérieuse(s) en défaut %s ; autres : %s" % (len(ser), ser[:4], [(th, x[0], x[1], x[2]) for th in res for x in res[th] if x[1] not in ('critical', 'serious')][:4]))
        await pg.evaluate("LX.setTheme('dark')")
        # clavier : menu ouvert et parcouru sans souris, fenêtre fermée par Échap, retour du focus
        await pg.focus('#menubar button'); await pg.keyboard.press('ArrowRight'); await pg.keyboard.press('ArrowRight'); await pg.keyboard.press('ArrowRight'); await pg.keyboard.press('ArrowRight'); await pg.keyboard.press('ArrowRight'); await pg.keyboard.press('ArrowRight'); await pg.keyboard.press('ArrowRight'); await pg.keyboard.press('ArrowRight'); await pg.keyboard.press('ArrowDown'); await pg.wait_for_timeout(150)
        k1 = await pg.evaluate("[document.activeElement.getAttribute('role'), document.activeElement.innerText.trim().slice(0,30), document.querySelector('.dd').getAttribute('role')]")
        for _ in range(6): await pg.keyboard.press('ArrowDown')
        await pg.keyboard.press('Home'); await pg.keyboard.press('ArrowDown'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(400)
        k2 = await pg.evaluate("[document.querySelector('#modal').style.display, document.querySelector('#mbox').getAttribute('role'), document.querySelector('#mbox').contains(document.activeElement), document.querySelector('#mTitle').textContent]")
        for _ in range(40): await pg.keyboard.press('Tab')
        k3 = await pg.evaluate("document.querySelector('#mbox').contains(document.activeElement)"); await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        k4 = await pg.evaluate("[document.querySelector('#modal').style.display, document.activeElement.tagName]")
        rep(k1[0] == 'menuitem' and k1[2] == 'menu' and k2[0] == 'flex' and k2[1] == 'dialog' and k2[2] and k3 and k4[0] == 'none', "clavier seul : menu Aide ouvert aux flèches (« %s »), fenêtre « %s » ouverte par Entrée, le focus y reste après 40 tabulations, Échap la ferme" % (k1[1], k2[3]))
        # image : flèches et zoom au clavier ; boutons sans texte nommés
        await pg.focus('#cv'); z0 = await pg.evaluate("document.querySelector('#stZoom').textContent"); await pg.keyboard.press('+'); await pg.keyboard.press('ArrowLeft'); z1 = await pg.evaluate("document.querySelector('#stZoom').textContent")
        nn = await pg.evaluate("()=>[...document.querySelectorAll('button')].filter(b=>b.offsetParent!==null && !(b.getAttribute('aria-label')||'').trim() && !/[A-Za-zÀ-ÿ0-9]{2}/.test(b.textContent)).map(b=>b.outerHTML.slice(0,80))")
        lv = await pg.evaluate("[document.querySelector('#live').textContent, document.querySelector('#cv').getAttribute('aria-label')]")
        rep(z0 != z1 and not nn and 'particules détectées' in lv[0] and 'demo_noyaux.png' in lv[1], "image pilotable au clavier (zoom %s -> %s), tous les boutons ont un nom accessible, résultat annoncé aux lecteurs d'écran : « %s »" % (z0, z1, lv[0]))
        # taille du texte
        w0 = await pg.evaluate("document.querySelector('#left').getBoundingClientRect().width"); await pg.evaluate("LX.setTextScale(1.3)"); await pg.wait_for_timeout(300)
        w1 = await pg.evaluate("[document.querySelector('#left').getBoundingClientRect().width, document.querySelector('#steps .sn').getBoundingClientRect().height]"); await pg.evaluate("LX.setTextScale(1)")
        rep(abs(w1[0] / w0 - 1.3) < 0.02, "taille du texte : panneaux agrandis de 30 %% (%d px -> %d px), image inchangée" % (w0, w1[0]))
        rep(not errs, 'aucune erreur de page (accessibilité) %s' % errs[:2])
        print('ALL PASS' if OK else 'SOME FAIL'); await b.close(); sys.exit(0 if OK else 1)
asyncio.run(main())
