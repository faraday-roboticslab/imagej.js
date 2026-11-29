# LUMEN (Faraday Lab)

Analyse d'images de microscopie **reproductible**, entièrement dans le navigateur : comptage, mesures, pipelines rejouables, rapport et texte « Méthodes » générés automatiquement. Les images ne quittent jamais la machine.

Page autonome : `lumen/index.html` (un seul fichier). Après déploiement : `https://<hôte>/lumen/`.

## Ce que LUMEN ajoute à ImageJ.JS
| Domaine | Contenu |
|---|---|
| Formats | TIFF 8, 16, 32 bits (flottant, big-endian), OME-TIFF, piles ImageJ Z/T/C, échelle et pas en Z lus dans le fichier, OME-Zarr v2 (sans compression, zlib, gzip), PNG/JPG/WebP |
| 3D et temps | navigation Z/T/C, projections, comptage par plan, objets 3D par composantes connexes (6 ou 26 voisins) |
| Calcul | moteur JavaScript instantané ou Python (NumPy, SciPy, scikit-image via Pyodide), résultats voisins |
| Extensibilité | plugins JavaScript (Worker isolé), étape Python personnalisée, segmentation par modèle ONNX local |
| Interopérabilité | pack ZIP : GeoJSON (QuPath), macros ROI et pipeline (Fiji), CSV CellProfiler, étiquettes TIFF (napari), script Python autonome |
| Partage | `?pipeline=<lz>` et `?open=<url>` (image ou `.zarr`), macro ImageJ installée dans ImageJ.JS par `?install-macro=` |
| API | `window.LumenAPI` (viewImage, getImage, setPipeline, run, getResults, getLabels, addPlugin, ijMacro) et service ImJoy RPC dans un iframe |
| Hors ligne | service worker : application et bibliothèques CDN mémorisées après la première utilisation |

## Lien avec ImageJ.JS
Menu Fichier > « Rejouer dans ImageJ.JS (macro) » : ouvre `../?install-macro=...` avec l'équivalent ImageJ du pipeline. L'équivalence est **approximative** (algorithmes proches, pas identiques) : comparez les comptages.

## Développement
```bash
cd lumen/src && node build.js        # produit lumen/index.html
cd lumen/tests && python3 make_fixtures.py && node test.js && node testio.js && node test3d.js
```
`testzarr.js` attend un serveur statique (avec CORS) sur `tests/` : `cd /tmp/fx/zarrs && python3 -m http.server 8777`.
Les scripts `e2e*.py` (Playwright) couvrent l'interface, le moteur Python, ONNX, le pack d'export, les liens et le mode hors ligne.

## Limites connues
- Zarr compressé avec **Blosc** (le défaut de nombreux exports) : non lu, réexportez sans compression ou en zlib.
- Formats CZI, LIF, ND2 et lames entières pyramidales : conversion préalable (Bio-Formats, QuPath).
- Les modèles ONNX sont seuillés sur une carte de probabilité ; Cellpose et StarDist complets exigent leur post-traitement.
- Imports GeoJSON dans QuPath et macros dans Fiji : générés selon les formats documentés, **non testés** dans ces logiciels.
- Pont ImJoy : la poignée de main (`initialized`) est émise, mais le service n'a pas été éprouvé contre un hôte ImJoy complet.
- Le service worker, le déploiement webpack et le CI n'ont pas été exécutés sur GitHub Pages / Actions.

## Données réelles (v0.4)

- Image de démo réelle 16 bits : recadrage 320 x 320 de `heart_20x_2` du jeu BitDepth_NucSeg (Mahbod et al., Diagnostics 2021, 11(6):967, licence Apache 2.0).
- `tests/e2e7.py` : 6 images DAPI (20x, 40x air, 40x huile, 63x huile), 16 bits natifs vs 8 bits, comparées aux masques annotés (F1 de 0,65 à 0,83 avec un pipeline classique sans réglage par image ; l'écart 16 vs 8 bits en F1 est de l'ordre de 0,03, dans les deux sens).
- Intensités mesurées restituées dans les unités d'origine (ex. 252 à 7120).
