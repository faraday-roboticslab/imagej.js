// différence de gaussiennes avec imageCalculator, colonne ajoutée
run("8-bit");
run("Duplicate...", "title=fin");
run("Gaussian Blur...", "sigma=1");
selectImage(1);
run("Duplicate...", "title=large");
run("Gaussian Blur...", "sigma=6");
imageCalculator("Subtract create", "fin", "large");
rename("dog");
print("pixel=" + getPixel(100, 120) + " " + getPixel(37, 201));
setAutoThreshold("Triangle dark");
run("Convert to Mask");
run("Fill Holes");
run("Set Measurements...", "area centroid shape redirect=None decimal=6");
run("Analyze Particles...", "size=15-Infinity pixel display clear");
for (i = 0; i < nResults; i++) setResult("Rayon", i, sqrt(getResult("Area", i) / PI));
updateResults();
somme = 0; i = 0;
while (i < nResults) { somme += getResult("Rayon", i); i++; }
print("objets=" + nResults + " rayon moyen=" + d2s(somme / nResults, 5));
print("images=" + nImages);
