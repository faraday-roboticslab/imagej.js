names=newArray("heart","kidney","dsb","liver","coins","gt","disks","hela"); setBatchMode(true); setOption("BlackBackground", true);
for(i=0;i<names.length;i++){ open("/tmp/port/ref/mask_"+names[i]+".tif"); run("Watershed"); saveAs("Raw Data","/tmp/port/ref/ws_"+names[i]+".raw"); close("*");
  open("/tmp/port/ref/mask_"+names[i]+".tif"); run("Distance Map"); close("*"); }
print("DONE");
