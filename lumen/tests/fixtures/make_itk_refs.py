# Références pour les formats lus par ITK-Wasm : chaque fichier est décodé par un lecteur Python indépendant
# (pydicom + pylibjpeg, nibabel) ou écrit à la main selon la spécification (MetaImage, VTK), et sa valeur attendue enregistrée.
import numpy as np, json, os, zlib, shutil
import pydicom, nibabel as nib
from pydicom.data import get_testdata_file
R='/tmp/itkref'; os.makedirs(R,exist_ok=True); refs={}
def save(key,f,arr,src,spacing=None,unit=None):
    a=np.asarray(arr); np.ascontiguousarray(a.astype('<f8')).tofile(R+'/'+key+'.bin'); refs[key]={'file':f,'shape':list(a.shape),'source':src,'spacing':spacing,'unit':unit}
# DICOM compressé : vrais fichiers de la suite de tests de pydicom (sans perte)
for n in ['MR_small_RLE.dcm','MR_small_jp2klossless.dcm','MR_small_jpeg_ls_lossless.dcm','SC_rgb_rle.dcm','SC_rgb_jpeg_gdcm.dcm','JPEG2000.dcm']:
    src=get_testdata_file(n); ds=pydicom.dcmread(src); a=ds.pixel_array; dst=R+'/'+n; shutil.copy(src,dst)
    sp=[float(x) for x in ds.PixelSpacing] if 'PixelSpacing' in ds else None
    save(n.replace('.dcm',''),dst,a,'pydicom %s, syntaxe « %s »'%(pydicom.__version__,ds.file_meta.TransferSyntaxUID.name),sp[1] if sp else None,'mm')
# MGH et MGZ : écrits et relus par nibabel (NIfTI-2 n'est pas lu par ITK : il reste non pris en charge)
rng=np.random.default_rng(7)
f=(rng.random((4,21,33))*10-3).astype(np.float32)
for ext in ('mgh','mgz'):
    nib.save(nib.MGHImage(f.transpose(2,1,0),np.diag([1.5,1.5,3,1])),R+'/vol.'+ext); a=np.asarray(nib.load(R+'/vol.'+ext).dataobj).transpose(2,1,0); save(ext,R+'/vol.'+ext,a,'nibabel (FreeSurfer %s)'%ext.upper(),1.5,'mm')
# MetaImage : en-tête texte + données, écrits à la main (brut 16 bits 3D, puis flottant compressé zlib)
u=(rng.random((6,25,40))*60000).astype('<u2')
open(R+'/vol.mha','wb').write(b'ObjectType = Image\nNDims = 3\nBinaryData = True\nBinaryDataByteOrderMSB = False\nCompressedData = False\nTransformMatrix = 1 0 0 0 1 0 0 0 1\nOffset = 0 0 0\nElementSpacing = 0.25 0.25 1.2\nDimSize = 40 25 6\nElementType = MET_USHORT\nElementDataFile = LOCAL\n'+u.tobytes()); save('mha_u16',R+'/vol.mha',u,'écrit à la main (spécification MetaImage)',0.25,'mm')
g=(rng.random((31,45))*2-1).astype('<f4'); z=zlib.compress(g.tobytes())
open(R+'/img_z.mha','wb').write(('ObjectType = Image\nNDims = 2\nBinaryData = True\nBinaryDataByteOrderMSB = False\nCompressedData = True\nCompressedDataSize = %d\nElementSpacing = 0.5 0.5\nDimSize = 45 31\nElementType = MET_FLOAT\nElementDataFile = LOCAL\n'%len(z)).encode()+z); save('mha_f32_zlib',R+'/img_z.mha',g,'écrit à la main (MetaImage compressé zlib)',0.5,'mm')
# VTK « structured points » binaire (gros-boutiste), écrit à la main
b=(rng.random((3,18,22))*255).astype(np.uint8)
open(R+'/vol.vtk','wb').write(b'# vtk DataFile Version 3.0\nLUMEN test\nBINARY\nDATASET STRUCTURED_POINTS\nDIMENSIONS 22 18 3\nORIGIN 0 0 0\nSPACING 0.4 0.4 2\nPOINT_DATA %d\nSCALARS scalars unsigned_char 1\nLOOKUP_TABLE default\n'%b.size+b.tobytes()); save('vtk_u8',R+'/vol.vtk',b,'écrit à la main (VTK legacy, structured points)',0.4,'mm')
json.dump(refs,open(R+'/refs.json','w'),ensure_ascii=False,indent=1); print(len(refs),'références dans',R)
