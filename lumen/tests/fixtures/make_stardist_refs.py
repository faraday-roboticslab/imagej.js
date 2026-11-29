# Références StarDist : étiquettes de la bibliothèque Python officielle + cartes prob/dist ONNX (pour teststardist.js et e2e12.py)
import numpy as np, tifffile, json, os, onnxruntime as ort
from PIL import Image
from stardist.models import StarDist2D
from stardist.data import test_image_he_2d, test_image_nuclei_2d
from csbdeep.utils import normalize
import stardist.data as sdd
os.makedirs('/tmp/sdref', exist_ok=True); os.makedirs('/tmp/real', exist_ok=True); os.chdir('/tmp/sdref')
D = os.path.join(os.path.dirname(sdd.__file__), 'images'); MOD = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'models') if '__file__' in globals() else '../models'
import shutil; shutil.copy(D + '/img2d.tif', '/tmp/real/img2d.tif'); shutil.copy(D + '/mask2d.tif', '/tmp/real/mask2d.tif')
S = [('dsb', '/tmp/real/img2d.tif')] + [(n, f'/tmp/bd/{d}/images_16bit/{n}.tif') for d, n in [('20x', 'heart_20x_2'), ('20x', 'kidney_20x_1'), ('20x', 'liver_20x_1'), ('40x air', 'heart_40x_air_1'), ('40x oil', 'heart_40x_oil_1'), ('63x oil', 'heart_63x_oil_1')]]
out = {}; m = StarDist2D.from_pretrained('2D_versatile_fluo')
for k, f in S:
    lab, _ = m.predict_instances(normalize(tifffile.imread(f), 1, 99.8)); tifffile.imwrite(f'{k}_sd.tif', lab.astype('uint16')); out[k] = dict(file=f, n=int(lab.max()))
mh = StarDist2D.from_pretrained('2D_versatile_he'); x = test_image_he_2d(); Image.fromarray(x).save('histo.png')
lab, _ = mh.predict_instances(normalize(x, 1, 99.8, axis=(0, 1, 2))); tifffile.imwrite('histo_sd.tif', lab.astype('uint16')); out['histo'] = dict(file='/tmp/sdref/histo.png', n=int(lab.max()), he=True)
for k, v in out.items():
    he = v.get('he'); x = np.array(Image.open(v['file'])).astype('float32') if he else tifffile.imread(v['file']).astype('float32')
    lo, hi = np.percentile(x, [1, 99.8]); x = (x - lo) / (hi - lo + 1e-20); H, W = x.shape[:2]
    xp = np.pad(x, ((0, (-H) % 16), (0, (-W) % 16)) + ((0, 0),) * (x.ndim - 2), mode='reflect'); xp = xp[None] if he else xp[None, ..., None]
    p, d = ort.InferenceSession(MOD + '/stardist_2D_versatile_%s.onnx' % ('he' if he else 'fluo')).run(None, {'input': xp.astype('float32')})
    p[0, ..., 0].astype('float32').tofile(k + '_prob.bin'); d[0].astype('float32').tofile(k + '_dist.bin'); v.update(w=W, h=H, gw=p.shape[2], gh=p.shape[1], thr=0.6924782541382084 if he else 0.479071463157368)
json.dump(out, open('refs.json', 'w'))
# pile 3D réelle annotée (fournie avec StarDist) pour test3dws.js
from scipy import ndimage as ndi
from skimage.filters import threshold_otsu
x3 = tifffile.imread(D + '/img3d.tif'); m3 = tifffile.imread(D + '/mask3d.tif'); bw = x3 > threshold_otsu(x3)
m3.astype('int32').tofile('mask3d.bin'); bw.astype('uint8').tofile('bw3d.bin'); ndi.distance_transform_edt(bw, sampling=(2, 1, 1)).astype('float32').tofile('edt3d.bin')
os.makedirs('/tmp/trk', exist_ok=True); tifffile.imwrite('/tmp/trk/nuclei3d.tif', x3, imagej=True, resolution=(1, 1), metadata={'axes': 'ZYX', 'spacing': 2.0, 'unit': 'um'})
print({k: v['n'] for k, v in out.items()})
