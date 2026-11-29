// image native (16 bits si disponible), particules mesurées sur l'image seuillée, trous inclus
run("Gaussian Blur...", "sigma=1.5");
getStatistics(area, mean, min, max, std);
print("avant : " + d2s(mean, 3) + " " + min + " " + max + " " + d2s(std, 3) + " " + area);
setAutoThreshold("Li dark");
getThreshold(lower, upper);
print("seuil bas=" + d2s(lower, 2));
run("Set Measurements...", "area mean standard min centroid perimeter shape integrated redirect=None decimal=6");
run("Analyze Particles...", "size=40-Infinity pixel display clear include");
print("objets=" + nResults);
