import numpy as np, json, tifffile
from skimage.restoration import richardson_lucy
from scipy.optimize import curve_fit
from scipy.signal import convolve
def gpsf(sxy, sz=None):
    r=max(1,int(np.ceil(4*sxy))); x=np.arange(-r,r+1)
    if sz is None:
        k=np.exp(-(x[None,:]**2+x[:,None]**2)/(2*sxy*sxy))
    else:
        rz=max(1,int(np.ceil(4*sz))); z=np.arange(-rz,rz+1)
        k=np.exp(-(x[None,None,:]**2+x[None,:,None]**2)/(2*sxy*sxy)-z[:,None,None]**2/(2*sz*sz))
    return k/k.sum()
out={}
# 2D : images réelles
for name,sig,it in [('heart8',1.5,20),('coins',2.0,30),('heart16',1.2,15),('cell16',2.5,25)]:
    im=tifffile.imread('/tmp/port/ref/%s.tif'%name).astype(np.float64); im=(im-im.min())/(im.max()-im.min())
    d=richardson_lucy(im.astype(np.float64), gpsf(sig), num_iter=it, clip=True)
    np.asarray(im,dtype='<f8').tofile('in_%s.f64'%name); np.asarray(d,dtype='<f8').tofile('rl_%s.f64'%name); out[name]=dict(shape=[im.shape[1],im.shape[0]],sigma=sig,iter=it)
# restauration : image réelle floutée puis déconvoluée, erreur avant / après
im=tifffile.imread('/tmp/port/ref/coins.tif').astype(np.float64)/255; psf=gpsf(2.0); bl=np.clip(convolve(im,psf,mode='same'),0,1)
rng=np.random.default_rng(1); bl=np.clip(bl+rng.normal(0,0.005,bl.shape),0,1); d=richardson_lucy(bl,psf,num_iter=40)
np.asarray(bl,dtype='<f8').tofile('blur_coins.f64'); np.asarray(im,dtype='<f8').tofile('truth_coins.f64'); out['restore']=dict(rmse_blur=float(np.sqrt(((bl-im)**2).mean())), rmse_rl=float(np.sqrt(((d-im)**2).mean())))
# 3D : pile réelle
import glob
v=tifffile.imread('/home/claude/lumen/real_demo3d.tif').astype(np.float64); v=(v-v.min())/(v.max()-v.min())
d=richardson_lucy(v,gpsf(1.2,1.5),num_iter=15,clip=True)
np.asarray(v,dtype='<f8').tofile('in_vol.f64'); np.asarray(d,dtype='<f8').tofile('rl_vol.f64'); out['vol']=dict(shape=[v.shape[2],v.shape[1],v.shape[0]],sxy=1.2,sz=1.5,iter=15)
# FRAP synthétique : cellule, zone blanchie, récupération exponentielle, blanchiment d'acquisition, bruit de Poisson
rng=np.random.default_rng(7); W,H,T=96,80,60; dt=0.5; tb=6; k_true=0.35; mob_true=0.72; depth=0.75; acq=0.004
yy,xx=np.mgrid[0:H,0:W]; cell=((xx-48)/36.0)**2+((yy-40)/28.0)**2<1; spot=(xx-58)**2+(yy-36)**2<8**2
frames=[]
for t in range(T):
    f=np.full((H,W),20.0); lvl=np.where(cell,400.0,0.0)
    if t>=tb:
        rec=(1-depth)+depth*mob_true*(1-np.exp(-k_true*(t-tb)*dt))
        lvl=np.where(spot,lvl*rec,lvl)
    lvl=lvl*np.exp(-acq*t); f=f+lvl; frames.append(rng.poisson(f).astype(np.uint16))
st=np.array(frames); st.astype('<u2').tofile('frap.u16'); tifffile.imwrite('frap.tif',st,imagej=True,metadata={'axes':'TYX','finterval':dt})
times=np.arange(T)*dt
roi=np.array([f[spot].mean() for f in st]); ce=np.array([f[cell].mean() for f in st]); bgm=~cell; bg=np.array([f[bgm].mean() for f in st])
norm=((roi-bg)/(ce-bg))*((ce[:tb]-bg[:tb]).mean()/(roi[:tb]-bg[:tb]).mean())
f=lambda t,i0,a,k:i0+a*(1-np.exp(-k*t)); p,_=curve_fit(f,times[tb:]-times[tb],norm[tb:],p0=[norm[tb],0.5,0.5])
out['frap']=dict(W=W,H=H,T=T,dt=dt,tb=tb,k_true=k_true,mob_true=mob_true,norm=norm.tolist(),fit=[float(x) for x in p],mobile=float(p[1]/(1-p[0])),thalf=float(np.log(2)/p[2]),spot=int(spot.sum()))
np.asarray(spot,dtype=np.uint8).tofile('frap_spot.u8'); np.asarray(cell,dtype=np.uint8).tofile('frap_cell.u8')
json.dump(out,open('ref.json','w'))
print({k:(v if k in('restore',) else '') for k,v in out.items()}, out['frap']['fit'], out['frap']['mobile'], out['frap']['thalf'])
