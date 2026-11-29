# Références pour formats2.js : chaque fichier est lu par son lecteur Python de référence, le résultat est comparé pixel à pixel dans testformats2.js.
# Fichiers réels : DM3/DM4 et MRC (openNCEM), FITS, SPE, STK, NPY (imageio/test_images), DICOM (pydicom), NIfTI (nibabel). NRRD, PGM, PPM et un MRC 16 bits sont écrits par leur bibliothèque de référence.
import numpy as np, json, os, sys, warnings
warnings.filterwarnings('ignore')
D=sys.argv[1] if len(sys.argv)>1 else '/tmp/fmt'; O='/tmp/fref2'; os.makedirs(O,exist_ok=True); refs={}
def put(key,file,arr,note=''):
    a=np.asarray(arr); a=a.reshape((-1,)+a.shape[-2:]) if a.ndim!=2 else a[None]
    a.astype('<f4').tofile(O+'/'+key+'.bin'); refs[key]=dict(file=file,n=int(a.shape[0]),h=int(a.shape[1]),w=int(a.shape[2]),note=note)
import tifffile, mrcfile, nrrd, nibabel, pydicom, imageio.v3 as iio
from astropy.io import fits
from ncempy.io import dm
for f in ['08_carbon.dm3','dmTest_3D_int16_64,65,66.dm3','dmTest_3D_int16_64,65,66.dm4','dmTest_float32_nonSquare_diffPixelSize.dm3','dmTest_float32_nonSquare_diffPixelSize.dm4']:
    put('dm_'+f.replace(',','_'),D+'/'+f,dm.dmReader(D+'/'+f)['data'],'réel, ncempy')
put('mrc_temp',D+'/temp.mrc',mrcfile.open(D+'/temp.mrc',permissive=True).data,'réel, mrcfile')
rng=np.random.default_rng(3); v=rng.integers(0,60000,(5,40,56)).astype(np.uint16)
with mrcfile.new(O+'/w_u16.mrc',overwrite=True) as m: m.set_data(v)
put('mrc_u16',O+'/w_u16.mrc',mrcfile.open(O+'/w_u16.mrc').data,'écrit par mrcfile')
put('stk_movie',D+'/movie.stk',tifffile.imread(D+'/movie.stk'),'réel, tifffile')
for f in ['simple.fits','multi.fits']:
    h=[x for x in fits.open(D+'/'+f) if x.data is not None and x.data.ndim>=2][0]; a=np.asarray(h.data,dtype=np.float64); put('fits_'+f,D+'/'+f,a[...,::-1,:],'réel, astropy')
a=rng.integers(0,65535,(48,64)).astype(np.uint16); fits.PrimaryHDU(a).writeto(O+'/w_u16.fits',overwrite=True); put('fits_u16',O+'/w_u16.fits',fits.open(O+'/w_u16.fits')[0].data[::-1,:],'écrit par astropy (BZERO 32768)')
for f in ['test_000_.SPE','test_v0501_000_.SPE']:
    try: put('spe_'+f,D+'/'+f,iio.imread(D+'/'+f),'réel, imageio')
    except Exception as e: print('SPE',f,e)
put('npy_chelsea',D+'/chelsea.npy',np.load(D+'/chelsea.npy')[...,0],'réel, numpy (canal rouge)')
np.save(O+'/w_f32.npy',rng.normal(size=(4,30,50)).astype(np.float32)); put('npy_f32',O+'/w_f32.npy',np.load(O+'/w_f32.npy'),'écrit par numpy')
for f in ['CT_small.dcm','MR_small.dcm','MR_small_bigendian.dcm']:
    ds=pydicom.dcmread(D+'/'+f); a=ds.pixel_array.astype(np.float64)*float(getattr(ds,'RescaleSlope',1))+float(getattr(ds,'RescaleIntercept',0)); put('dcm_'+f,D+'/'+f,a,'réel, pydicom')
ds=pydicom.dcmread(D+'/SC_rgb_small_odd.dcm'); put('dcm_rgb',D+'/SC_rgb_small_odd.dcm',ds.pixel_array[...,0],'réel, pydicom (canal rouge)')
for f in ['anatomical.nii','example4d.nii.gz']:
    im=nibabel.load(D+'/'+f); a=np.asarray(im.get_fdata(dtype=np.float64)); a=np.moveaxis(a,[0,1],[-1,-2]); a=a.reshape((a.shape[0],a.shape[1])+a.shape[2:]) if False else a
    # nibabel : axes (x, y, z, t) ; LUMEN : plans dans l'ordre z puis t
    b=np.asarray(im.get_fdata(dtype=np.float64)); b=b.reshape(b.shape+(1,)*(4-b.ndim)); b=np.transpose(b,(3,2,1,0)); put('nii_'+f,D+'/'+f,b,'réel, nibabel')
for enc in ['raw','gzip']:
    a=rng.integers(-3000,3000,(36,44,6)).astype(np.int16); nrrd.write(O+'/w_%s.nrrd'%enc,a,{'encoding':enc}); r,_=nrrd.read(O+'/w_%s.nrrd'%enc); put('nrrd_'+enc,O+'/w_%s.nrrd'%enc,np.transpose(r,(2,1,0)),'écrit par pynrrd')
a8=rng.integers(0,255,(33,47)).astype(np.uint8); iio.imwrite(O+'/w.pgm',a8); put('pgm_8',O+'/w.pgm',iio.imread(O+'/w.pgm'),'écrit par Pillow')
c=rng.integers(0,255,(21,35,3)).astype(np.uint8); iio.imwrite(O+'/w.ppm',c); put('ppm',O+'/w.ppm',iio.imread(O+'/w.ppm')[...,0],'écrit par Pillow (canal rouge)')
v=rng.integers(0,4000,(3,25,31)).astype('>u2'); v.tofile(O+'/w.raw'); put('raw_be_u16',O+'/w.raw',v,'brut, grand-boutiste')
json.dump(refs,open(O+'/refs.json','w')); print(len(refs),'références')
