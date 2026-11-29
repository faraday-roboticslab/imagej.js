"""Génère les fixtures de test dans /tmp/fx (TIFF 16/32 bits, piles ImageJ, OME-TIFF, volume 3D, modèle ONNX, OME-Zarr)."""
import os, numpy as np, tifffile
from scipy import ndimage as ndi
os.makedirs('/tmp/fx/zarrs', exist_ok=True); os.chdir('/tmp/fx'); rng = np.random.default_rng(5)
y, x = np.mgrid[0:40, 0:50]
def blobs(seed, n=6):
    r = np.random.default_rng(seed); img = np.zeros((40, 50))
    for _ in range(n):
        cy, cx = r.uniform(5, 35), r.uniform(5, 45); img += np.exp(-((y - cy) ** 2 + (x - cx) ** 2) / (2 * 3.0 ** 2))
    return img
b = blobs(1)
u16 = (b / b.max() * 60000 + rng.normal(0, 800, b.shape)).clip(0, 65535).astype('<u2'); np.save('u16.npy', u16)
tifffile.imwrite('u16_le.tif', u16, byteorder='<'); tifffile.imwrite('u16_be.tif', u16, byteorder='>')
f32 = (b * 2.5 - 0.7 + rng.normal(0, 0.05, b.shape)).astype('<f4'); np.save('f32.npy', f32)
tifffile.imwrite('f32_le.tif', f32, byteorder='<'); tifffile.imwrite('f32_be.tif', f32, byteorder='>')
u32 = (b / b.max() * 4e9).astype('<u4'); np.save('u32.npy', u32); tifffile.imwrite('u32.tif', u32)
st = np.stack([(blobs(k) / 1.2 * 4000).astype('<u2') for k in range(4)])
tifffile.imwrite('ij.tif', st, imagej=True, resolution=(2, 2), metadata={'spacing': 1.5, 'unit': 'micron', 'axes': 'ZYX'})
ome = np.stack([[[ (blobs(10 * t + 3 * c + z) / 1.2 * 4000).astype('<u2') for z in range(4)] for c in range(2)] for t in range(3)])  # T C Z
tifffile.imwrite('ome.ome.tif', ome, ome=True, metadata={'axes': 'TCZYX', 'PhysicalSizeX': 0.5, 'PhysicalSizeY': 0.5, 'PhysicalSizeZ': 2.0, 'PhysicalSizeXUnit': 'µm', 'PhysicalSizeYUnit': 'µm', 'PhysicalSizeZUnit': 'µm'})

# ---- volume 3D (masques binaires) + pile ImageJ bruitée ----
import zarr, numcodecs
vol = np.zeros((12, 60, 70), np.uint8); zz, yy, xx = np.mgrid[0:12, 0:60, 0:70]; r = np.random.default_rng(2)
for _ in range(20):
    c = (r.uniform(2, 10), r.uniform(8, 52), r.uniform(8, 62)); rad = r.uniform(2.0, 4.0)
    vol |= (((zz - c[0]) ** 2 / 1.0 + (yy - c[1]) ** 2 + (xx - c[2]) ** 2) < rad ** 2).astype(np.uint8)
vol.tofile('vol.bin')
vv = np.clip((vol > 0).astype(np.uint8) * 200 + rng.integers(0, 20, vol.shape), 0, 255).astype(np.uint8)
tifffile.imwrite('vol.tif', vv, imagej=True, resolution=(2, 2), metadata={'spacing': 2.0, 'unit': 'micron', 'axes': 'ZYX'})
for conn, n in [(1, '6'), (3, '26')]:
    L, k = ndi.label(vol > 0, ndi.generate_binary_structure(3, conn)); print('connectivité', n, '->', k, 'objets (référence SciPy)')

# ---- OME-Zarr (v2) : sans compression et zlib ----
data = (rng.random((2, 2, 3, 70, 90)) * 60000).astype(np.uint16); np.save('zarrs/ref.npy', data)
for name, comp in [('zlib', numcodecs.Zlib(level=1)), ('raw', None)]:
    g = zarr.open_group(f'zarrs/{name}.zarr', mode='w', zarr_format=2)
    a = g.create_array('0', shape=data.shape, chunks=(1, 1, 1, 32, 40), dtype='uint16', compressors=comp, fill_value=0); a[:] = data
    g.attrs['multiscales'] = [{'version': '0.4', 'axes': [{'name': 't', 'type': 'time'}, {'name': 'c', 'type': 'channel'}, {'name': 'z', 'type': 'space', 'unit': 'micrometer'}, {'name': 'y', 'type': 'space', 'unit': 'micrometer'}, {'name': 'x', 'type': 'space', 'unit': 'micrometer'}], 'datasets': [{'path': '0', 'coordinateTransformations': [{'type': 'scale', 'scale': [1, 1, 2.0, 0.5, 0.5]}]}]}]

# ---- petit modèle ONNX de segmentation (convolution 5x5 moyenne + sigmoïde) ----
import onnx
from onnx import helper, TensorProto, numpy_helper
W = numpy_helper.from_array(np.ones((1, 1, 5, 5), np.float32) / 25, 'W'); half = numpy_helper.from_array(np.array(0.5, np.float32), 'half'); gain = numpy_helper.from_array(np.array(12.0, np.float32), 'gain')
nodes = [helper.make_node('Conv', ['x', 'W'], ['c'], pads=[2, 2, 2, 2]), helper.make_node('Sub', ['c', 'half'], ['s']), helper.make_node('Mul', ['s', 'gain'], ['m']), helper.make_node('Sigmoid', ['m'], ['y'])]
g = helper.make_graph(nodes, 'seg', [helper.make_tensor_value_info('x', TensorProto.FLOAT, [1, 1, 'H', 'W'])], [helper.make_tensor_value_info('y', TensorProto.FLOAT, [1, 1, 'H', 'W'])], [W, half, gain])
m = helper.make_model(g, opset_imports=[helper.make_opsetid('', 13)]); m.ir_version = 8; onnx.save(m, 'seg.onnx')
xi = np.zeros((64, 96), np.float32); xi[10:30, 10:40] = 1; xi[40:60, 50:90] = 1
from PIL import Image
Image.fromarray((xi * 255).astype(np.uint8)).save('onnx_in.png')
import onnxruntime as ort
print('ONNX référence : pixels > 0.5 =', int((ort.InferenceSession('seg.onnx').run(None, {'x': xi[None, None]})[0] > 0.5).sum()))
