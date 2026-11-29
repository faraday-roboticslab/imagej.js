# Références Cellpose : flux calculés par cellpose.dynamics sur des masques réels, reconstruits par cellpose.dynamics.compute_masks (pip install "cellpose<4")
import numpy as np, tifffile, json, torch, os
from cellpose import dynamics
os.makedirs('/tmp/cpref', exist_ok=True); os.chdir('/tmp/cpref'); out = {}
S = {'dsb': '/tmp/real/mask2d.tif', 'heart_20x_2': '/tmp/bd/20x/label masks/heart_20x_2.tif', 'kidney_20x_1': '/tmp/bd/20x/label masks/kidney_20x_1.tif'}
for k, f in S.items():
    m = tifffile.imread(f).astype('int32'); dP = dynamics.masks_to_flows(m, device=torch.device('cpu')).astype('float32') * 5.0; cp = ((m > 0) * 12.0 - 6.0).astype('float32')
    r = dynamics.compute_masks(dP, cp, niter=200, cellprob_threshold=0.0, flow_threshold=0.4, device=torch.device('cpu')); lab = r[0] if isinstance(r, tuple) else r
    dP[0].tofile(k + '_dy.bin'); dP[1].tofile(k + '_dx.bin'); cp.tofile(k + '_cp.bin'); lab.astype('int32').tofile(k + '_py.bin'); m.tofile(k + '_gt.bin')
    out[k] = dict(w=int(m.shape[1]), h=int(m.shape[0]), gt=int(len(np.unique(m)) - 1), py=int(lab.max()))
json.dump(out, open('refs.json', 'w')); print(out)
