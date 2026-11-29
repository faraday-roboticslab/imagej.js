// fonctions, tableaux, duplication
var compteur = 0;
methodes = newArray("Otsu", "Triangle", "Huang", "MaxEntropy", "Yen", "Moments");
comptes = newArray(methodes.length);
run("8-bit");
orig = getImageID();
for (m = 0; m < methodes.length; m++) {
  comptes[m] = segmenter(methodes[m], 25);
  print(methodes[m] + " : " + comptes[m] + " objets");
}
Array.getStatistics(comptes, cmin, cmax, cmean, cstd);
print("min=" + cmin + " max=" + cmax + " moyenne=" + d2s(cmean, 3) + " ecart=" + d2s(cstd, 3));
print("appels=" + compteur);
selectImage(orig);
run("Set Measurements...", "area mean redirect=None decimal=6");
run("Clear Results");
run("Measure");
function segmenter(methode, tailleMin) {
  selectImage(orig);
  run("Duplicate...", "title=copie");
  setAutoThreshold(methode + " dark");
  run("Convert to Mask");
  run("Analyze Particles...", "size=" + tailleMin + "-Infinity pixel clear display");
  k = nResults;
  close();
  compteur++;
  return k;
}
