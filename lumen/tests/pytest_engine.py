import sys, json, time, subprocess, numpy as np
sys.path.insert(0,'.')
import pyengine

# image synthétique identique en esprit à la démo : gradient d'éclairage, bruit, disques dont certains en contact
rs=np.random.RandomState(7); w,h=640,480
yy,xx=np.mgrid[0:h,0:w]
f=16+34*xx/w+16*yy/h
truth=[]
def cell(cx,cy,r,pk):
    global f
    d=np.hypot(xx-cx,yy-cy); f=f+pk/(1+np.exp((d-r)/1.3))
centers=[]
for k in range(30):
    cx,cy,r=40+rs.rand()*(w-80),40+rs.rand()*(h-80),9+rs.rand()*6
    cell(cx,cy,r,120+rs.rand()*100); centers.append((cx,cy))
for k in range(8):   # paires en contact
    r=10+rs.rand()*3; cx,cy=80+rs.rand()*(w-160),80+rs.rand()*(h-160); a=rs.rand()*6.28; d=r*1.55
    cell(cx,cy,r,170+rs.rand()*50); cell(cx+np.cos(a)*d,cy+np.sin(a)*d,r,170+rs.rand()*50)
f=f+rs.randn(h,w)*8
g=np.clip(f,0,255).astype(np.uint8)
rgba=np.zeros((h,w,4),np.uint8); rgba[...,0]=g*0.12; rgba[...,1]=g; rgba[...,2]=g*0.28; rgba[...,3]=255
rgba.tofile('/tmp/synth_rgba.bin'); json.dump({'w':w,'h':h},open('/tmp/synth_meta.json','w'))

def S(op,**k): d={'op':op,'on':True}; d.update(k); return d
steps=[S('channel',ch='gray'),S('background',radius=40,method='gauss'),S('blur',sigma=1),S('threshold',method='otsu',objects='bright'),S('fill'),S('watershed',sep=4,tol=1),S('analyze',minArea=30,maxArea=0,edges=True,minCirc=0)]
json.dump(steps,open('/tmp/synth_steps.json','w'))
t=time.time(); meta,lab,mask,gray=pyengine.run_core(rgba.ravel(),None,w,h,255,steps); dt=time.time()-t
n=len(meta['rows']); print('PY  count',n,'thr',meta['thr'],'info',meta['info'],'time %.2fs'%dt)
steps2=[dict(s) for s in steps]; steps2[5]['on']=False
m2,_,_,_=pyengine.run_core(rgba.ravel(),None,w,h,255,steps2); print('PY  sans watershed',len(m2['rows']))
r=meta['rows'][0]; print('PY  extras', {k:round(r[k],3) for k in ('solidity','ecc','feret','area','perim','circ','major','minor','angle')})
# vérité terrain : 30 + 16 = 46 cellules (quelques chevauchements/bords possibles)
print('PY  verite terrain approx 46 (30 isolees + 8 paires)')
# ellipse : angle
em=np.zeros((120,200),bool)
yy2,xx2=np.mgrid[0:120,0:200]; th=np.radians(30)
u=(xx2-100)*np.cos(th)+(yy2-60)*(-np.sin(th)); v=(xx2-100)*np.sin(th)+(yy2-60)*np.cos(th)  # y vers le bas : 30 deg anti-horaire visuel
em=((u/40)**2+(v/15)**2)<=1
e=np.zeros((120,200,4),np.uint8); e[...,:3]=em[...,None]*200; e[...,3]=255
mm,_,_,_=pyengine.run_core(e.ravel(),None,200,120,255,[S('channel'),S('threshold',method='manual',value=100,objects='bright'),S('analyze')])
print('PY  ellipse a 30deg visuel -> angle', round(mm['rows'][0]['angle'],1), 'major', round(mm['rows'][0]['major'],1),'minor',round(mm['rows'][0]['minor'],1))
