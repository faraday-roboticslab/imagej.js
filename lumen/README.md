# LUMEN

**Créé par William Elong, Faraday Lab.** En ligne : <https://lumen-amber-two.vercel.app>

Analyse d'images de microscopie **reproductible**, entièrement dans le navigateur : comptage, mesures, pipelines rejouables, rapport et texte « Méthodes » générés automatiquement. Les images ne quittent jamais la machine.

Page autonome : `lumen/index.html` (un seul fichier). En ligne : <https://lumen-amber-two.vercel.app>.

## Ce que LUMEN ajoute à ImageJ.JS
| Domaine | Contenu |
|---|---|
| Formats | TIFF 8, 16, 32 bits (flottant, big-endian, LZW, deflate, zstd), OME-TIFF, piles ImageJ Z/T/C, Zeiss CZI, Leica LIF, Nikon ND2 (lecture native), OME-Zarr v2 et v3 (Blosc, zstd, lz4, sharding), PNG/JPG/WebP ; DeltaVision, MRC, DM3, DICOM (compressé via ITK-Wasm), MetaImage, MGH, VTK, NIfTI, FITS, NRRD |
| Lames entières | SVS (JPEG RVB Aperio), TIFF pyramidal, OME-TIFF SubIFD, OME-Zarr multiéchelle : visionneuse tuilée, extraction de la vue, comptage sur toute la lame, export CSV + GeoJSON QuPath |
| 3D et temps | navigation Z/T/C, projections, comptage par plan, objets 3D par composantes connexes (6 ou 26 voisins) |
| Calcul | moteur JavaScript instantané ou Python (NumPy, SciPy, scikit-image via Pyodide), résultats voisins |
| Apprentissage profond | StarDist intégré (noyaux en fluorescence et H&E, modèles officiels), mêmes résultats que la bibliothèque Python ; vos propres modèles ONNX |
| 3D et temps (v0.6) | séparation 3D des objets collés (watershed sur distance 3D anisotrope), suivi d'objets dans le temps (LAP, fermeture de trous, export napari) |
| Extensibilité | plugins JavaScript (Worker isolé), étape Python personnalisée, segmentation par modèle ONNX local |
| Interopérabilité | pack ZIP : GeoJSON (QuPath), macros ROI et pipeline (Fiji), CSV CellProfiler, étiquettes TIFF (napari), script Python autonome |
| Partage | `?pipeline=<lz>` et `?open=<url>` (image ou `.zarr`), macro ImageJ installée dans ImageJ.JS par `?install-macro=` |
| API | `window.LumenAPI` (viewImage, openUrl, listImages, getImage, setPipeline, run, getResults, getLabels, addPlugin, ijMacro, getMethods) et service ImJoy RPC dans un iframe, éprouvé depuis imjoy-core |
| Hors ligne | service worker : application et bibliothèques CDN mémorisées après la première utilisation |

## Lien avec ImageJ.JS
Menu Fichier > « Rejouer dans ImageJ.JS (macro) » : ouvre `../?install-macro=...` avec l'équivalent ImageJ du pipeline. Avec le préréglage « Compatibilité Fiji » (toutes les étapes en mode ImageJ) l'équivalence est **exacte**. Avec les étapes propres à LUMEN elle reste approximative.

## Version 1.2 : correctifs, anglais, tutoriels, mode TP, session, régions, exports
Interface en français ou en anglais (bouton 🌐). Aide > Tutoriels : dix cas d'usage avec leur image d'exemple. Aide > Créer un TP : consigne, parcours guidé et compte rendu pour les élèves. La session est enregistrée dans le navigateur ; Fichier > Enregistrer le projet produit un fichier `.lumen`.

