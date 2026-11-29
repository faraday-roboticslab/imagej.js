# OME-Zarr v2 (Blosc) et v3 (Blosc, zstd, sharding) + grande image multiéchelle pour le mode lame
import zarr, numpy as np, shutil, os, numcodecs
from zarr.codecs import BloscCodec, ZstdCodec
D = '/tmp/fx/z3'; os.makedirs(D, exist_ok=True); os.chdir(D)
rng = np.random.default_rng(3); ref = (rng.normal(3000, 800, (2, 2, 3, 70, 90)).clip(0, 65535)).astype('uint16'); np.save('ref.npy', ref)
axes = [{"name": "t", "type": "time"}, {"name": "c", "type": "channel"}, {"name": "z", "type": "space", "unit": "micrometer"}, {"name": "y", "type": "space", "unit": "micrometer"}, {"name": "x", "type": "space", "unit": "micrometer"}]
ms = lambda v: {"version": v, "axes": axes, "datasets": [{"path": "0", "coordinateTransformations": [{"type": "scale", "scale": [1, 1, 2.0, 0.25, 0.25]}]}]}
for name, comp in [('v2_blosc_zstd_bit', numcodecs.Blosc('zstd', 5, 2)), ('v2_blosc_lz4_shuf', numcodecs.Blosc('lz4', 5, 1)), ('v2_blosc_blosclz', numcodecs.Blosc('blosclz', 5, 1))]:
    shutil.rmtree(name + '.zarr', ignore_errors=True); g = zarr.open_group(name + '.zarr', mode='w', zarr_format=2); g.attrs['multiscales'] = [ms("0.4")]
    a = zarr.create_array(store=name + '.zarr/0', shape=ref.shape, chunks=(1, 1, 1, 32, 32), dtype='uint16', compressors=comp, zarr_format=2); a[:] = ref
for name, kw in [('v3_blosc', dict(chunks=(1, 1, 1, 32, 32), compressors=BloscCodec(cname='zstd', clevel=5, shuffle='bitshuffle'))), ('v3_shard', dict(chunks=(1, 1, 1, 16, 16), shards=(1, 1, 3, 64, 64), compressors=BloscCodec(cname='lz4', shuffle='shuffle'))), ('v3_zstd', dict(chunks=(1, 1, 1, 40, 40), compressors=ZstdCodec(level=3)))]:
    shutil.rmtree(name + '.zarr', ignore_errors=True); g = zarr.open_group(name + '.zarr', mode='w', zarr_format=3); g.attrs['ome'] = {"version": "0.5", "multiscales": [ms("0.5")]}
    a = g.create_array('0', shape=ref.shape, dtype='uint16', **kw); a[:] = ref
if os.path.exists('/tmp/wsi/dapi_big.npy'):
    big = np.tile(np.load('/tmp/wsi/dapi_big.npy'), (2, 2)); shutil.rmtree('slide.zarr', ignore_errors=True); g = zarr.open_group('slide.zarr', mode='w', zarr_format=3); ds = []; lv = big
    for i in range(4):
        a = g.create_array(str(i), shape=lv.shape, dtype='uint16', chunks=(256, 256), shards=(1024, 1024), compressors=BloscCodec(cname='zstd', shuffle='bitshuffle')); a[:] = lv
        ds.append({"path": str(i), "coordinateTransformations": [{"type": "scale", "scale": [0.65 * 2 ** i] * 2]}]}); lv = lv[::2, ::2]
    g.attrs['ome'] = {"version": "0.5", "multiscales": [{"axes": [{"name": "y", "type": "space", "unit": "micrometer"}, {"name": "x", "type": "space", "unit": "micrometer"}], "datasets": ds}]}
print('ok')
