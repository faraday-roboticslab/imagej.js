# Cas de test Blosc / zstd / lz4 / zlib encodés par numcodecs (référence C)
import numpy as np, json, base64, os
from numcodecs import Blosc, Zstd, LZ4, Zlib
os.makedirs('/tmp/bl', exist_ok=True); rng = np.random.default_rng(1)
arrs = {'u16': (rng.normal(1000, 300, (301, 257)).clip(0, 65535)).astype('<u2'), 'f32': rng.normal(0, 1, (97, 131)).astype('<f4'), 'u8': rng.integers(0, 40, (333, 111)).astype('u1'), 'i32': np.arange(70001, dtype='<i4')}
cases = []
for name, a in arrs.items():
    for cn in ['blosclz', 'lz4', 'lz4hc', 'zlib', 'zstd']:
        for sh in [0, 1, 2]:
            for bs in [0, 4096]:
                c = Blosc(cname=cn, clevel=5, shuffle=sh, blocksize=bs).encode(a)
                cases.append(dict(name=f'{name}-{cn}-s{sh}-b{bs}', enc=base64.b64encode(c).decode(), raw=base64.b64encode(a.tobytes()).decode(), cfg={'id': 'blosc'}))
    for co in [Zstd(level=3), LZ4(), Zlib()]:
        cases.append(dict(name=f'{name}-{co.codec_id}', enc=base64.b64encode(co.encode(a)).decode(), raw=base64.b64encode(a.tobytes()).decode(), cfg={'id': co.codec_id}))
json.dump(cases, open('/tmp/bl/cases.json', 'w')); print(len(cases), 'cas')
