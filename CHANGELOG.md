# Changelog

**Fork Faraday Lab, LUMEN v0.5**
 - Lecture native Zeiss CZI (non compressé, zstd0, zstd1, mosaïques, scènes), Leica LIF (toutes séries, dimensions lambda), Nikon ND2 v3 (boucles T/Z, canaux), vérifiée pixel à pixel contre aicspylibczi, readlif et nd2
 - OME-Zarr v2 et v3 (OME-Zarr 0.5) : Blosc (blosclz, lz4, lz4hc, zlib, zstd, shuffle, bitshuffle), zstd, lz4, sharding ; décodeurs vérifiés sur 132 cas numcodecs
 - Lames entières : lecture paresseuse SVS / TIFF pyramidal / OME-TIFF SubIFD / OME-Zarr multiéchelle, visionneuse tuilée, extraction de région, comptage sur toute la lame par tuiles, export CSV + GeoJSON QuPath
 - Décodeur LZW TIFF corrigé (tables pleines sans code de remise à zéro, écrites par tifffile/imagecodecs)
 - Interopérabilité vérifiée dans un vrai ImageJ (compilé depuis les sources) et un vrai QuPath 0.6 : mêmes 44 objets, mêmes aires et intensités 16 bits
 - Pont ImJoy éprouvé de bout en bout depuis un hôte imjoy-core 0.14 (viewImage, setPipeline, run, getResults, getLabels, getImage, ndarray)
 - Intensité moyenne du GeoJSON exportée dans les unités d'origine

**Fork Faraday Lab, LUMEN v0.4 (précédent)**
 - Ajout de `lumen/` : analyse d'images reproductible dans le navigateur (voir lumen/README.md)
 - `webpack.config.js` : copie de `lumen/` vers `dist/lumen/`
 - ImageJ.JS lui-même n'est pas modifié

**v0.3.10**
 - Make sure the imagej window is always on top
 - Show version number after the badge
 - Fix ImJoy window height
**v0.3.9**
 - Fix mouse events in an iframe