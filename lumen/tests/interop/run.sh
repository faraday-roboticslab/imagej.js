#!/bin/sh
# Validation de l'interopérabilité avec un vrai ImageJ (compilé depuis github.com/imagej/ImageJ) et un vrai QuPath 0.6 (headless, Xvfb).
set -e
cd "$(dirname "$0")/.."
python3 e2e10.py
rm -rf /tmp/ij/pack && mkdir -p /tmp/ij/pack && (cd /tmp/ij/pack && unzip -q ../pack.zip)
cp fixtures/real_demo16.tif /tmp/ij/real.tif
{ echo 'open("/tmp/ij/real.tif");'; grep -v "setBatchMode(false)\|Show All" /tmp/ij/pack/fiji_rois.ijm; cat interop/measure.ijm; } > /tmp/ij/t2.ijm
xvfb-run -a java -jar ${IJ_JAR:-/tmp/ij/src/ij.jar} -batch /tmp/ij/t2.ijm 2>/dev/null | grep ROIS
xvfb-run -a ${QUPATH:-/tmp/QuPath/bin/QuPath} script -i /tmp/ij/real.tif interop/qupath_check.groovy 2>/dev/null | grep -E "OBJS|DETS"
python3 interop/compare.py
