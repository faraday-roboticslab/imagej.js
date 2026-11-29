// pipeline classique avec boucle sur les résultats
run("8-bit");
run("Gaussian Blur...", "sigma=1.5");
run("Subtract Background...", "rolling=40");
setAutoThreshold("Otsu dark");
setOption("BlackBackground", true);
run("Convert to Mask");
run("Fill Holes");
run("Watershed");
run("Set Measurements...", "area mean standard min centroid perimeter bounding fit shape feret's integrated redirect=None decimal=6");
run("Analyze Particles...", "size=20-Infinity pixel circularity=0.20-1.00 display clear exclude");
n = nResults; total = 0; big = 0;
for (i = 0; i < n; i++) { a = getResult("Area", i); total += a; if (a > 150) big++; }
print("objets=" + n);
print("aire moyenne=" + d2s(total / n, 4));
print("gros=" + big);
print("largeur=" + getWidth() + " hauteur=" + getHeight() + " bits=" + bitDepth());
