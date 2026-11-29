# Références de suivi : time-lapse HeLa réel (Cell Tracking Challenge, sous-ensemble distribué avec trackastra), liens LapTrack et liens par recouvrement
# git clone --depth 1 https://github.com/weigertlab/trackastra /tmp/gh/weigertlab_trackastra ; pip install laptrack
import tifffile, numpy as np, json, os, pandas as pd
from scipy import ndimage as ndi
from laptrack import LapTrack
R = '/tmp/gh/weigertlab_trackastra/trackastra/data/resources/'; os.makedirs('/tmp/trk', exist_ok=True)
mk = tifffile.imread(R + 'Fluo_Hela_02_ERR_SEG.tif'); frames = []; rows = []
for t, m in enumerate(mk):
    ids = [i for i in np.unique(m) if i]; c = ndi.center_of_mass(m > 0, m, ids); frames.append([{'x': float(b), 'y': float(a), 'id': int(i)} for (a, b), i in zip(c, ids)])
    rows += [dict(frame=t, x=float(b), y=float(a), idx=k) for k, (a, b) in enumerate(c)]
ov = []
for t in range(len(mk) - 1):
    a, b = mk[t], mk[t + 1]; ia = {f['id']: k for k, f in enumerate(frames[t])}; ib = {f['id']: k for k, f in enumerate(frames[t + 1])}; fwd = {}
    for i in ia:
        v = b[a == i]; v = v[v > 0]
        if len(v): fwd[i] = int(np.bincount(v).argmax())
    for j in ib:
        v = a[b == j]; v = v[v > 0]
        if len(v):
            i = int(np.bincount(v).argmax())
            if fwd.get(i) == j: ov.append([t, ia[i], ib[j]])
lt = LapTrack(metric='sqeuclidean', cutoff=20 ** 2, gap_closing_cutoff=False, splitting_cutoff=False, merging_cutoff=False)
tdf, _, _ = lt.predict_dataframe(pd.DataFrame(rows), ['x', 'y'], frame_col='frame', only_coordinate_cols=False); tdf = tdf.reset_index(); links = []
for tid, g in tdf.groupby('track_id'):
    g = g.sort_values('frame'); fr = g['frame'].values; ix = g['idx'].values
    links += [[int(fr[k]), int(ix[k]), int(ix[k + 1])] for k in range(len(g) - 1) if fr[k + 1] == fr[k] + 1]
json.dump(dict(frames=frames, overlap=ov, laptrack=links, ntracks_laptrack=int(tdf.track_id.nunique())), open('/tmp/trk/hela.json', 'w'))
x = tifffile.imread(R + 'Fluo_Hela_02_img.tif'); tifffile.imwrite('/tmp/trk/hela_t20.tif', x[:, :512, :640], imagej=True, metadata={'axes': 'TYX'})
print(len(links), 'liens LapTrack', len(ov), 'liens par recouvrement')
