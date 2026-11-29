# LUMEN v1.2 : le pack produit par tests/e2e19.py est relu par un vrai QuPath 0.6 (Bio-Formats pour l'OME-TIFF, GeoJSON pour les objets et les régions).
# Usage : python3 e2e19.py && python3 interop/check_v12.py     (QuPath : variable QUPATH, /tmp/QuPath/bin/QuPath par défaut ; Xvfb requis)
import subprocess, zipfile, os, re, sys, json
Q = os.environ.get('QUPATH', '/tmp/QuPath/bin/QuPath'); here = os.path.dirname(os.path.abspath(__file__)); os.makedirs('/tmp/qp', exist_ok=True)
Z = zipfile.ZipFile('/tmp/lumen_pack12.zip'); open('/tmp/qp/image.ome.tif', 'wb').write(Z.read('image.ome.tif')); open('/tmp/qp/etiquettes.ome.tif', 'wb').write(Z.read('etiquettes.ome.tif'))
out = subprocess.run('xvfb-run -a %s script -i /tmp/qp/image.ome.tif %s/qupath_v12.groovy' % (Q, here), shell=True, capture_output=True, text=True, timeout=300).stdout
L = [l for l in out.split('\n') if re.match(r'SERVER|DETS|ANN|HIER', l)]; print('\n'.join(L)); ok = True
def rep(c, m):
    global ok; ok = ok and bool(c); print(('PASS ' if c else 'FAIL ') + m)
srv = [l for l in L if l.startswith('SERVER')][0]
rep('960x700 C3 px 0.5' in srv, "image.ome.tif ouverte par QuPath (Bio-Formats) : " + srv[7:] + " (3 canaux, 0,5 µm par pixel attendus)")
dets = [l for l in L if l.startswith('DETS')][0]
rep(dets.startswith('DETS 40') and 'Positif:31' in dets and ':9' in dets, "objets classés importés : " + dets[5:])
ann = {l.split(' | ')[0][4:]: l.split(' | ')[1:] for l in L if l.startswith('ANN')}
rep(ann.get('Zone A', [''])[0] == 'Tumeur' and ann.get('Zone B', [''])[0] == 'Stroma' and abs(float(ann['Zone A'][1]) - 294400) < 1 and abs(float(ann['Zone B'][1]) - 45656.9) < 1, "régions importées avec nom, classe et aire : " + json.dumps(ann, ensure_ascii=False))
hier = {l.split(' ')[1] + ' ' + l.split(' ')[2]: l for l in L if l.startswith('HIER')}
rep('parent=Zone A' in hier.get('Zone B', '') and 'detections=5' in hier.get('Zone B', '') and 'descendants=33' in hier.get('Zone A', '') and 'detections=8' in hier.get('Zone C', ''), "hiérarchie résolue par QuPath identique à LUMEN : Zone B dans Zone A, 32 objets dans Zone A (27 directs + 5 dans Zone B), 5 dans Zone B, 8 dans Zone C")
out2 = subprocess.run('xvfb-run -a %s script -i /tmp/qp/etiquettes.ome.tif %s/qupath_v12_info.groovy' % (Q, here), shell=True, capture_output=True, text=True, timeout=300).stdout
s2 = [l for l in out2.split('\n') if l.startswith('SERVER')]; rep(s2 and 'UINT16' in s2[0] and 'px 0.5' in s2[0] and 'labels' in s2[0], "etiquettes.ome.tif ouverte par QuPath : " + (s2[0][7:] if s2 else 'rien'))
print('ALL PASS' if ok else 'SOME FAIL'); sys.exit(0 if ok else 1)