| Fonction ou correctif | Contrôle | Résultat |
|---|---|---|
| 8 bogues (échelle, préréglage, script, panneau, histogramme, vue, blocage, calculs périmés) | reproduits sur la v1.1 puis vérifiés, à la souris | 8 / 8 corrigés |
| Pipeline dans un Worker | vs fil principal | 0 pixel et 0 étiquette différents |
| Image de 6 mégapixels | fil principal bloqué par réglage, v1.1 puis v1.2 | 1,8 s puis 0,1 s ; 12 réglages rapides : 16,8 s puis 3,1 s |
| DeltaVision réel (2 canaux, 17 plans) | vs lecteur Python `mrc` | 0 valeur différente sur 557 056, pixel et pas Z identiques |
| Vue composite multi-canaux | vs NumPy | 0 valeur différente |
| Régions : aires, objets, hiérarchie | vs shapely, puis vrai QuPath 0.6 | aires à moins de 0,05 %, mêmes objets, même hiérarchie |
| OME-TIFF (image et étiquettes) | tifffile, ome-types, QuPath (Bio-Formats) | pixels identiques, taille du pixel relue |
| GeoJSON avec classes et régions | shapely, QuPath | 40 objets classés, 3 régions nommées relus |
| Empreinte SHA-256 des pixels | vs hashlib | identique |
| Session et projet `.lumen` | rechargement de la page, relecture par zipfile, réouverture | images, annotations et pipeline identiques |
| Annuler / rétablir | 6 actions à la souris annulées puis rétablies | états identiques |
| Interface anglaise | parcours de toute l'interface | 0 texte resté en français sur 2 051 |
| Tutoriels et TP | 10 tutoriels chargés, 1 terminé à la souris, compte rendu généré | étapes validées, compte rendu complet |
| Lame IHC simulée (36,9 % de noyaux positifs) | 8 exemples cliqués | 36,9 % retrouvés |
| DICOM compressé, MetaImage, MGH, VTK (ITK-Wasm) | 11 fichiers vs pydicom, nibabel ou spécification | 0 valeur différente |
| Accessibilité | axe-core, WCAG 2 A et AA, deux thèmes ; parcours au clavier | 0 défaut critique ou sérieux |

```bash
cp <index.html de la v1.1, commit 5a4f2b5> /tmp/site/v11.html       # sert à reproduire les bogues corrigés
npm install --prefix /tmp/oss axe-core @itk-wasm/image-io@1.6.1      # outils de test
python3 e2e19.py && python3 interop/check_v12.py                     # v1.2 dans le navigateur, puis relecture du pack par QuPath
python3 fixtures/make_itk_refs.py && node testitk.mjs && python3 e2e20.py   # formats ITK-Wasm, DeltaVision, composite
node testdv.js
```

Sur le site en ligne (Vercel) et en local, tous les formats ITK-Wasm sont disponibles. Dans une copie de la page hébergée sur claude.ai, les formats lus par ITK-Wasm ne sont pas disponibles (les décodeurs `.wasm.zst` ne peuvent pas y être publiés) : un message le dit et renvoie vers la version du site. Non vérifié en v1.2 : le chargement du moteur Python (Jython) et l'enregistrement automatique dans la page hébergée sur claude.ai ; le module ITK-Wasm depuis le vrai CDN jsDelivr (simulé à partir du paquet npm) ; les lecteurs de formats sans fichier d'essai (non branchés). L'apprentissage du classifieur, la déconvolution 3D et FRAP tournent encore sur le fil principal. Les copies dans le presse-papiers (TSV, CSV) ne portent pas de ligne de traçabilité : elle est dans les fichiers exportés.

Briques évaluées et non intégrées : MobileSAM et InstanSeg (licences du code et des poids compatibles, mais conversion ONNX et validation impossibles sans PyTorch dans l'environnement de test), micro-sam (modèles affinés sur des données à usage non commercial), Viv (dépend de deck.gl et d'un outil d'assemblage : remplacé par la vue composite native), OpenSlide (LGPL, hors périmètre).

## Apprentissage interactif et pathologie (v1.1)
| Fonction | Contrôle | Résultat |
|---|---|---|
| Caractéristiques multi-échelles | vs `scipy.ndimage` | écart relatif 4,8e-7 |
| Classifieur de pixels (forêt aléatoire) | vs `scikit-learn`, 6 images DAPI annotées | IoU 0,699 contre 0,695 |
| Classifieur de pixels couleur, 3 classes | vs `scikit-learn`, lame IHC réelle | exactitude 0,969 contre 0,966 |
| Séparation des colorants H&E, H-DAB | vs `scikit-image` | valeurs identiques |
| Classification d'objets | 60 objets étiquetés, règle cachée | exactitude 0,997 |

`python3 fixtures/make_ml_refs.py && node testml.js`, puis `tests/e2e18.py` pour l'interface.

Formats : la lecture des 150 formats de Bio-Formats n'est pas intégrée. Bio-Formats est sous GPL et ne tourne dans un navigateur qu'avec CheerpJ, dont l'usage par une entreprise demande une licence payante. LUMEN lit nativement environ 25 formats ; pour les autres, convertir avec `bioformats2raw` (OME-Zarr) ou `bfconvert` (OME-TIFF), que LUMEN ouvre directement.

## Scripts, déconvolution, FRAP, formats (v1.0)
| Fonction | Contrôle | Résultat |
|---|---|---|
| Macros ImageJ (IJM) | 5 macros × 5 images, LUMEN vs vrai ImageJ | même journal et même table 25 / 25 |
| Groovy, Jython (via `IJ.run`) | même analyse que la macro équivalente | résultats identiques (non rejoués dans Fiji) |
| Gaussian Blur, Median, Mean, Unsharp Mask, morphologie binaire | 103 cas vs ImageJ | 0 pixel différent |
| Richardson-Lucy 2D et 3D | vs scikit-image | écart max 1e-14 |
| FRAP | vs SciPy `curve_fit` (série synthétique) | paramètres à 1e-5 près, fraction mobile retrouvée à 0,006 près |
| DM3/DM4, MRC, DICOM, NIfTI, FITS, NRRD, STK, SPE, NPY, PGM/PPM, brut | 26 fichiers vs lecteurs Python | 0 valeur différente |

Limites : les scripts travaillent sur l'image ouverte (pas d'accès aux dossiers) ; Groovy et Jython couvrent les scripts pilotés par `IJ.run`, pas l'API Java d'ImageJ ; Jython charge Pyodide ; DICOM compressé, NIfTI-2, ICS, LSM, OIB, IMS et VSI ne sont pas lus nativement.

