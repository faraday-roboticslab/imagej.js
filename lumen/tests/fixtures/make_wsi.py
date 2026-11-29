# Lames de test : mosaïque de 36 vraies images DAPI 16 bits (BitDepth_NucSeg) en pyramide OME-TIFF / LZW / zstd, et IHC (scikit-image) en SVS JPEG RVB
import numpy as np, tifffile, glob, os, imagecodecs
from skimage import data
os.makedirs('/tmp/wsi', exist_ok=True); os.chdir('/tmp/wsi')
fs = sorted(glob.glob('/tmp/bd/*/images_16bit/*.tif'))[:36]; big = np.zeros((3072, 3072), 'uint16')
for k, f in enumerate(fs): y, x = divmod(k, 6); big[y * 512:(y + 1) * 512, x * 512:(x + 1) * 512] = tifffile.imread(f)
np.save('dapi_big.npy', big)
with tifffile.TiffWriter('dapi_pyramid.ome.tif', bigtiff=True) as tw:
    o = dict(tile=(256, 256), compression='zlib', predictor=True, metadata=None)
    tw.write(big, subifds=3, description='<?xml version="1.0"?><OME><Image><Pixels PhysicalSizeX="0.65" PhysicalSizeXUnit="um" SizeX="3072" SizeY="3072"/></Image></OME>', **o); lv = big
    for i in range(3): lv = lv[::2, ::2]; tw.write(lv, subfiletype=1, **o)
with tifffile.TiffWriter('dapi_lzw.tif') as tw:
    lv = big
    for i in range(3): tw.write(lv, tile=(256, 256), compression='lzw', subfiletype=0 if i == 0 else 1); lv = lv[::2, ::2]
tifffile.imwrite('dapi_zstd.tif', big, tile=(512, 512), compression='zstd')
rgb = np.tile(data.immunohistochemistry(), (4, 5, 1)); np.save('ihc_big.npy', rgb)
desc = 'Aperio Image Library v12.0.0 \r\n2560x2048 [0,0 2560x2048] (256x256) JPEG/RGB Q=90|AppMag = 20|MPP = 0.4990'
def tiles(a):
    for y in range(0, a.shape[0], 256):
        for x in range(0, a.shape[1], 256):
            t = np.zeros((256, 256, 3), 'uint8'); s = a[y:y + 256, x:x + 256]; t[:s.shape[0], :s.shape[1]] = s
            yield imagecodecs.jpeg8_encode(t, level=90, colorspace='rgb', outcolorspace='rgb')
with tifffile.TiffWriter('aperio_rgb.svs') as tw:
    lv = rgb
    for i in range(3): tw.write(tiles(lv), shape=lv.shape, dtype='uint8', tile=(256, 256), compression='jpeg', photometric='rgb', description=desc if i == 0 else None, metadata=None); lv = np.ascontiguousarray(lv[::2, ::2])
import openslide
s = openslide.OpenSlide('/tmp/gh/openslide_openslide-python/tests/fixtures/small.svs'); np.save('small_ref.npy', np.array(s.read_region((0, 0), 0, s.dimensions))[..., :3])
print('ok')
