// Script Groovy pour Fiji : même analyse que m1.ijm
import ij.IJ
import ij.measure.ResultsTable

def imp = IJ.getImage()
IJ.run(imp, "8-bit", "")
IJ.run(imp, "Gaussian Blur...", "sigma=1.5")
IJ.run(imp, "Subtract Background...", "rolling=40")
IJ.setAutoThreshold(imp, "Otsu dark")
IJ.run(imp, "Convert to Mask", "")
IJ.run(imp, "Fill Holes", "")
IJ.run(imp, "Watershed", "")
IJ.run("Set Measurements...", "area mean standard min centroid perimeter bounding fit shape feret's integrated redirect=None decimal=6")
IJ.run(imp, "Analyze Particles...", "size=20-Infinity pixel circularity=0.20-1.00 display clear exclude")
def rt = ResultsTable.getResultsTable()
int n = rt.size()
double total = 0
def big = 0
for (i in 0..<n) {
    def a = rt.getValue("Area", i)
    total += a
    if (a > 150) big++
}
def aires = rt.getColumn("Area")
def grosses = aires.findAll { it > 150 }
def somme = 0
aires.each { v -> somme += v }
IJ.log("objets=${n}")
IJ.log("aire moyenne=" + IJ.d2s(total / n, 4))
println "gros=${big}"
IJ.log("controle=" + (grosses.size() == big) + " " + IJ.d2s(somme / n, 4))
IJ.log("titre=" + imp.getTitle() + " largeur=${imp.getWidth()}")
