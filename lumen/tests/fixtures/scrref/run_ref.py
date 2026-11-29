import subprocess, os
IMGS=['heart8','coins','dsb','heart16','cell16']; out=[]
mac=['setBatchMode(true);']
for m in ['m1','m2','m3','m4','m5']:
    src=open(m+'.ijm').read()
    for im in IMGS:
        mac+=['open("/tmp/port/ref/%s.tif");'%im,'print("@@ %s %s");'%(m,im),'run("Set Scale...", "distance=0 known=0 unit=pixel"); run("Options...", "iterations=1 count=1 black"); run("Set Measurements...", "area mean min redirect=None decimal=3"); run("Clear Results");']
        # fonctions : ImageJ exige des noms uniques par fichier
        s=src.replace('segmenter','segmenter_%s_%s'%(m,im)).replace('var compteur = 0;','compteur_%s = 0;'%im) if False else src
        open('one_%s_%s.ijm'%(m,im),'w').write('setBatchMode(true);\nopen("/tmp/port/ref/%s.tif");\nrun("Set Scale...", "distance=0 known=0 unit=pixel"); run("Options...", "iterations=1 count=1 black"); run("Clear Results");\n'%im+src+'\nsaveAs("Results","/tmp/port/scr/ref_%s_%s.csv");\n'%(m,im))
for m in ['m1','m2','m3','m4','m5']:
    for im in IMGS:
        r=subprocess.run(['xvfb-run','-a','java','-jar','/tmp/ij/src/ij.jar','-batch','one_%s_%s.ijm'%(m,im)],capture_output=True,text=True,timeout=300)
        open('ref_%s_%s.log'%(m,im),'w').write(r.stdout)
        print(m,im,len(r.stdout.splitlines()),'lignes', r.stderr[:200].replace('\n',' '))
