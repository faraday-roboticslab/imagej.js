# Script Jython pour Fiji : meme analyse que m1.ijm
from ij import IJ
from ij.measure import ResultsTable

imp = IJ.getImage()
IJ.run(imp, "8-bit", "")
IJ.run(imp, "Gaussian Blur...", "sigma=1.5")
IJ.run(imp, "Subtract Background...", "rolling=40")
IJ.setAutoThreshold(imp, "Otsu dark")
IJ.run(imp, "Convert to Mask", "")
IJ.run(imp, "Fill Holes", "")
IJ.run(imp, "Watershed", "")
IJ.run("Set Measurements...", "area mean standard min centroid perimeter bounding fit shape feret's integrated redirect=None decimal=6")
IJ.run(imp, "Analyze Particles...", "size=20-Infinity pixel circularity=0.20-1.00 display clear exclude")
rt = ResultsTable.getResultsTable()
n = rt.size()
total = 0.0
big = 0
for i in range(n):
    a = rt.getValue("Area", i)
    total += a
    if a > 150:
        big += 1
aires = rt.getColumn("Area")
IJ.log("objets=%d" % n)
IJ.log("aire moyenne=" + IJ.d2s(total / n, 4))
print "gros=%d" % big
IJ.log("controle=%s %s" % (len([v for v in aires if v > 150]) == big, IJ.d2s(sum(aires) / n, 4)))
IJ.log("titre=" + imp.getTitle() + " largeur=%d" % imp.getWidth())
