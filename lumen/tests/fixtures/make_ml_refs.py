# Références pour ml.js : filtres scipy, séparation des colorants scikit-image, forêt aléatoire scikit-learn sur des images réelles annotées (/tmp/bd, voir fetch_real_data.sh)
import numpy as np, json, glob, os, tifffile, imageio.v3 as iio
from scipy import ndimage as ndi
from skimage import data, color
from sklearn.ensemble import RandomForestClassifier
O='/tmp/mlref'; os.makedirs(O,exist_ok=True); out={}
SIG=[1,2,4,8]
def feats(g):
    g=g.astype(np.float64); F=[g]
    for s in SIG:
        G=lambda oy,ox: ndi.gaussian_filter(g,s,order=(oy,ox),mode='reflect',truncate=4.0)
        sm=G(0,0); gx=G(0,1); gy=G(1,0); hxx=G(0,2); hyy=G(2,0); hxy=G(1,1)
        m=(hxx+hyy)/2; d=np.sqrt(((hxx-hyy)/2)**2+hxy**2)
        F+= [sm,np.hypot(gx,gy),hxx+hyy,m+d,m-d]
    return np.stack(F)
files=sorted(glob.glob('/tmp/bd/20x/images_8bit_raw/*'))[:6]; cases=[]
for k,f in enumerate(files):
    name=os.path.splitext(os.path.basename(f))[0]; im=iio.imread(f); im=im[...,0] if im.ndim==3 else im
    gtf=[x for x in glob.glob('/tmp/bd/20x/mask binary/*') if os.path.splitext(os.path.basename(x))[0]==name][0]; gt=iio.imread(gtf); gt=(gt[...,0] if gt.ndim==3 else gt)>0
    h,w=im.shape; F=feats(im)
    if k==0: F.astype('<f4').tofile(O+'/feat0.f32')
    rng=np.random.default_rng(100+k); fg=np.flatnonzero(ndi.binary_erosion(gt,iterations=2)); bg=np.flatnonzero(ndi.binary_erosion(~gt,iterations=2))
    lab=np.zeros(h*w,np.uint8); lab[rng.choice(bg,min(400,len(bg)),replace=False)]=1; lab[rng.choice(fg,min(400,len(fg)),replace=False)]=2
    X=F.reshape(F.shape[0],-1).T; idx=np.flatnonzero(lab); rf=RandomForestClassifier(n_estimators=40,max_depth=14,random_state=0).fit(X[idx],lab[idx]); pr=rf.predict(X)==2
    iou=lambda a,b: float((a&b).sum()/max(1,(a|b).sum())); g=gt.ravel()
    from skimage.filters import threshold_otsu
    im.astype(np.uint8).tofile(O+'/img%d.u8'%k); lab.tofile(O+'/lab%d.u8'%k); g.astype(np.uint8).tofile(O+'/gt%d.u8'%k)
    cases.append(dict(name=name,w=int(w),h=int(h),iou_sklearn=iou(pr,g),iou_otsu=iou(im.ravel()>threshold_otsu(im),g)))
out['pixel']=cases
ihc=data.immunohistochemistry(); H,W,_=ihc.shape; rgba=np.dstack([ihc,np.full((H,W),255,np.uint8)]); rgba.tofile(O+'/ihc.rgba')
color.rgb2hed(ihc).astype('<f4').tofile(O+'/ihc_hed.f32'); color.separate_stains(ihc,color.hdx_from_rgb).astype('<f4').tofile(O+'/ihc_hdx.f32'); out['ihc']=dict(w=W,h=H)
# pixels couleur : classifieur 3 classes sur l'IHC, étiquettes tirées d'une règle sur la séparation des colorants
hdx=color.separate_stains(ihc,color.hdx_from_rgb); dab=hdx[...,1]; hem=hdx[...,0]; cls=np.where(dab>0.05,3,np.where(hem>0.04,2,1)).astype(np.uint8)
rng=np.random.default_rng(5); lab=np.zeros(H*W,np.uint8)
for c in (1,2,3):
    ids=np.flatnonzero(cls.ravel()==c); lab[rng.choice(ids,300,replace=False)]=c
Fc=np.concatenate([feats(ihc[...,c]) for c in range(3)]); X=Fc.reshape(Fc.shape[0],-1).T; idx=np.flatnonzero(lab)
rf=RandomForestClassifier(n_estimators=40,max_depth=14,random_state=0).fit(X[idx],lab[idx]); acc=float((rf.predict(X)==cls.ravel()).mean())
lab.tofile(O+'/ihc_lab.u8'); cls.tofile(O+'/ihc_cls.u8'); out['ihc_pixel']=dict(acc_sklearn=acc)
json.dump(out,open(O+'/ref.json','w')); print(json.dumps(out)[:900])
