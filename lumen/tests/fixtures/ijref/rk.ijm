setBatchMode(true);
imgs=newArray("heart8","coins","heart16","cell16"); rad=newArray("1","2","3.5","6");


sg=newArray("1","3","9"); wt=newArray("0.60","0.30","0.85");
for(i=0;i<imgs.length;i++) for(j=0;j<3;j++){ open("/tmp/port/ref/"+imgs[i]+".tif"); run("Unsharp Mask...", "radius="+sg[j]+" mask="+wt[j]); run("32-bit"); saveAs("Raw Data","/tmp/port/ref/us_"+imgs[i]+"_"+sg[j]+"_"+wt[j]+".raw"); close("*"); }
print("DONE");