```bash
node testscript.js      # moteur de scripts contre le vrai ImageJ
python3 fixtures/make_sci_refs.py && node testsci.js                 # déconvolution et FRAP
sh fixtures/fetch_real_data.sh && python3 fixtures/make_format2_refs.py && node testformats2.js
```

## Mode ImageJ identique (v0.9)
`src/ijport.js` porte ligne à ligne quatre algorithmes d'ImageJ 1.x (domaine public). Chacun est comparé aux sorties du vrai ImageJ (`node tests/testij.js`, références dans `tests/fixtures/ijref`, régénérables avec les macros `.ijm` et `ThrRef.java` jointes).

| Portage | Résultat contre ImageJ |
|---|---|
| 17 seuils automatiques | 5 219 / 5 219 seuils identiques (307 histogrammes) |
| Rolling ball « Subtract Background » | 0 pixel différent, 25 cas (8 et 16 bits, rayons 5 à 150, fond clair) |
| Watershed binaire | 0 pixel différent, 8 masques |
| Analyze Particles | mêmes objets, même ordre, écart relatif max 4e-9 (1 575 objets, 13 mesures) |
| Chaîne complète dans le navigateur vs macro exportée | 18 / 18 pipelines identiques (`tests/e2e16.py`) |


## Développement
```bash
cd lumen/src && node build.js        # produit lumen/index.html (LUMEN_ARTIFACT=1 produit aussi lumen.html)
cd lumen/tests && python3 make_fixtures.py && node test.js && node testio.js && node test3d.js
python3 fixtures/make_blosc.py && node testcodecs.js          # Blosc / zstd / lz4 / zlib contre numcodecs
sh fixtures/fetch_real_data.sh                                 # vrais fichiers CZI, LIF, ND2, SVS, DAPI 16 bits
python3 fixtures/make_format_refs.py && node testformats.js    # CZI / LIF / ND2 contre aicspylibczi, readlif, nd2
python3 fixtures/make_wsi.py && node testwsi.js                # lames pyramidales
python3 fixtures/make_zarr3.py && node testzarr3.js            # OME-Zarr v2 / v3 / sharding
node testij.js                                                 # portages ImageJ contre le vrai ImageJ
sh interop/run.sh                                              # pack exporté rejoué dans ImageJ et QuPath réels (Xvfb)
```
Les scripts `e2e*.py` (Playwright) couvrent l'interface, le moteur Python, ONNX, le pack d'export, les liens, le mode hors ligne, les formats natifs, la visionneuse de lames et l'hôte ImJoy (`e2e11.py`, servir `lumen/` et `imjoy-core/dist` sur le port 8788).

## Validation (v0.5)
| Contrôle | Résultat |
|---|---|
| CZI (7 fichiers dont mosaïques, 3 scènes, zstd0, zstd1) vs aicspylibczi / pylibCZIrw | 0 pixel différent |
| LIF (7 séries : xyzt, xz, xzy, balayages lambda) vs readlif | 0 pixel différent, échelle identique |
| ND2 réel (T3 Z10 C2) vs nd2 | 0 pixel différent, 0,168 µm/px et pas Z 0,5 µm identiques |
| Blosc / zstd / lz4 / zlib : 132 cas numcodecs | 132 / 132 |
| OME-Zarr v2 Blosc, v3 Blosc, v3 sharding, v3 zstd | 0 pixel différent |
| Lames : OME-TIFF deflate + prédicteur, LZW, zstd | 0 pixel différent aux niveaux 0 et 2 |
| Lames JPEG : small.svs réelle (OpenSlide) / SVS JPEG RVB | écart moyen 0,0 / 1,8 niveau de gris |
| Comptage sur lame (36 vraies images DAPI, 2 656 noyaux annotés) | F1 0,65 avec seuil par tuile |
| Pack exporté rejoué dans ImageJ et QuPath 0.6 | 44 / 44 objets, aires identiques, intensité 16 bits identique (écart 2e-6) |
| Hôte imjoy-core 0.14 | viewImage, setPipeline, run, getResults, getLabels, getImage, ndarray : OK |

