import csv, numpy as np, json, sys
rows=list(csv.reader(open('/tmp/ij/pack/particules.csv')))[1:]
L=np.array([[float(r[4]),float(r[11])] for r in rows]); ppu=1.55; la=L[:,0]*ppu*ppu
ok=True
f=np.array([[float(x) for x in l.split(';')] for l in open('/tmp/ij/fiji_meas.csv').read().strip().split('\n')])
q=[l.split(';') for l in open('/tmp/ij/qupath_meas.csv').read().strip().split('\n')]; qa=np.array([[float(x[1]),float(x[2])] for x in q])
g=json.load(open('/tmp/ij/pack/qupath_objets.geojson')); gm=np.array([[m['value'] for m in ft['properties']['measurements'] if m['name']=='Mean intensity'][0] for ft in g['features']])
for name,a in [('ImageJ',f),('QuPath',qa)]:
    da=np.abs(a[:,0]-la).max(); dm=np.abs(a[:,1]-L[:,1]).max()/L[:,1].mean()
    good=len(a)==len(L) and da<0.01 and dm<1e-4; ok&=good
    print('PASS' if good else 'FAIL',name,'objets',len(a),'/',len(L),'écart aire max (px)',round(da,4),'écart intensité 16 bits max (rel.)',f'{dm:.2e}')
dg=np.abs(gm-L[:,1]).max()/L[:,1].mean(); ok&=dg<1e-4; print('PASS' if dg<1e-4 else 'FAIL','intensité dans le GeoJSON (unités d\'origine)',f'{dg:.2e}')
print('ALL PASS' if ok else 'SOME FAIL')
