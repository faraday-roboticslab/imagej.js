names=newArray("heart","kidney","dsb","liver","coins","gt","disks","hela"); setBatchMode(true); setOption("BlackBackground", true);
run("Set Measurements...", "area centroid perimeter fit shape feret's redirect=None decimal=9");
for(i=0;i<names.length;i++){ open("/tmp/port/ref/mask_"+names[i]+".tif"); setThreshold(255,255);
  run("Analyze Particles...", "size=0-Infinity pixel display clear"); saveAs("Results","/tmp/port/ref/pa_"+names[i]+"_all.csv");
  run("Analyze Particles...", "size=30-2000 pixel circularity=0.40-1.00 display clear exclude"); saveAs("Results","/tmp/port/ref/pa_"+names[i]+"_filt.csv"); close("*"); }
print("DONE");
