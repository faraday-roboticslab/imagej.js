# Changelog

**LUMEN v1.2, William Elong, Faraday Lab**
 - Correctifs, chacun reproduit sur la v1.1 puis vérifié (`tests/e2e19.py`) : l'échelle appartient désormais à chaque image (une image sans échelle n'hérite plus de celle de la précédente, et l'échelle écrite dans un fichier n'est plus ignorée quand une autre image est déjà calibrée) ; le sélecteur de préréglage suit le pipeline affiché et indique « Pipeline personnalisé » dès qu'il est modifié ; un script ne repart plus pendant la frappe (bouton ▶ Exécuter, Ctrl + Entrée) ; le panneau des outils Entraîner, Classer et Région est un bandeau au-dessus de l'image et ne la recouvre plus, en fenêtre large comme étroite ; l'histogramme après un script ou un classifieur montre l'image avant l'étape, plus le masque ; la vue restait sans bouton actif après l'ajout d'un classifieur au pipeline
 - Calculs hors du fil principal : les pipelines sans plugin ni réseau de neurones s'exécutent dans un Worker (même code, mêmes résultats au pixel près) ; un réglage qui change interrompt le calcul en cours. Sur une image de 6 mégapixels, le fil principal restait bloqué 1,5 à 1,8 s par réglage en v1.1, environ 0,1 s maintenant ; douze réglages rapides demandaient 16 s pour retrouver un résultat à jour, environ 3 s maintenant. Images de plus de 60 mégapixels refusées avec une consigne (mode lame entière)
 - Lecteur DeltaVision vérifié sur un fichier réel (2 canaux, 17 plans, 16 bits : 0 valeur différente sur 557 056 contre le lecteur Python `mrc`) ; la taille du pixel et le pas en Z du fichier sont maintenant lus
 - Interface en anglais : bascule FR / EN (bouton 🌐, menu Affichage, `?lang=en`), 1 218 textes traduits, rapport, en-têtes de tableaux et comptes rendus compris ; en parcourant menus, fenêtres, outils, onglets, étapes, tutoriels, TP, FRAP et 3D, aucun des 2 051 textes relevés ne reste en français
 - Tutoriels écrits intégrés (Aide > Tutoriels) : dix cas d'usage (compter, échelle et mesure, régions, lot, lame IHC, pinceau, qualité, FRAP, pile 3D, macro ImageJ), chacun avec son image d'exemple, des étapes validées automatiquement et une version imprimable
 - Mode TP : l'enseignant rédige consigne, étapes et questions, et distribue un fichier ou un lien ; les élèves saisissent leurs noms, suivent le parcours (étapes validées automatiquement), répondent aux questions et exportent en un clic un compte rendu HTML imprimable (image annotée, tableaux, réponses, méthode, traçabilité)
 - Session enregistrée automatiquement dans le navigateur (images, annotations, pipeline, TP) et reprise proposée à l'ouverture ; projet multi-images dans un fichier `.lumen` (archive ZIP)
 - Annuler / rétablir sur tous les outils : pipeline, mesures, clics de comptage, traits de pinceau, régions, exemples de classes, échelle
 - Régions nommées et classées, formes main levée, rectangle et ellipse, hiérarchie par inclusion, mesures par région (aire, objets, densité, classes) et export CSV ; aires et objets identiques à shapely, hiérarchie identique à celle de QuPath
 - Exports : OME-TIFF de l'image et des étiquettes (taille physique des pixels, traçabilité dans l'OME-XML), validé par tifffile, ome-types et un vrai QuPath (Bio-Formats) ; GeoJSON avec les classes d'objets et les régions nommées, relu par QuPath ; `provenance.json` dans chaque pack (version, paramètres de chaque étape, empreinte SHA-256 des pixels, échelle) et ligne de traçabilité en tête des CSV de régions et de classes
 - Formats supplémentaires par ITK-Wasm (Apache-2.0), chargé à la demande : DICOM compressé (JPEG, JPEG 2000, JPEG-LS, RLE), MetaImage, MGH / MGZ, VTK ; 11 fichiers comparés à pydicom, nibabel ou à la spécification, 0 valeur différente. Les autres lecteurs d'ITK (Zeiss LSM, Bio-Rad PIC, MINC, GIPL, Scanco) ne sont pas branchés : aucun fichier d'essai pour les vérifier. Ces formats sont disponibles sur le site (`lumen/itk/`), pas dans la page hébergée sur claude.ai, qui affiche un message explicite
 - Vue composite des piles multi-canaux (mélange additif, identique au calcul NumPy), l'analyse restant faite sur le canal choisi
 - Messages d'erreur réécrits pour dire quoi faire, détail technique dans Aide > Journal technique
 - Accessibilité : menus, fenêtres, onglets et image utilisables au clavier, rôles ARIA, résultat annoncé aux lecteurs d'écran, taille du texte réglable, contrastes corrigés ; audit axe-core (WCAG 2 A et AA) sans défaut critique ni sérieux, thèmes clair et sombre
 - L'empreinte du pipeline (`#xxxxxxxx`) ne dépend plus de l'échelle, qui figure dans la traçabilité de chaque image : les empreintes diffèrent de celles de la v1.1 pour un pipeline calibré

