names=newArray("heart8","kidney8","coins","heart16","dsb","cell16"); radii=newArray(5,20,50,150);
setBatchMode(true);
for(i=0;i<names.length;i++) for(j=0;j<radii.length;j++){ open("/tmp/port/ref/"+names[i]+".tif"); run("Subtract Background...", "rolling="+radii[j]); run("32-bit"); saveAs("Raw Data","/tmp/port/ref/bg_"+names[i]+"_"+radii[j]+".raw"); close("*"); }
open("/tmp/port/ref/coins.tif"); run("Subtract Background...", "rolling=30 light"); run("32-bit"); saveAs("Raw Data","/tmp/port/ref/bg_coins_30_light.raw"); close("*");
print("DONE");
