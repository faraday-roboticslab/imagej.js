# Références de lecture CZI / LIF / ND2 produites par les lecteurs de référence (aicspylibczi, readlif, nd2, pylibCZIrw de Zeiss)
import numpy as np, json, itertools, os
from aicspylibczi import CziFile
from readlif.reader import LifFile
import nd2
os.makedirs('/tmp/fref', exist_ok=True); os.chdir('/tmp/fref')
R = '/tmp/gh/AllenCellModeling_aicspylibczi/c_tests/resources/'; L = '/tmp/gh/nimne_readlif/tests/artifacts/'; out = {}
def save(key, planes, extra):
    a = np.stack(planes).astype('float32'); a.tofile(key + '.bin'); out[key] = dict(n=len(planes), shape=list(a.shape[1:]), **extra)
for n in ['s_1_t_1_c_1_z_1', 's_3_t_1_c_3_z_5', 'CD_s_1_t_3_c_2_z_5', 'tiles_time_z', 'mosaic_test']:
    c = CziFile(R + n + '.czi'); dims = c.get_dims_shape()[0]; planes = []
    for t in range(dims.get('T', (0, 1))[1]):
        for ch in range(dims.get('C', (0, 1))[1]):
            for z in range(dims.get('Z', (0, 1))[1]):
                kw = {k: v for k, v in [('T', t), ('C', ch), ('Z', z), ('S', 0)] if k in dims}
                if c.is_mosaic(): planes.append(np.squeeze(c.read_mosaic(scale_factor=1, **{k: v for k, v in kw.items() if k != 'S'})))
                else: planes.append(np.squeeze(c.read_image(**kw)[0]))
    save('czi_' + n, planes, dict(file=R + n + '.czi'))
for f in ['xyzt-example/xyzt-example.lif', 'misc/LeicaLASX_wavelength-sweep_example.lif', 'xz-example/xz-example.lif']:
    l = LifFile(L + f)
    for ser in range(len(l.image_list)):
        im = l.get_image(ser); dn = im.dims_n; dd = im.display_dims
        stack = [k for k in (2, 3) if k in dn and k not in dd]; extras = [k for k in dn if k not in dd and k not in stack]; nz = dn[stack[0]] if stack else 1; planes = []
        for comb in itertools.product(*[range(dn[k]) for k in reversed(extras)]):
            req = dict(zip(reversed(extras), comb))
            for ch in range(im.channels):
                for z in range(nz):
                    r = dict(req)
                    if stack: r[stack[0]] = z
                    planes.append(np.array(im.get_plane(display_dims=dd, c=ch, requested_dims=r)))
        save('lif_' + f.split('/')[-1] + '_' + str(ser), planes, dict(file=L + f, series=ser, scale=list(im.scale)))
with nd2.ND2File('/tmp/gh/soft-matter_pims_nd2/pims_nd2/cluster.nd2') as f:
    a = f.asarray(); save('nd2_cluster', [a[t, z, c] for t in range(a.shape[0]) for c in range(a.shape[2]) for z in range(a.shape[1])], dict(file='/tmp/gh/soft-matter_pims_nd2/pims_nd2/cluster.nd2', vox=list(f.voxel_size())))
try:
    from pylibCZIrw import czi as pyczi
    rng = np.random.default_rng(5); a = (rng.normal(2000, 500, (3, 150, 200)).clip(0, 65535)).astype('uint16')
    for nm, opt in [('zstd0', 'zstd0:ExplicitLevel=3'), ('zstd1', 'zstd1:ExplicitLevel=2;PreProcess=HiLoByteUnpack')]:
        with pyczi.create_czi(f'/tmp/fref/{nm}.czi', exist_ok=True, compression_options=opt) as w:
            for z in range(3): w.write(a[z][..., None], plane={'Z': z, 'C': 0, 'T': 0})
        save('czi_' + nm, list(a), dict(file=f'/tmp/fref/{nm}.czi'))
except ImportError: print('pylibCZIrw absent : CZI zstd non testés')
json.dump(out, open('refs.json', 'w')); print(len(out), 'références')