**LUMEN v1.1, William Elong, Faraday Lab**
 - Classification de pixels par apprentissage interactif (outil 🖌️ Entraîner) : on peint quelques traits par classe, une forêt aléatoire apprend sur des caractéristiques multi-échelles (lissage, gradient, laplacien, hessienne) et colore le reste en direct ; le modèle devient une étape de pipeline, rejouable sur d'autres images et en lot
 - Validation : caractéristiques identiques à `scipy.ndimage` (4,8e-7) ; IoU moyen 0,699 contre 0,695 pour `scikit-learn` sur 6 images DAPI annotées avec les mêmes 800 pixels étiquetés ; 3 classes sur une lame IHC réelle : exactitude 0,969 contre 0,966
 - Classification d'objets interactive (outil 🏷️ Classer) : on clique quelques objets par classe, LUMEN classe les autres (forme, intensité, couleur, colorants) et donne les pourcentages ; export CSV
 - Séparation des colorants H&E et H-DAB (Ruifrok et Johnston), valeurs identiques à `skimage.color.rgb2hed` et `separate_stains` ; préréglage « Noyaux sur lame IHC »
 - Régions d'intérêt à main levée (outil 🔲 Région) : l'analyse se limite aux régions, densité par mm² si l'échelle est connue
 - Code propre à LUMEN (`ml.js`), aucune dépendance ajoutée

