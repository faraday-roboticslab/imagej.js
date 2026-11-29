n=roiManager("count"); print("ROIS "+n);
s=""; for(i=0;i<n;i++){roiManager("select",i); s=s+getValue("Area")+";"+getValue("Mean")+"\n";}
File.saveString(s,"/tmp/ij/fiji_meas.csv");
