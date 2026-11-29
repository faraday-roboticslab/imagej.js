#!/bin/sh
# Données réelles publiques utilisées par les tests (jamais intégrées à l'application).
set -e
mkdir -p /tmp/gh && cd /tmp/gh
for r in nimne/readlif AllenCellModeling/aicspylibczi soft-matter/pims_nd2 openslide/openslide-python masih4/BitDepth_NucSeg weigertlab/trackastra; do
  d=$(echo $r | tr / _); [ -d $d ] || GIT_LFS_SKIP_SMUDGE=1 git clone -q --depth 1 https://github.com/$r $d
done
mkdir -p /tmp/bd && cd /tmp/bd && unzip -q -o /tmp/gh/masih4_BitDepth_NucSeg/data/data.zip