**LUMEN v1.0, William Elong, Faraday Lab**
 - Scripts natifs : moteur de macros ImageJ (IJM : variables, boucles, conditions, fonctions, tableaux, table de résultats, journal, plusieurs images, imageCalculator) et scripts Groovy et Jython pilotés par `IJ.run` ; étape de pipeline « Script », ouverture de fichiers `.ijm`, `.groovy`, `.py` ; aucune JVM
 - 5 macros de test exécutées par LUMEN et par le vrai ImageJ sur 5 images réelles (8 et 16 bits) : même journal et même table de résultats 25 fois sur 25 (`tests/testscript.js`) ; Groovy et Jython donnent les mêmes résultats que la macro équivalente (non rejoués dans un vrai Fiji)
 - Nouveaux portages ImageJ identiques : Gaussian Blur (35 cas, 0 pixel différent, 8 et 16 bits, sigma 1 à 60), morphologie binaire Erode / Dilate / Open / Close avec itérations (24 cas), Median et Mean (32 cas), Unsharp Mask (12 cas)
 - Déconvolution Richardson-Lucy 2D (étape de pipeline, PSF gaussienne en pixels ou calculée depuis NA et longueur d'onde) et 3D (pile entière) ; écart maximal 1e-14 avec `skimage.restoration.richardson_lucy` sur 4 images et une pile réelles
 - Analyse FRAP : détection de l'image de blanchiment, de la zone blanchie, de la cellule et du fond, double normalisation, ajustement exponentiel, fraction mobile, t½, courbe, export CSV ; ajustement identique à `scipy.optimize.curve_fit` à 1e-5 près (série synthétique, pas de jeu FRAP réel disponible)
 - Formats natifs supplémentaires : Gatan DM3 / DM4, MRC / CCP4, DICOM non compressé, NIfTI-1 (`.nii`, `.nii.gz`), FITS, NRRD (brut et gzip), MetaMorph STK, Princeton SPE, NumPy NPY, PGM / PPM, import de fichier brut ; 26 fichiers (17 réels) comparés à leur lecteur Python de référence, 0 valeur différente ; DeltaVision lu par le même code que MRC mais non vérifié sur un fichier réel
 - Chaîne complète LUMEN contre la macro exportée rejouée dans ImageJ : 24 pipelines sur 24, dont un avec médian, Unsharp Mask, flou, moyen et morphologie itérée
 - Lecture de l'intervalle temporel (`finterval`) des TIFF ImageJ
 - Série FRAP de démonstration (simulée, valeurs vraies connues), accueil et « À propos » mis à jour
 - Import d'une macro ImageJ en étapes de pipeline modifiables, avec rapport commande par commande ; les commandes reconnues utilisent les portages ImageJ identiques (même résultat que l'exécution de la macro comme script)

**LUMEN v0.9, William Elong, Faraday Lab**
 - Mode ImageJ identique : quatre algorithmes d'ImageJ (domaine public) portés ligne à ligne en JavaScript et validés contre le vrai ImageJ
 - Seuillage : les 17 méthodes automatiques d'ImageJ (Default, Huang, Intermodes, IsoData, IJ_IsoData, Li, MaxEntropy, Mean, MinError, Minimum, Moments, Otsu, Percentile, RenyiEntropy, Shanbhag, Triangle, Yen) ; 5 219 seuils identiques sur 5 219
 - Aplatir le fond : « Subtract Background » rolling ball d'ImageJ, fond sombre ou clair ; 0 pixel différent sur 25 cas (8 et 16 bits, rayons 5 à 150)
 - Séparer les objets : watershed binaire d'ImageJ (carte de distance euclidienne + MaximumFinder) ; 0 pixel différent sur 8 masques
 - Analyse de particules : « Analyze Particles » d'ImageJ (contour Wand 8-connexe, périmètre tracé, ellipse ajustée, enveloppe convexe, Feret max et min, rondeur, solidité) ; mêmes objets dans le même ordre, écart relatif maximal 4e-9 sur 1 575 objets
 - Canal : conversion 8 bits selon la règle d'ImageJ ; préréglage « Compatibilité Fiji » ; la macro Fiji exportée devient exacte quand toutes les étapes sont en mode ImageJ
 - Chaîne complète LUMEN (navigateur) contre la macro exportée rejouée dans ImageJ : 18 pipelines sur 18 identiques (6 images réelles dont 2 en 16 bits, 3 pipelines), `tests/e2e16.py`
 - Les listes déroulantes des étapes ne débordent plus du panneau

**LUMEN v0.8, William Elong, Faraday Lab**
 - Accueil : zone de dépôt explicite en pointillé (cliquable, surlignée pendant le glisser), écran de bienvenue au premier lancement (3 gestes, 4 outils), ligne d'aide sous la barre d'outils pour l'outil actif
 - Rendu 3D volumétrique par lancer de rayons WebGL2 (composition avant-arrière ou maximum d'intensité, seuil et opacité réglables, export PNG), repli logiciel sans WebGL2

**LUMEN v0.7, William Elong, Faraday Lab**
 - Correctif majeur : depuis la v0.5 l'image ne s'affichait plus dans le visualiseur principal (deux fonctions `draw` et `fit` de même nom) ; le build échoue désormais sur ce cas
 - Fenêtre étroite : accueil en premier et plein écran, pipeline et résultats sous l'image ; molette = défilement, Ctrl ou Cmd + molette = zoom
 - Cellpose : étape de pipeline avec modèle ONNX fourni par l'utilisateur, reconstruction des masques à partir des flux en JavaScript (mêmes masques que `cellpose.dynamics.compute_masks`, F1 0,99 à 1,00), script de conversion ; poids non distribués (données d'entraînement en CC-BY-NC)
 - Aller-retour QuPath : import GeoJSON (détections, annotations, points), utilisation comme référence (F1) ou mesure dans les contours ; export d'annotations en plus des détections ; vérifié avec un vrai QuPath 0.6
 - Suivi : détection simple des divisions (lignage.csv)
 - Vue 3D : projection du maximum d'intensité, rotation à la souris