## Validation (v0.7)
| Contrôle | Résultat |
|---|---|
| Reconstruction Cellpose JS vs `cellpose.dynamics.compute_masks`, mêmes flux, 3 images de masques réels | F1 (IoU 0,5) 1,000 / 0,997 / 0,989 |
| Réseau Cellpose (architecture officielle, poids aléatoires) : navigateur vs onnxruntime Python | écart max 2e-7 |
| Détections LUMEN -> QuPath 0.6 -> export GeoJSON -> LUMEN comme référence | 44 / 44, F1 1,00 |
| Annotations dessinées dans QuPath (ellipse, rectangle, polygone) mesurées par LUMEN | aires à moins de 0,3 % de celles de QuPath |
| Divisions sur HeLa réel | 22 détectées, dont 21 parmi les 60 scissions proposées par LapTrack ; pas de vérité terrain de lignage |

Cellpose n'a pas été testé avec ses poids pré-entraînés (non téléchargeables dans l'environnement de test, et non redistribuables ici).

## Validation (v0.6)
| Contrôle | Résultat |
|---|---|
| StarDist LUMEN vs bibliothèque Python officielle, 8 images réelles (dont H&E) | mêmes objets : F1 (IoU 0,5) de 0,99 à 1,00, ex. 118 / 118 et 183 / 183 |
| StarDist vs annotation manuelle, 7 images de noyaux | F1 moyen 0,82 (Python officiel : 0,82 ; pipeline classique : 0,77) |
| StarDist sur lame entière, 2 656 noyaux annotés | F1 0,77 (pipeline classique : 0,65) |
| Suivi temporel vs LapTrack, HeLa réel 20 images, 3 271 détections | 3 049 liens sur 3 049 identiques, 222 pistes des deux côtés |
| Distance 3D anisotrope vs SciPy | écart nul |
| Watershed 3D vs annotation (pile réelle, 51 noyaux) | F1 (IoU 0,3) 0,20 sans séparation, 0,87 avec |

Reproduire : `python3 fixtures/make_stardist_refs.py && node teststardist.js && node test3dws.js`, `python3 fixtures/make_track_refs.py && node testtrack.js`, puis `sh serve.sh` et `e2e12.py`, `e2e13.py`, `e2e14.py`. Les modèles sont régénérés par `fixtures/convert_stardist_onnx.py`.

## Limites connues
- Cellpose : moteur intégré mais poids à fournir par l'utilisateur (licence non commerciale des modèles pré-entraînés) ; non testé avec les poids officiels ; Cellpose-SAM (v4) trop lourd pour le navigateur.
- StarDist 3D non intégré : en 3D, la segmentation reste plan par plan puis assemblage et watershed 3D.
- Suivi : divisions par règle simple (proximité et taille), non validées contre une vérité terrain ; pas de fusions.
- Rendu 3D : volumétrique (WebGL2) pour la visualisation seulement, volume réduit à 256 voxels de côté, pas de surfaces ni de mesure dans la vue.
- CZI compressé en JPEG-XR et ND2 ancien (JPEG 2000) : conversion Bio-Formats nécessaire (message explicite).
- SVS en JPEG 2000 (Aperio 33003/33005), MRXS, VSI : non lus, conversion en TIFF pyramidal.
- Le comptage sur lame applique le pipeline par tuiles de 1024 px : les objets plus grands que la marge de 64 px peuvent être coupés.
- Plus de 150 formats de Bio-Formats : non couverts, seuls CZI, LIF, ND2 et les TIFF/Zarr le sont nativement.
- Les modèles ONNX sont seuillés sur une carte de probabilité ; Cellpose et StarDist complets exigent leur post-traitement.
- Le service worker, le déploiement webpack et le CI n'ont pas été exécutés sur GitHub Pages / Actions.

## Données réelles (v0.4)

- Image de démo réelle 16 bits : recadrage 320 x 320 de `heart_20x_2` du jeu BitDepth_NucSeg (Mahbod et al., Diagnostics 2021, 11(6):967, licence Apache 2.0).
- `tests/e2e7.py` : 6 images DAPI (20x, 40x air, 40x huile, 63x huile), 16 bits natifs vs 8 bits, comparées aux masques annotés (F1 de 0,65 à 0,83 avec un pipeline classique sans réglage par image ; l'écart 16 vs 8 bits en F1 est de l'ordre de 0,03, dans les deux sens).
- Intensités mesurées restituées dans les unités d'origine (ex. 252 à 7120).
