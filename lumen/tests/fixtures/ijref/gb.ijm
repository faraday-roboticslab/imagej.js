setBatchMode(true); setOption("BlackBackground", true); run("Options...", "iterations=1 count=1 black");
imgs=newArray("heart8","coins","dsb","heart16","cell16"); sig=newArray("1","2","3.5","8.5","10","25","60");
for(i=0;i<imgs.length;i++) for(j=0;j<sig.length;j++){ open("/tmp/port/ref/"+imgs[i]+".tif"); run("Gaussian Blur...", "sigma="+sig[j]); run("32-bit"); saveAs("Raw Data","/tmp/port/ref/gb_"+imgs[i]+"_"+sig[j]+".raw"); close("*"); }
names=newArray("heart","kidney","coins","disks"); ops=newArray("Erode","Dilate","Open","Close-");
for(i=0;i<names.length;i++) for(j=0;j<4;j++){ open("/tmp/port/ref/mask_"+names[i]+".tif"); run(ops[j]); saveAs("Raw Data","/tmp/port/ref/mo_"+names[i]+"_"+ops[j]+".raw"); close("*"); }
run("Options...", "iterations=3 count=1 black");
for(i=0;i<names.length;i++) for(j=2;j<4;j++){ open("/tmp/port/ref/mask_"+names[i]+".tif"); run(ops[j]); saveAs("Raw Data","/tmp/port/ref/mo3_"+names[i]+"_"+ops[j]+".raw"); close("*"); }
print("DONE");