**LUMEN v0.6, William Elong, Faraday Lab**
 - StarDist intégré : modèles pré-entraînés officiels 2D_versatile_fluo et 2D_versatile_he convertis en ONNX (`lumen/models/`), exécutés par ONNX Runtime Web servi localement (`lumen/ort/`), post-traitement (polygones étoilés, suppression des non-maxima) en JavaScript
 - Mêmes objets que la bibliothèque Python officielle (F1 à IoU 0,5 de 0,99 à 1,00 sur 8 images réelles) ; F1 moyen 0,82 contre 0,77 pour le pipeline classique sur 7 images annotées ; fonctionne aussi par tuiles sur lame entière (F1 0,77 sur 2 656 noyaux)
 - Suivi d'objets dans le temps : affectation optimale image par image, fermeture de trous, statistiques par trajectoire, export CSV et napari ; liens identiques à LapTrack sur un time-lapse HeLa réel (3 049 sur 3 049)
 - Séparation 3D des objets collés : distance euclidienne 3D anisotrope exacte (identique à SciPy) et watershed 3D ; F1 de 0,20 à 0,87 sur une pile réelle annotée
 - Macro Fiji exportée : appel du plugin StarDist avec le même modèle ; script Python exporté : bibliothèque StarDist officielle

**LUMEN v0.5, William Elong, Faraday Lab**
 - Lecture native Zeiss CZI (non compressé, zstd0, zstd1, mosaïques, scènes), Leica LIF (toutes séries, dimensions lambda), Nikon ND2 v3 (boucles T/Z, canaux), vérifiée pixel à pixel contre aicspylibczi, readlif et nd2
 - OME-Zarr v2 et v3 (OME-Zarr 0.5) : Blosc (blosclz, lz4, lz4hc, zlib, zstd, shuffle, bitshuffle), zstd, lz4, sharding ; décodeurs vérifiés sur 132 cas numcodecs
 - Lames entières : lecture paresseuse SVS / TIFF pyramidal / OME-TIFF SubIFD / OME-Zarr multiéchelle, visionneuse tuilée, extraction de région, comptage sur toute la lame par tuiles, export CSV + GeoJSON QuPath
 - Décodeur LZW TIFF corrigé (tables pleines sans code de remise à zéro, écrites par tifffile/imagecodecs)
 - Interopérabilité vérifiée dans un vrai ImageJ (compilé depuis les sources) et un vrai QuPath 0.6 : mêmes 44 objets, mêmes aires et intensités 16 bits
 - Pont ImJoy éprouvé de bout en bout depuis un hôte imjoy-core 0.14 (viewImage, setPipeline, run, getResults, getLabels, getImage, ndarray)
 - Intensité moyenne du GeoJSON exportée dans les unités d'origine

**LUMEN v0.4, William Elong, Faraday Lab (précédent)**
 - Ajout de `lumen/` : analyse d'images reproductible dans le navigateur (voir lumen/README.md)
 - `webpack.config.js` : copie de `lumen/` vers `dist/lumen/`
 - ImageJ.JS lui-même n'est pas modifié

**v0.3.10**
 - Make sure the imagej window is always on top
 - Show version number after the badge
 - Fix ImJoy window height
**v0.3.9**
 - Fix mouse events in an iframe